import type { Path } from '../../schema/index.ts';
import { formatDate, readDate } from '../../site/lib/dates.ts';
import { tagsOf } from '../../site/lib/postFiles.ts';
import { plain, readPapers, splitAuthors } from './papers.ts';
import type { ProjectFiles } from './project.ts';
import { postOn } from './posts.ts';
import { CONFIG, HOME, listOf, tableOf, textOf, type Language } from './site.ts';
import { hasFile, readTable } from './toml.ts';

/** Something that can be edited: a field of a TOML file, a field of a paper, or a line of a text. */
export interface Place {
  file: string;
  path?: Path;
  paper?: number;
  field?: string;
  line?: number;
  /** The word at this line that was pointed at, and how often it stands before it in the same block */
  word?: string;
  before?: number;
}

/** A piece of content that can be recognised on the page, so that a click there finds the place where it is edited. */
export interface Target {
  place: Place;
  /** Letters and digits only */
  text: string;
  /** Pieces of the same group stand close together on the page. */
  group: string;
  inMenu?: boolean;
}

/** Text the way it is compared: without Markdown, punctuation, spaces and capital letters. */
export const compact = (text: string) => text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function* textsIn(value: unknown, path: Path = []): Generator<{ path: Path; text: string }> {
  if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
    for (const [key, item] of Object.entries(value)) yield* textsIn(item, [...path, Array.isArray(value) ? Number(key) : key]);
  } else if (textOf(value)) {
    yield { path, text: textOf(value) };
  }
}

function targetsInTable(files: ProjectFiles, file: string): Target[] {
  return [...textsIn(readTable(files, file))]
    .filter(({ path }) => !['type', 'id', 'source', 'filter', 'target', 'field'].includes(String(path.at(-1))) && path[0] !== 'i18n' && path[0] !== 'features')
    .map(({ path, text }) => {
      const list = path.findLastIndex((part) => typeof part === 'number' && path.length > 1);
      const group = `${file}#${path.slice(0, Math.max(list + 1, 1)).join('.')}`;
      const inMenu = file.endsWith('/config.toml') && (path[0] === 'navigation' || (path[0] === 'site' && path[1] === 'title'));
      return { place: { file, path }, text: compact(text), group, ...(inMenu && { inMenu }) };
    });
}

function targetsInText(files: ProjectFiles, file: string): Target[] {
  const lines = files.texts[file].split(/\r\n|\n|\r/);
  const single = lines.map((text, line) => ({ text, line }));
  const paragraphs: typeof single = [];
  lines.forEach((text, line) => {
    if (!text.trim()) return;
    const last = paragraphs.at(-1);
    if (last && lines.slice(last.line, line).every((part) => part.trim())) last.text += `\n${text}`;
    else paragraphs.push({ text, line });
  });
  return [...single, ...paragraphs].map(({ text, line }) => ({ place: { file, line }, text: compact(text), group: `${file}#${line}` }));
}

function targetsInPapers(files: ProjectFiles, file: string): Target[] {
  return readPapers(files.texts[file]).flatMap(({ index, fields }) => {
    const target = (field: string, text: string): Target => ({ place: { file, paper: index, field }, text: compact(text), group: `${file}#${index}` });
    return [
      ...Object.entries(fields).filter(([field]) => !['selected', 'langid', 'urldate'].includes(field)).map(([field, value]) => target(field, plain(value))),
      ...splitAuthors(fields.author).map(({ name }) => target('author', name)),
      target('year', `${plain(fields.journal || fields.booktitle)} ${fields.year}`),
    ];
  });
}

/** What stands above the text of a post. The text itself is known by its lines. */
function targetsInPost(files: ProjectFiles, name: string, { folder, code }: Language): Target[] {
  const file = [`${folder}/${name}`, `content/${name}`].find((path) => hasFile(files, path));
  if (!file) return [];
  const settings: Record<string, unknown> = { ...readTable(files, `content/${name}`), ...readTable(files, file) };
  const date = readDate(settings.date);
  const target = (field: string, text: string): Target => ({ place: { file, path: [field] }, text: compact(text), group: file });
  return [
    target('title', textOf(settings.title)),
    target('date', date ? formatDate(date, code) : textOf(settings.date)),
    target('description', textOf(settings.description)),
    target('cover', textOf(settings.cover)),
    ...tagsOf(settings.tags).map((tag) => target('tags', tag)),
  ].filter(({ text }) => text !== '');
}

