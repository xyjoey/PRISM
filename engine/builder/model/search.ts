// Everything of the website that somebody may look for, with the place where it is edited.
import type { z } from 'zod';
import { aboutSchema, configSchema, fieldMeta, unwrap, type Path } from '../../schema/index.ts';
import { namesIn, type NameKind } from './names.ts';
import { byDate, plain, readCoauthors, readPapers, splitAuthors } from './papers.ts';
import { postsOf } from './posts.ts';
import type { ProjectFiles } from './project.ts';
import { blogFolder, CONFIG, HOME, languagesOf, listOf, pagesOf, tableOf, textOf, type Language } from './site.ts';
import type { Place } from './targets.ts';
import { hasFile, readTable } from './toml.ts';
import { fold, wordsOf } from './words.ts';

/** Parts of the Builder that belong to no page */
export type Panel = 'profile' | 'pages' | 'look' | 'people' | 'names' | 'files' | 'languages' | 'settings' | 'problems';

export type Goal =
  | { to: 'place'; place: Place }
  | { to: 'page'; page: string }
  | { to: 'link'; index: number }
  | { to: 'person'; name: string }
  | { to: 'file'; path: string }
  | { to: 'panel'; panel: Panel }
  | { to: 'name'; kind: NameKind; name: string };

export type FoundKind = 'page' | 'section' | 'entry' | 'post' | 'paper' | 'person' | 'file' | 'setting' | NameKind;

export interface Entry {
  kind: FoundKind;
  title: string;
  /** What tells it from others with the same title */
  detail: string;
  goal: Goal;
  /** Folded text: the titles in all languages, and all other words that lead to it */
  names: string[];
  more: string;
}

export const entry = (kind: FoundKind, title: string, detail: string, goal: Goal, more: string[] = [], titles: string[] = []): Entry =>
  ({ kind, title, detail, goal, names: [...new Set([title, ...titles].filter(Boolean).map(fold))], more: fold([detail, ...more].join('\n')) });

/** Enough papers, posts, pages and files that looking through them takes longer than searching. Smaller websites stay as simple as they are. */
export function isLarge({ texts, assets }: ProjectFiles): boolean {
  const names = Object.keys(texts);
  const papers = names.filter((file) => file.endsWith('.bib')).reduce((count, file) => count + readPapers(texts[file]).length, 0);
  return papers + names.filter((file) => file.endsWith('.md')).length + Object.keys(assets).length > 40;
}

/** Settings that have no field with a name of their own */
const isSetting = (schema: z.ZodType) => fieldMeta(schema) && !fieldMeta(schema)!.movedTo;

function* settingsIn(schema: z.ZodType, path: Path, parents: string[]): Generator<{ path: Path; titles: string[]; parents: string[] }> {
  const { shape } = unwrap(schema) as z.ZodObject;
  if (!shape) return;
  for (const [name, field] of Object.entries(shape as Record<string, z.ZodType>)) {
    if (!isSetting(field)) continue;
    const meta = fieldMeta(field)!;
    const titles = [meta.title, meta.zh.title];
    // Some groups only have the name that they have in the file, which says nothing to people
    const isNamed = meta.title !== name;
    if (isNamed) yield { path: [...path, name], titles, parents };
    yield* settingsIn(field, [...path, name], isNamed ? titles : parents);
  }
}

