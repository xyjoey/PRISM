// Finds every address in the content that leads to a file in public/ or to a page of this website. What is listed as a
// use of a file and what is changed when the file gets another name come from the same reader, so they are always the same.
import { linkFields } from '../../schema/bibtex.ts';
import type { Path } from '../../schema/index.ts';
import { toAddress, toFileOrWebsite, toLinkAddress } from '../../site/lib/address.ts';
import { listPosts } from '../../site/lib/postFiles.ts';
import { siteAddress } from '../../site/lib/siteAddress.ts';
import { changePapers, readButtons, readPapers } from './papers.ts';
import { changeEach, type Outcome } from './outcome.ts';
import { withFile, type ProjectFiles } from './project.ts';
import { blogFolder, CONFIG, HOME, languagesOf, pagesOf, sourcesOf, tableOf } from './site.ts';
import type { Place } from './targets.ts';
import { readTable, writeTable, type Data } from './toml.ts';

/** Gets a path from the root of the website, such as "images/a.png" or "cv", and returns the new one if it changes. */
export type Visit = (path: string, place: Place) => string | undefined;

interface Surroundings {
  /** Address of the page that shows the text, because "../a.png" starts there */
  base: string;
  /** Full address of the website, if the owner says it */
  site?: string;
}

const decode = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** What stands between the address and the first ? or #, without the slashes around it. Nothing for other websites. */
function pathIn(address: string | undefined, { site }: Surroundings): string | undefined {
  const own = site && address?.startsWith(site) ? address.slice(site.length - 1) : address;
  if (!own?.startsWith('/') || own.startsWith('//')) return undefined;
  return decode(own.replace(/[?#][^]*$/, '')).replace(/^\/+|\/+$/g, '');
}

type Resolve = (written: string) => string | undefined;

/** The written address with another path in it. What follows ? or # and the way of writing it stay. */
function replacePath(written: string, path: string, next: string, resolve: Resolve, around: Surroundings, folder = ''): string {
  const isEncoded = /%[\da-f]{2}/i.test(written);
  const write = (text: string) => (isEncoded ? encodeURI(text) : text).replace(/[\s()<>"'\\]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);
  // "/demo/" can stand for "/demo/index.html", but a file has no slash at its end
  const restOf = (text: string) => (next.endsWith('.html') ? text.replace(/^\//, '') : text);
  const inFolder = folder && path.startsWith(`${folder}/`) && next.startsWith(`${folder}/`) ? [[path.slice(folder.length + 1), next.slice(folder.length + 1)]] : [];
  const lastPart = [path, next].map((address) => address.slice(address.lastIndexOf('/') + 1));

  for (const [before, after] of [[path, next], ...inFolder, lastPart]) {
    for (const form of [before, encodeURI(before)]) {
      const at = written.lastIndexOf(form);
      if (at < 0) continue;
      const changed = written.slice(0, at) + write(after) + restOf(written.slice(at + form.length));
      if (pathIn(resolve(changed), around) === next) return changed;
    }
  }
  return `/${write(next)}${restOf(written.match(/\/?(?:[?#][^]*)?$/)![0])}`;
}

const CODE = /(?<=^|\n)[ \t]*(`{3,}|~{3,})[^]*?(?:\n[ \t]*\1[`~]*[ \t]*(?=\r?\n|$)|$)|(?<!`)(`+)(?!`)(?:(?!\n\s*\n)[^])*?[^`]\2(?!`)/g;
const URL_WORD = String.raw`(?:[^\s<>()\\]|\\.|\((?:[^\s<>()\\]|\\.)*\))+`;

/** Where addresses stand in a text, each with a sign that is always there */
const SLOTS: Array<[sign: string, slot: RegExp]> = [
  // [text](address "title") and ![picture](address)
  ['](', new RegExp(String.raw`(?<=\]\(\s*)${URL_WORD}`, 'g')],
  ['](', /(?<=\]\(\s*<)[^<>\n]+/g],
  // [name]: address
  [']:', /(?<=(?:^|\n) {0,3}\[[^\]\n]+\]:[ \t]*<?)[^\s<>]+/g],
  // <img src="address">
  ['=', /(?<=\s(?:src|href|poster|data)\s*=\s*")[^"]+/gi],
  ['=', /(?<=\s(?:src|href|poster|data)\s*=\s*')[^']+/gi],
  ['srcset', /(?<=\ssrcset\s*=\s*["'](?:[^"']*,)?\s*)[^\s"',]+/gi],
  // The address of a video by itself
  ['/', /(?<=^[ \t>]*)\/[^\s<>]+\.(?:mp4|webm)(?=[ \t]*$)/gim],
  // Styles
  ['url(', /(?<=url\(\s*["']?)[^\s"')]+/gi],
  ['@import', /(?<=@import\s+["'])[^"']+/gi],
  // LaTeX in papers
  ['\\', /(?<=\\(?:href|url)\s*\{)[^\s{}]+/g],
];

/** Goes through the addresses in a Markdown text, HTML or CSS. Code that is only shown stays as it is. */
function mapText(text: string, around: Surroundings, visit: (path: string, at: number) => string | undefined): string {
  if (!/[/.]/.test(text)) return text;
  const blank = (part: string) => part.replace(/[^\n]/g, ' ');
  const readable = text.includes('`') || text.includes('~~~') ? text.replace(CODE, blank) : text;
  const found = SLOTS.filter(([sign]) => readable.includes(sign)).flatMap(([, slot]) => [...readable.matchAll(slot)].map((match) => ({ at: match.index, written: match[0] })));
  if (around.site && text.includes(around.site)) {
    const whole = new RegExp(String.raw`${around.site.replace(/[.*+?^$()|[\]\\{}]/g, String.raw`\$&`)}[^\s<>()"']*[^\s<>()"'.,;:!?，。；：！？]`, 'g');
    found.push(...[...readable.matchAll(whole)].map((match) => ({ at: match.index, written: match[0] })));
  }

  let result = '';
  let end = 0;
  for (const { at, written } of found.sort((a, b) => a.at - b.at || b.written.length - a.written.length)) {
    if (at < end) continue;
    const resolve = (address: string) => {
      const plain = address.replace(/\\([!-/:-@[-`{-~])/g, '$1');
      if (/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(plain)) return plain;
      const full = `https://site.invalid${around.base}`;
      return URL.canParse(plain, full) ? new URL(plain, full).href.slice('https://site.invalid'.length) : undefined;
    };
    const path = pathIn(resolve(written), around);
    const next = path ? visit(path, at) : undefined;
    if (next === undefined) continue;
    result += text.slice(end, at) + replacePath(written, path!, next, resolve, around);
    end = at + written.length;
  }
  return result + text.slice(end);
}

/** Fields that hold words. A title such as "cv.pdf" is no address. */
const WORDS = new Set(['title', 'label', 'name', 'subtitle', 'content', 'description', 'date', 'updated', 'place', 'html', 'tag', 'tags', 'badges', 'keywords', 'color', 'research_interests', 'aliases']);
/** Names of files in content/ and of fields */
const NAMES = new Set(['type', 'id', 'source', 'target', 'field', 'filter', 'css', 'component']);

const toPicture = (text: string) => toFileOrWebsite(text) ?? (text.includes('@') ? toFileOrWebsite(`/${text}`) : undefined);

function mapData(value: unknown, path: Path, around: Surroundings, visit: (address: string, path: Path) => string | undefined): unknown {
  if (Array.isArray(value)) {
    const next = value.map((item, index) => mapData(item, [...path, index], around, visit));
    return next.some((item, index) => item !== value[index]) ? next : value;
  }
  if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
    const next = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapData(item, [...path, key], around, visit)]));
    return Object.keys(next).some((key) => next[key] !== (value as Data)[key]) ? next : value;
  }
  const field = String(path.findLast((part) => typeof part === 'string'));
  if (typeof value !== 'string' || NAMES.has(field)) return value;

  const changed = mapText(value, around, (address) => visit(address, path));
  if (changed !== value || WORDS.has(field) || /\s/.test(value.trim())) return changed;
  const resolve = (text: string) => toLinkAddress(text) ?? toPicture(text);
  const address = pathIn(resolve(value.trim()), around);
  const next = address && visit(address, path);
  return next ? replacePath(value, address, next, resolve, around) : value;
}

const withoutLatex = (value: string) => value.replace(/\\url(?=\{)|\\(?=[_%&#$~{}])|[{}]/g, '').trim();

/** The fields of a paper that change, by name. The website looks for "a.pdf" in the folder of its field. */
function mapPaper(fields: Record<string, string>, folders: Map<string, string>, around: Surroundings, visit: (address: string, field: string) => string | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(fields).flatMap(([field, value]) => {
    const folder = folders.get(field);
    if (folder === undefined) {
      const changed = mapText(value, around, (address) => visit(address, field));
      return changed === value ? [] : [[field, changed]];
    }
    const resolve = (text: string) => toAddress(text, folder);
    const written = withoutLatex(value);
    const address = pathIn(resolve(written), around);
    const next = address && visit(address, field);
    return next ? [[field, replacePath(written, address, next, resolve, around, folder)]] : [];
  }));
}

/** Where the texts of the website are shown, by name without the folder of the language */
function basesOf(files: ProjectFiles): Map<string, string> {
  const bases = new Map<string, string>();
  for (const { name, type } of pagesOf(files, languagesOf(files)[0]).filter(({ link }) => link === undefined)) {
    const base = name === HOME ? '/' : `/${name}/`;
    for (const [folder] of [['content'], ...languagesOf(files).map((language) => [language.folder])]) {
      for (const source of [`${name}.toml`, ...sourcesOf(readTable(files, `${folder}/${name}.toml`))]) if (!bases.has(source)) bases.set(source, base);
    }
    if (type === 'blog') for (const post of listPosts(Object.keys(files.texts), blogFolder(files, name))) bases.set(post.name, `${base}${post.slug}/`);
  }
  return bases;
}

function paperFolders(files: ProjectFiles): Map<string, string> {
  const own = Object.keys(files.texts).filter((file) => file.endsWith('.toml') && files.texts[file].includes('buttons')).flatMap((file) => readButtons(files, file).map(({ field }) => field));
  return new Map([...linkFields, ...own, 'preview'].map((field) => [field, field === 'preview' ? 'papers' : field === 'pdfurl' ? 'pdf' : field]));
}

const isRead = (file: string) => /\.(toml|md|bib|html|css)$/.test(file);

/** Visits every address in one file. */
function mapFile(files: ProjectFiles, file: string, around: Surroundings, folders: Map<string, string>, visit: Visit): ProjectFiles | Outcome {
  const text = files.texts[file];
  if (file.endsWith('.bib')) {
    return changePapers(files, file, readPapers(text).flatMap((paper) => {
      const changes = mapPaper(paper.fields, folders, around, (address, field) => visit(address, { file, paper: paper.index, field }));
      return Object.entries(changes).map(([field, value]) => ({ paper, field, value }));
    }));
  }

  let next = files;
  if (/\.(toml|md)$/.test(file)) {
    const table = readTable(files, file) ?? {};
    const changed = mapData(table, [], around, (address, path) => visit(address, { file, path })) as Data;
    if (changed !== table) next = writeTable(files, file, changed);
  }
  if (file.endsWith('.toml')) return next;

  const now = next.texts[file];
  // The settings at the top of a post are done already
  const start = file.endsWith('.md') ? (/^\uFEFF?---[ \t]*\r?\n[^]*?\n---[ \t]*(?=\r?\n|$)/.exec(now)?.[0].length ?? 0) : 0;
  const lineOf = (at: number) => now.slice(0, start + at).split('\n').length - 1;
  const body = mapText(now.slice(start), around, (address, at) => visit(address, { file, line: lineOf(at) }));
  return body === now.slice(start) ? next : withFile(next, file, now.slice(0, start) + body);
}

function surroundings(files: ProjectFiles) {
  const site = siteAddress(tableOf(readTable(files, CONFIG)?.site).url);
  const bases = basesOf(files);
  return (file: string): Surroundings => ({ base: bases.get(file.slice(file.indexOf('/') + 1)) ?? '/', ...(site && { site }) });
}

/** Corrects everything that leads to a file or page with a new address. Files that cannot be edited are named. */
export function moveAddresses(files: ProjectFiles, move: (path: string) => string | undefined, locked: string[] = []): Outcome {
  const [around, folders] = [surroundings(files), paperFolders(files)];
  const touched = Object.keys(files.texts).filter((file) => isRead(file) && [...usesInFile(files, file, around(file), folders).keys()].some((path) => move(path) !== undefined));
  return changeEach(files, touched, (file) => file, (all, file) => mapFile(all, file, around(file), folders, move), locked);
}

type Uses = Map<string, Place[]>;

const known = new Map<string, { text: string; around: string; uses: Uses }>();
const addTo = (uses: Uses, path: string, places: Place[]) => uses.set(path, [...(uses.get(path) ?? []), ...places]);

function usesInFile(files: ProjectFiles, file: string, around: Surroundings, folders: Map<string, string>): Uses {
  const key = JSON.stringify([around, file.endsWith('.bib') && [...folders]]);
  const before = known.get(file);
  if (before?.text === files.texts[file] && before.around === key) return before.uses;

  const uses: Uses = new Map();
  mapFile(files, file, around, folders, (path, place) => void addTo(uses, path, [place]));
  known.set(file, { text: files.texts[file], around: key, uses });
  return uses;
}

const answers = new WeakMap<object, Uses>();

/** Every place that leads to a file or page of this website, by the path that it leads to. */
export function usesIn(files: ProjectFiles): Uses {
  if (!answers.has(files.texts)) {
    const [around, folders] = [surroundings(files), paperFolders(files)];
    const all: Uses = new Map();
    for (const file of Object.keys(files.texts).filter(isRead)) usesInFile(files, file, around(file), folders).forEach((places, path) => addTo(all, path, places));
    answers.set(files.texts, all);
  }
  return answers.get(files.texts)!;
}