/** The files with the texts of a page */
export const textsOn = (files: ProjectFiles, page: string, language: Language): Array<{ file: string; isPost: boolean }> => {
  const post = postOn(files, page);
  const file = post && [`${language.folder}/${post}`, `content/${post}`].find((path) => hasFile(files, path));
  return file ? [{ file, isPost: true }] : filesOf(files, page, language).filter((name) => name.endsWith('.md')).map((name) => ({ file: name, isPost: false }));
};

/** Everything of a page, its menu and its profile that has an editor. */
export function targetsOf(files: ProjectFiles, page: string, language: Language): Target[] {
  const post = postOn(files, page);
  return filesOf(files, page, language)
    .flatMap((file) => (file.endsWith('.toml') ? targetsInTable(files, file) : file.endsWith('.bib') ? targetsInPapers(files, file) : targetsInText(files, file)))
    // The title of the home page is only a note in its file
    .filter(({ text, place }) => text !== '' && !(place.file.endsWith(`/${HOME}.toml`) && place.path?.length === 1))
    .concat(post ? targetsInPost(files, post, language) : []);
}

/** The files that a page and its menu are made of */
function filesOf(files: ProjectFiles, page: string, { folder }: Language): string[] {
  const find = (name: string) => [`${folder}/${name}`, `content/${name}`].find((file) => hasFile(files, file));
  const pageFile = find(`${page}.toml`);
  const table = pageFile ? readTable(files, pageFile) : null;
  const sections = listOf(tableOf(table).sections);
  const sources = [textOf(table?.source), ...sections.map((section) => textOf(section.source)), ...(page === HOME ? ['publications.bib'] : [])];
  const names = [...new Set([`${folder}/config.toml`, CONFIG, pageFile, page.includes('/') ? undefined : find(`${page}.md`), ...sources.map((source) => source && find(source))])];
  return names.filter((file): file is string => Boolean(file && hasFile(files, file)));
}

/** An element of the page or one of those around it, starting with the innermost. */
export interface Spot {
  text: string;
  /** Address of a picture or link, compared like text */
  address?: string;
}

const isSpot = ({ text, address }: Spot, target: Target) =>
  address ? target.text.length > 3 && address.includes(target.text) : text !== '' && text === target.text;

/** Finds the content that somebody points at. Of several pieces with the same text, it takes the one with the right neighbours. */
export function findTarget(targets: Target[], spots: Spot[], inMenu: boolean): Target | undefined {
  const here = targets.filter((target) => Boolean(target.inMenu) === inMenu);

  for (const [level, spot] of spots.slice(0, 6).entries()) {
    const hits = here.filter((target) => isSpot(spot, target));
    if (hits.length === 0) continue;

    const longest = spot.address ? Math.max(...hits.map(({ text }) => text.length)) : 0;
    const candidates = hits.filter(({ text }) => text.length >= longest);
    for (const outer of spots.slice(level + 1)) {
      const scores = candidates.map(({ group, text }) => here.filter((mate) => mate.group === group && mate.text !== text && mate.text.length > 1 && outer.text.includes(mate.text)).length);
      const best = Math.max(...scores);
      const [first, ...others] = candidates.filter((_, index) => scores[index] === best);
      if (best > 0 && others.every(({ group }) => group === first.group)) return first;
    }
    return candidates[0];
  }

  // Next to a text, such as in the margin of a card
  const around = spots.slice(0, 5).find(({ text }) => text.length < 1200 && here.some((target) => target.text.length > 3 && text.includes(target.text)));
  const inside = around ? here.filter((target) => around.text.includes(target.text)) : [];
  return inside.sort((a, b) => b.text.length - a.text.length)[0];
}
