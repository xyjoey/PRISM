import type { NewBibEntry } from '../../edit/index.ts';
import { isShared, templateTexts } from '../../schema/index.ts';
import { labelOf } from '../../site/lib/i18n/config.ts';
import example from './example.json' with { type: 'json' };
import { type Asset, freePath, type ProjectFiles, withFile, withoutFiles } from './project.ts';
import { addPapers, plain, readPapers, removePapers, withHomePapers } from './papers.ts';
import { addPage, CONFIG, HOME, languagesOf, listOf, pagesOf, removePage, tableOf, textOf, usualPages } from './site.ts';
import { arrangeList, type Data, hasFile, isBorrowed, readTable, withValue, writeTable } from './toml.ts';
import { isBlank, withOriginal } from '../../site/lib/translation.ts';

/**
 * What the example website of this version holds, to tell it from the work of the user: a print of each text, the size of
 * each other file, the titles of the papers, and the settings that are about a person or their website. tests/builder/starter.test.ts writes it.
 */
export interface Example {
  texts: Record<string, string>;
  assets: Record<string, number>;
  papers: Record<string, string>;
  settings: Record<string, Data>;
}
const { texts, assets, papers, settings }: Example = example;

/** Differs as soon as one letter of the text does. Git may change the line ends. */
export function printOf(text: string): string {
  const lines = text.replace(/\r\n/g, '\n');
  let hash = 0x811c9dc5;
  for (let at = 0; at < lines.length; at++) hash = Math.imul(hash ^ lines.charCodeAt(at), 0x01000193) >>> 0;
  return `${lines.length}-${hash.toString(36)}`;
}

/** Texts and pages, but no settings or styles */
const isWritten = (path: string) => /\.(toml|md|bib)$/.test(path) && !path.endsWith('/config.toml');

/**
 * Whether all texts are still those of the example, so that a start with a clean website loses nothing.
 * The settings may have changed, because they are kept.
 */
export function isTemplate(files: ProjectFiles): boolean {
  const written = Object.keys(files.texts).filter(isWritten);
  return written.length > 0 && written.every((path) => texts[path] === printOf(files.texts[path]));
}

/** Whether every file is still the one of the example, so that nobody misses them. */
export function isUntouched(files: ProjectFiles): boolean {
  const isSame = <Content>(now: Record<string, Content>, before: object, isKept: (path: string) => boolean) => Object.keys(now).length === Object.keys(before).length && Object.keys(now).every(isKept);
  return isSame(files.texts, texts, (path) => texts[path] === printOf(files.texts[path])) && isSame(files.assets, assets, (path) => isExampleFile(files, path));
}

