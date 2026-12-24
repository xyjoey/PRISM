// Blogs and notes that the owner's own code showed: a list in a page file, with one text file for each entry.
import { editFrontMatter, readFrontMatter } from '../edit/index.ts';
import { toSlug } from '../site/lib/postFiles.ts';
import { asText, isAddress, ownTexts, toWords } from './items.ts';
import { CONFIG, isTableList, isText, words, type Migration, type TomlData } from './migration.ts';

const POST_FIELDS = ['title', 'date', 'updated', 'description', 'tags', 'cover', 'links', 'pinned', 'draft'];
const OTHER_NAMES: Record<string, string> = { summary: 'description', excerpt: 'description', abstract: 'description', subtitle: 'description', image: 'cover', thumbnail: 'cover', keywords: 'tags', categories: 'tags', published: 'date' };
const ADDRESS = /^(slug|source|file|path|id)$/;

/** The settings of a post. Lines that have no place in them are added to its text by the caller. */
function toSettings(entry: TomlData): { settings: TomlData; lines: string[]; rest: string[] } {
  const settings: TomlData = {};
  const lines: string[] = [];
  const rest: string[] = [];
  for (const [key, given] of Object.entries(entry)) {
    const value = asText(given);
    if (value === '' || ADDRESS.test(key)) continue;
    const name = OTHER_NAMES[key.toLowerCase()] ?? key.toLowerCase();
    if (POST_FIELDS.includes(name)) settings[name] ??= name === 'tags' ? [value].flat() : value;
    else if (/^(link|url|href|website)$/.test(name) && isAddress(value)) settings.links = [{ label: URL.canParse(value) ? new URL(value).hostname.replace(/^www\./, '') : 'Link', url: value }];
    else if (isText(value)) lines.push(`${words(key)}: ${value}`);
    else if (typeof value === 'object') {
      const found = toWords(key, value);
      if (found.text) lines.push(found.text);
      rest.push(...found.rest);
    } else rest.push(key);
  }
  return { settings, lines, rest };
}

/** Text files of entries by their number, if most entries have one. */
function findTexts(site: Migration, folder: string, page: string, entries: TomlData[]): Map<number, string> {
  const found = new Map<number, string>();
  entries.forEach((entry, index) => {
    const names = [entry.source, entry.file, entry.path].filter(isText).concat([entry.slug, entry.id].filter(isText).map((slug) => `${page}/${slug}.md`));
    const file = names.filter((name) => name.endsWith('.md')).flatMap((name) => [`${folder}/${name}`, `${folder}/${page}/${name}`]).find((name) => Object.hasOwn(site.files, name));
    if (file) found.set(index, file);
  });
  return found;
}

/** PRISM 2 shows every file in the folder of a blog, so texts that were in no list become drafts. */
function hideOthers(site: Migration, folder: string) {
  const isUsed = (file: string) => site.tomlFiles.some((page) => site.files[page].includes(file.slice(file.indexOf('/') + 1)));
  const hidden = Object.keys(site.files).filter((file) => file.startsWith(folder) && file.endsWith('.md') && !isUsed(file)).filter((file) => {
    const own = readFrontMatter(site.files[file]);
    const written = own.ok ? editFrontMatter(site.files[file], { ...own.data, draft: true }) : undefined;
    if (written?.ok) site.files[file] = written.text;
    return written?.ok;
  });
  if (hidden.length > 0) site.note('blog-drafts', { file: folder }, { count: hidden.length, files: hidden.slice(0, 4).map((file) => file.slice(folder.length)).join(', ') });
}

export function movePosts(site: Migration) {
  const menu = site.read(CONFIG)?.navigation;
  const pages = isTableList(menu) ? menu.flatMap(({ target }) => (isText(target) ? [target] : [])) : [];

  for (const page of new Set(pages)) site.attempt(() => movePage(site, page), `content/${page}.toml`);
}

function movePage(site: Migration, page: string) {
  const folders = ['content', ...site.languages.others.map((language) => `content_${language}`)];
  const lists = folders.flatMap((folder) => {
    const file = `${folder}/${page}.toml`;
    const data = site.read(file);
    const [key, entries] = Object.entries(data ?? {}).find((entry): entry is [string, TomlData[]] => isTableList(entry[1]) && entry[0] !== 'sections') ?? [];
    const texts = entries && findTexts(site, folder, page, entries);
    return key && texts && texts.size > 0 ? [{ folder, file, key, entries, texts }] : [];
  });
  if (lists.length === 0 || site.read(`content/${page}.toml`)?.type === 'blog') return;

  site.replace(page);
  for (const { folder, file, key, entries, texts } of lists) {
    const [first] = texts.values();
    const source = first.slice(folder.length + 1).split('/').slice(0, -1).join('/') || page;
    const posts = new Map<string, string>();
    const left = new Set<string>();
    entries.forEach((entry, index) => {
      const { settings, lines, rest } = toSettings(entry);
      for (const field of rest) left.add(field);
      const old = texts.get(index);
      // The name of the file is the address of the post
      const wanted = toSlug(String(entry.slug ?? '')) || toSlug(old?.split('/').at(-1)!.replace(/\.md$/, '') ?? String(entry.title ?? '')) || `post-${index + 1}`;
      let slug = wanted;
      for (let number = 2; posts.has(`${folder}/${source}/${slug}.md`); number++) slug = `${wanted}-${number}`;

      const text = old ? site.files[old] : '';
      const own = readFrontMatter(text);
      // Settings that cannot be read stay in the text
      const body = own.ok ? own.body.trimStart() : text.replace(/^---\n/, '');
      const written = editFrontMatter([...lines, body].join('\n\n'), { ...settings, ...(own.ok && own.data) });
      if (!written.ok) throw new Error(written.detail ?? written.reason);
      posts.set(`${folder}/${source}/${slug}.md`, written.text);
    });
    for (const old of texts.values()) delete site.files[old];
    hideOthers(site, `${folder}/${source}/`);
    for (const [name, text] of posts) site.files[name] = text;
    site.change(file, (data) => {
      const { markdown, fields } = ownTexts(data);
      for (const field of [key, ...fields, 'sections']) delete data[field];
      data.description = [data.description, markdown].filter(isText).join('\n\n');
      Object.assign(data, { type: 'blog', source });
      if (!data.description) delete data.description;
    });
    if (left.size > 0) site.note('item-fields', { file }, { fields: [...left].join(', ') });
    site.note('blog', { file, line: site.lineOf(file, new RegExp(`^\\s*\\[\\[\\s*${key}`)) }, { count: entries.length, folder: `${folder}/${source}/` });
  }
}
