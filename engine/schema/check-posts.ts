import { readDate } from '../site/lib/dates.ts';
import { firstHeading, folderOf, readPostFile, tagsOf } from '../site/lib/postFiles.ts';
import { siteAddress } from '../site/lib/siteAddress.ts';
import { papersIn, readBibtex } from './bibtex-reader.ts';
import { checkFields, isClearDate } from './check-fields.ts';
import { checkLinks } from './check-pages.ts';
import { closest } from './closest.ts';
import type { Report } from './issue.ts';
import { mergeLine } from './lines.ts';
import { postsIn } from './post-addresses.ts';
import { postSchema } from './posts.ts';
import { CONFIG, tableOf, type Site } from './site.ts';
import type { TomlFile } from './toml.ts';

/** Keys of the papers that posts can name: those in all .bib files. */
const paperKeys = (files: Site['files']) =>
  Object.keys(files).filter((file) => /^content\/.+\.bib$/.test(file)).flatMap((file) => papersIn(readBibtex(files[file]).entries, () => true).map(({ key }) => key));

/** Checks the posts of a blog in one language. */
export function checkPosts(site: Site, folder: string, target: string, address: string) {
  const { files, find, read, references, report, used } = site;
  const page = find(folder, `${target}.toml`);
  const toml = page && read(page);
  if (!toml || toml.data.type !== 'blog') return;

  const original = find('content', `${target}.toml`);
  const source = folderOf(original && read(original)?.data.source, target);
  const place = { file: page, path: ['source'], line: toml.lineOf(['source']) };
  if (toml.data.source !== undefined && folderOf(toml.data.source, target) !== source) report('blog-folder', { ...place, params: { folder: `${folder}/${source}` } });
  const posts = postsIn(site, source);
  // One post is enough for all languages
  if (posts.length === 0 && folder === 'content') report('blog-empty', { ...place, params: { folder: `content/${source}` } });

  for (const { name, slug, sameAs } of posts) {
    const file = `${folder}/${name}`;
    if (!Object.hasOwn(files, file)) continue;
    used.add(name);
    if (sameAs) report('post-same-address', { file, params: { other: sameAs, address: `/${address}/${slug}` } });

    const post = readPostFile(files[file]);
    if (!post.ok) {
      if (mergeLine(files[file])) continue;
      report(`post-${post.mistake ?? 'settings'}`, { file, line: post.line, params: { text: files[file].split('\n')[post.line - 1].trim() } });
      continue;
    }

    const { settings, body } = post;
    const settingLines = files[file].slice(0, files[file].length - body.length).split('\n');
    const lineOf: TomlFile['lineOf'] = ([field]) => settingLines.findIndex((line) => line.startsWith(`${field}:`)) + 1 || 1;
    const lists = (['tags', 'authors', 'papers'] as const).filter((field) => typeof settings[field] === 'string').map((field) => [field, tagsOf(settings[field])]);
    const fields = { data: { ...settings, ...Object.fromEntries(lists) }, lineOf };
    // Lists look different in YAML and in TOML. Nothing else in a post has to be there.
    const reportField: Report = (code, where) =>
      code === 'expects-blocks' || code === 'missing-field' ? report('post-links', { ...where, path: ['links'] }) : report(code, where);
    checkFields(postSchema, file, fields, reportField);
    checkLinks(site, file, fields, postSchema, `${address}/${slug}`);

    const isTranslation = folder !== 'content' && Object.hasOwn(files, `content/${name}`);
    const { title, date } = settings;
    if (!title && !firstHeading(body)) report('post-title', { file, line: 1 });
    // Without a date of its own, a translation has that of the original
    const hasDate = date === undefined || date === '' ? isTranslation || /(^|\/)\d{4}-\d{2}-\d{2}-/.test(name) : readDate(date) || !isClearDate(String(date));
    if (!hasDate) report('post-date', { file, line: lineOf(['date']) });

    const wanted = tagsOf(settings.papers);
    const known = wanted.length > 0 ? paperKeys(files) : [];
    for (const key of wanted.filter((key) => !known.includes(key))) {
      const suggestion = closest(key, known);
      report(suggestion ? 'post-paper-misspelt' : 'post-paper', { file, line: lineOf(['papers']), params: { key, ...(suggestion && { suggestion }) } });
    }

    references.checkMarkdown('\n'.repeat(settingLines.length - 1) + body, `${address}/${slug}`, { file }, []);
  }
}

/** A blog that no menu leads to is switched off, and its posts wait for the day it comes back. */
export function findUnusedBlogs({ files, read, report, translations, used }: Site): Set<string> {
  const switchedOff = new Set<string>();
  for (const file of Object.keys(files)) {
    const [, folder, target] = file.match(/^(content(?:_[\w-]+)?)\/(.+)\.toml$/) ?? [];
    if (!target || used.has(`${target}.toml`) || !/^\s*type\s*=\s*["']blog["']/m.test(files[file])) continue;

    if (folder === 'content') report('blog-off', { file, params: { target } });
    for (const { name } of postsIn({ files, translations }, folderOf(read(file)?.data.source, target))) switchedOff.add(name);
    switchedOff.add(`${target}.toml`);
  }
  return switchedOff;
}

/** Search engines and feed readers need full addresses. */
export function checkSiteAddress({ config, report }: Site) {
  if (siteAddress(tableOf(config.data.site).url)) return;

  report('site-address', { file: CONFIG, path: ['site', 'url'], line: config.lineOf(['site', 'url']) });
}