/** Whether a value is still the example of the template. */
const isExample = (value: unknown): boolean =>
  typeof value === 'string'
    ? templateTexts.some((text) => value.includes(text.replace(/"/g, '')) && (!text.startsWith('"') || value === text.replace(/"/g, '')))
    : typeof value === 'object' && value !== null && Object.values(value).some(isExample);

/** Other files with text, such as the code of a map. A user's own styles are none of the example. */
const isExampleText = (files: ProjectFiles, next: ProjectFiles, path: string) => !path.endsWith('/config.toml') && !isWritten(path) && next.texts[path] === files.texts[path] && texts[path] === printOf(files.texts[path]);

/** The template's entries in one file: their position and title. */
export function examplesIn(files: ProjectFiles, file: string): Array<{ index: number; title: string }> {
  if (file.endsWith('.bib')) return readPapers(files.texts[file]).filter(({ key, fields }) => Object.hasOwn(papers, key) && papers[key] === plain(fields.title)).map(({ index, fields }) => ({ index, title: plain(fields.title) }));
  return listOf(readTable(files, file)?.items).flatMap((item, index) => (isExample(item) ? [{ index, title: textOf(item.title) }] : []));
}

export function removeExamples(files: ProjectFiles, file: string): ProjectFiles {
  const examples = examplesIn(files, file).map(({ index }) => index);
  if (file.endsWith('.bib')) return removePapers(files, file, examples);
  const count = listOf(readTable(files, file)?.items).length;
  return arrangeList(files, file, ['items'], Array.from({ length: count }, (_, i) => i).filter((i) => !examples.includes(i)));
}

/** A photo can have been replaced under its old name. */
const isExampleFile = (files: ProjectFiles, path: string) => files.assets[path] !== undefined && files.assets[path].size === assets[path];

/** The settings of one language without those of the example. */
export function ownSettings(files: ProjectFiles, file: string): Data {
  const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const isOwn = (name: string, value: unknown, before: Data) =>
    name === 'avatar' ? !isExampleFile(files, `public${textOf(value)}`) : !Object.hasOwn(before, name) || !isSame(value, before[name]);

  return Object.fromEntries(Object.entries(readTable(files, file) ?? {}).map(([part, value]) => {
    const before = settings[file]?.[part];
    if (before === undefined) return [part, value];
    if (Array.isArray(value)) return [part, value.filter((item) => !listOf(before).some((other) => isSame(item, other)))];
    return [part, Object.fromEntries(Object.entries(tableOf(value)).filter(([name, inner]) => isOwn(name, inner, tableOf(before))))];
  }).filter(([, value]) => Object.keys(value as object).length > 0));
}

/** Texts by language */
type Texts = Record<string, string>;

export interface Answers {
  /** By language, the main one first. One name is enough for all of them. */
  names: Texts;
  /** How the papers spell the name, if they do it in another way */
  aliases?: string[];
  position?: Texts;
  institution?: Texts;
  bio?: Texts;
  interests?: Record<string, string[]>;
  /** E-mail and accounts, by field */
  social?: Texts;
  photo?: Asset;
  /** Names from `usualPages`, and "news" for the list on the home page */
  pages?: string[];
  papers?: NewBibEntry[];
  theme?: { name?: string; accent?: string };
}

const translationsIn = (files: ProjectFiles) => [...new Set(Object.keys(files.texts).map((path) => path.match(/^content_([^/]+)\//)?.[1]).filter((code) => code !== undefined))];

/** Puts a translation in the place of content/, and the former main language into a folder of its own. */
/** Lists whose entries have a name. In a translation they only have what is different, such as the text and not the colour. */
const NAMED = [['badges', 'name'], ['buttons', 'field']];

function makeMain(files: ProjectFiles, code: string, former: string): ProjectFiles {
  let next = files;
  for (const [path, text] of Object.entries(files.texts)) {
    const name = path.slice(path.indexOf('/') + 1);
    const [original, translation] = [`content/${name}`, `content_${code}/${name}`];
    if (path === original && hasFile(files, translation)) next = withFile(next, `content_${former}/${name}`, text);
    if (path !== translation || isBorrowed(files, path)) continue;

    const [base, own] = [readTable(files, original), readTable(files, translation)];
    if (!path.endsWith('.toml') || !hasFile(files, original) || !base || !own) {
      next = withFile(next, original, text);
      continue;
    }
    const named = NAMED.filter(([list]) => own[list] !== undefined).map(([list, field]) => [
      list,
      listOf(own[list]).map((entry) => ({ ...listOf(base[list]).find((other) => other[field] === entry[field]), ...entry })),
    ]);
    next = writeTable(next, original, withOriginal(base, { ...own, ...Object.fromEntries(named) }));
  }
  return next;
}

function chooseLanguages(files: ProjectFiles, codes: string[]): ProjectFiles {
  const former = languagesOf(files)[0].code;
  const next = codes[0] !== former && translationsIn(files).includes(codes[0]) ? makeMain(files, codes[0], former) : files;
  const unused = translationsIn(next).filter((code) => !codes.slice(1).includes(code));
  return withoutFiles(next, Object.keys(next.texts).filter((path) => unused.some((code) => path.startsWith(`content_${code}/`))));
}

const PAPERS = 'publications';

/** What stays on the home page: the biography, and what the user wants to have. */
function homeSections(sections: Data[], pages: string[]): Data[] {
  return sections.filter(({ type, source }) => {
    if (type === 'markdown') return source === 'bio.md';
    if (type === 'publications') return pages.includes(PAPERS);
    if (type === 'posts') return pages.includes('blog');
    return type === 'list' && source === 'news.toml' && pages.includes('news');
  });
}

/** Makes a website from the answers. The example texts go away, and the website must hold nothing else. */
export function startClean(files: ProjectFiles, { names, aliases = [], position = {}, institution = {}, bio = {}, interests = {}, social = {}, photo, pages = [PAPERS], papers = [], theme = {} }: Answers): ProjectFiles {
  const codes = Object.keys(names);
  const [main] = codes;
  const mainName = names[main] || Object.values(names).find(Boolean)!;
  let next = files;
  for (const path of Object.keys(files.texts).filter((name) => name.endsWith('/config.toml'))) {
    next = writeTable(next, path, ownSettings(files, path));
  }
  next = chooseLanguages(next, codes);

  for (const { index, name, isHome, link } of pagesOf(next, languagesOf(next)[0]).toReversed()) {
    if (link === undefined && !isHome && !(name === PAPERS && pages.includes(PAPERS))) next = removePage(next, index);
  }
  for (const path of Object.keys(next.texts)) {
    const [folder, name] = [path.slice(0, path.indexOf('/')), path.slice(path.indexOf('/') + 1)];
    const isMain = folder === 'content';
    const code = isMain ? main : folder.slice('content_'.length);
    if (name === 'bio.md') next = withFile(next, path, bio[code] ? `${bio[code].trim()}\n` : isMain ? '' : undefined);
    else if (isMain && name === 'publications.bib') next = withFile(next, path, '');
    else if (isMain && (name === 'collaborators.toml' || (name === 'news.toml' && pages.includes('news')))) next = writeTable(next, path, {});
    else if (name === `${HOME}.toml`) {
      const about = readTable(next, path) ?? {};
      const own = interests[code]?.length ? interests[code] : undefined;
      const home = { ...withValue(about, ['profile', 'research_interests'], own), sections: homeSections(listOf(about.sections), pages) };
      next = writeTable(next, path, isMain ? home : Object.fromEntries(Object.entries(home).filter(([, value]) => !isBlank(value))));
    } else if (name === 'config.toml' && path !== CONFIG) {
      // The former main language had all settings, and most of them exist only once
      const config = Object.fromEntries(Object.entries(readTable(next, path) ?? {}).filter(([part]) => !isShared([part])));
      const ownPart = (part: string) => Object.fromEntries(Object.entries(tableOf(config[part])).filter(([field]) => !isShared([part, field])));
      const author = { ...(names[code] && { name: names[code] }), ...(position[code] && { title: position[code] }), ...(institution[code] && { institution: institution[code] }) };
      next = writeTable(next, path, { ...config, site: { ...ownPart('site'), ...(names[code] && { title: names[code] }) }, author: { ...ownPart('author'), ...author } });
    } else if ((isWritten(path) && name !== `${PAPERS}.toml`) || isExampleText(files, next, path)) next = withFile(next, path, undefined);
  }

  const config = readTable(next, CONFIG) ?? {};
  const photoPath = freePath(next, 'public', 'photo.jpg');
  if (photo) next = withFile(next, photoPath, photo);
  next = writeTable(next, CONFIG, {
    ...config,
    site: { description: '', ...tableOf(config.site), title: mainName },
    author: { ...tableOf(config.author), name: mainName, title: position[main] ?? '', institution: institution[main] ?? '', avatar: photo ? photoPath.slice('public'.length) : textOf(tableOf(config.author).avatar), ...(aliases.length > 0 && { aliases }) },
    social: { ...tableOf(config.social), ...Object.fromEntries(Object.entries(social).filter(([, value]) => value.trim())) },
    features: { ...tableOf(config.features), enable_likes: false },
    theme: { ...tableOf(config.theme), ...theme },
    i18n: {
      ...tableOf(config.i18n),
      enabled: codes.length > 1,
      locales: codes,
      default_locale: main,
      fixed_locale: main,
      labels: Object.fromEntries(codes.map((code) => [code, labelOf(code)])),
    },
  });

  for (const page of usualPages) if (page.name !== PAPERS && pages.includes(page.name)) next = addPage(next, page);
  if (pages.includes(PAPERS)) next = addPapers(next, `content/${PAPERS}.bib`, withHomePapers(0, papers));

  const everything = Object.values(next.texts).join('\n');
  return withoutFiles(next, Object.keys(next.assets).filter((path) => isExampleFile(next, path) && !everything.includes(path.slice('public'.length))));
}