/** `locale` is the language of the Builder. Titles in all other languages of the website are found too. */
export function searchable(files: ProjectFiles, language: Language, locale: 'en' | 'zh'): Entry[] {
  const languages = languagesOf(files);
  const at = locale === 'zh' ? 1 : 0;
  const fileOf = (name: string) => [`${language.folder}/${name}`, `content/${name}`].find((file) => hasFile(files, file)) ?? `content/${name}`;
  const titlesOf = languages.map((each) => pagesOf(files, each));
  const all: Entry[] = [];

  for (const page of pagesOf(files, language)) {
    const others = titlesOf.map((pages) => pages[page.index]?.title ?? '');
    if (page.link !== undefined) {
      all.push(entry('page', page.title, page.link, { to: 'link', index: page.index }, [], others));
      continue;
    }
    all.push(entry('page', page.title, `/${page.isHome ? '' : page.name}`, { to: 'page', page: page.name }, [], others));

    const file = fileOf(`${page.name}.toml`);
    const table = readTable(files, file);
    const entriesIn = (path: Path, list: unknown, inFile = file) => listOf(list).forEach((item, index) => {
      const title = plainText(textOf(item.title) || textOf(item.label) || textOf(item.content));
      if (title) all.push(entry('entry', title, page.title, { to: 'place', place: { file: inFile, path: [...path, index, item.title ? 'title' : 'content'] } }, ['subtitle', 'date', 'content', 'description', 'place'].map((name) => textOf(item[name]))));
    });
    entriesIn(['items'], table?.items);
    listOf(table?.sections).forEach((section, index) => {
      if (textOf(section.title)) all.push(entry('section', textOf(section.title), page.title, { to: 'place', place: { file, path: ['sections', index, 'title'] } }, [textOf(section.id), textOf(section.type)]));
      entriesIn(['sections', index, 'items'], section.items);
      const source = textOf(section.source);
      if (section.type === 'list' && source.endsWith('.toml')) entriesIn(['news'], readTable(files, fileOf(source))?.news, fileOf(source));
    });
    if (page.type === 'blog') {
      const folder = blogFolder(files, page.name);
      const translations = languages.map((each) => new Map(postsOf(files, folder, each).map((post) => [post.name, post.title])));
      for (const { name, title, date, tags, file: post } of postsOf(files, folder, language)) all.push(entry('post', title, [date, ...tags].filter(Boolean).join(', '), { to: 'place', place: { file: post } }, [name], translations.map((titles) => titles.get(name) ?? '')));
    }
  }

  for (const file of Object.keys(files.texts).filter((path) => /^content\/.*\.bib$/.test(path))) {
    for (const paper of [...readPapers(files.texts[file])].sort(byDate)) {
      const { fields, key, index, venue } = paper;
      all.push(entry('paper', plain(fields.title) || key, [venue, fields.year].filter(Boolean).join(', '), { to: 'place', place: { file, paper: index, field: 'title' } }, [splitAuthors(fields.author).map(({ name }) => name).join('\n'), key, plain(fields.keywords), plain(fields.badges)]));
    }
  }

  const owner = Object.keys(files.texts).filter((file) => file.endsWith('/config.toml')).map((file) => textOf(tableOf(readTable(files, file)?.author).name));
  for (const { name, count } of readCoauthors(files, owner)) all.push(entry('person', name, String(count), { to: 'person', name }));
  for (const { kind, name, count } of namesIn(files)) all.push(entry(kind, name, String(count), { to: 'name', kind, name }));
  for (const path of Object.keys(files.assets)) all.push(entry('file', path.slice(path.lastIndexOf('/') + 1), path, { to: 'file', path }));

  const config = `${language.folder}/config.toml`;
  const settings = [
    ...[...settingsIn(configSchema, [], [])].filter(({ path }) => !['navigation', 'badges', 'sections'].includes(String(path[0]))).map((setting) => ({ ...setting, file: ['theme', 'i18n'].includes(String(setting.path[0])) || !hasFile(files, config) ? CONFIG : config })),
    ...[...settingsIn(aboutSchema.shape.profile, ['profile'], [])].map((setting) => ({ ...setting, file: fileOf(`${HOME}.toml`) })),
  ];
  for (const { file, path, titles, parents } of settings) all.push(entry('setting', titles[at], parents[at] ?? '', { to: 'place', place: { file, path } }, [...parents, path.join(' ')], titles));
  return all;
}

/** A line of Markdown as people read it */
const plainText = (text: string) => text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`#>]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);

const ORDER: FoundKind[] = ['page', 'setting', 'section', 'post', 'paper', 'person', 'tag', 'badge', 'keyword', 'entry', 'file'];

/** How well an entry fits, or nothing if one of the words is not in it */
function scoreOf({ names, more, kind }: Entry, words: string[], whole: string): number | undefined {
  const scores = names.flatMap((name) => scoreOfName(name, more, words, whole) ?? []);
  return scores.length > 0 ? Math.max(...scores) - ORDER.indexOf(kind) / ORDER.length : undefined;
}

function scoreOfName(name: string, more: string, words: string[], whole: string): number | undefined {
  let score = name === whole ? 100 : name.startsWith(whole) ? 60 : 0;
  for (const word of words) {
    const at = name.indexOf(word);
    if (at === 0) score += 12;
    else if (at > 0) score += /[\p{L}\p{N}]/u.test(name[at - 1]) && /[a-z0-9]/.test(word[0]) ? 5 : 9;
    else if (more.includes(word)) score += 1;
    else return undefined;
  }
  return score;
}

/** The entries that hold every word, the best ones first. Without words, the pages and what else is there first. */
export function findEntries(entries: Entry[], query: string): Entry[] {
  const words = wordsOf(query);
  if (words.length === 0) return entries.filter(({ kind }) => kind === 'page');
  const whole = words.join(' ');
  return entries
    .flatMap((each) => {
      const score = scoreOf(each, words, whole);
      return score === undefined ? [] : [{ each, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ each }) => each);
}
