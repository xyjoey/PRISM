import { splitAtCommas, splitNames, splitOutsideBraces } from '../../schema/bibtex-names.ts';
import { MONTHS, newestFirst, papersIn, readDate, readDefinitions, readEntries, valuesOf, type PaperDate } from '../../schema/bibtex-reader.ts';
import type { Issue } from '../../schema/index.ts';
import { editBibtex, removeBibtexEntries, scanBibtex, type NewBibEntry } from '../../edit/index.ts';
import { parseBibTeXInline } from '../../site/lib/bibtexInline.ts';
import { firstNameFirst, nameKeys, ownerKeys } from '../../site/lib/names.ts';
import type { Outcome } from './outcome.ts';
import { isDeviceName, nameIn, withFile, type ProjectFiles } from './project.ts';
import { HOME, listOf, tableOf, textOf } from './site.ts';
import { arrangeList, done, EditRefused, hasFile, readTable, setValue, type Data } from './toml.ts';
import { remembered } from './words.ts';

/** An entry of a .bib file, with the date that visitors read */
export interface Paper extends PaperDate {
  /** Position in the file */
  index: number;
  key: string;
  type: string;
  /** Field names are in lower case. Values have no outer braces, and abbreviations are written out. */
  fields: Record<string, string>;
  /** Where it appeared, as visitors read it */
  venue: string;
  /** Only there for other papers, such as the volume that they are in */
  isHelper: boolean;
  /** The first and the last one of the entry */
  lines: [number, number];
}

/** Programs break long texts into lines. Only an empty line starts a new paragraph. */
export const withoutBreaks = (text: string) => text.trim().split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).join('\n\n');

const VENUES = ['journal', 'journaltitle', 'booktitle', 'publisher', 'school', 'institution'];
export const venueIn = (fields: Record<string, string>) => plain(VENUES.map((name) => fields[name]).find(Boolean));

/** The fields that say where each kind of paper has appeared. BibLaTeX has other names for some of them. */
const venueFields: Record<string, string[]> = {
  ...Object.fromEntries(['inproceedings', 'conference', 'workshop', 'incollection', 'inbook'].map((type) => [type, ['booktitle']])),
  ...Object.fromEntries(['book', 'booklet', 'mvbook', 'collection', 'proceedings'].map((type) => [type, ['publisher']])),
  ...Object.fromEntries(['phdthesis', 'mastersthesis', 'thesis'].map((type) => [type, ['school', 'institution']])),
  ...Object.fromEntries(['techreport', 'report', 'manual'].map((type) => [type, ['institution', 'school']])),
};

/** The one of these fields that the paper has, or else the usual one */
export function venueOfKind(type: string, fields: Record<string, string>): string {
  const names = venueFields[type] ?? ['journal', 'journaltitle'];
  return names.find((name) => fields[name]) ?? names[0];
}

/** The field with the venue of a paper, if it has one */
export const venueFieldOf = (type: string, fields: Record<string, string>) => [venueOfKind(type, fields), ...VENUES].find((field) => fields[field]);

/** Venue and year for lists */
export const appearedIn = ({ venue, year }: Pick<Paper, 'venue' | 'year'>) => [venue, year].filter(Boolean).join(', ');

function toPapers(text: string): Paper[] {
  const { entries: scanned, parts } = scanBibtex(text);
  const entries = readEntries(text, scanned, readDefinitions(parts.filter(({ kind }) => kind === 'string').map(({ start, end }) => text.slice(start, end))));
  const papers = new Set(papersIn(entries, () => false));

  return entries.map((entry, index) => {
    const { key, type, line, source } = entry;
    const values = valuesOf(entry);
    const fields = Object.fromEntries(entry.fields.map(({ name, value }) => [name.toLowerCase(), withoutBreaks(value)]));
    return { index, key, type: type.toLowerCase(), fields, venue: venueIn(values), ...readDate(values), isHelper: !papers.has(entry), lines: [line, line + source.split('\n').length - 1] };
  });
}

const known = new Map<string, Paper[]>();

/** The papers of a BibTeX text. Long lists are asked for many times with every letter that is typed. */
export function readPapers(text = ''): Paper[] {
  if (!known.has(text)) {
    if (known.size > 20) known.clear();
    known.set(text, toPapers(text));
  }
  return known.get(text)!;
}

/** The .bib file of a page. It has no translations unless somebody made one. */
export function bibFileOf(files: ProjectFiles, page: string, folder: string): string {
  const table = readTable(files, `${folder}/${page}.toml`)?.source ? readTable(files, `${folder}/${page}.toml`) : readTable(files, `content/${page}.toml`);
  const source = textOf(table?.source) || 'publications.bib';
  return hasFile(files, `${folder}/${source}`) ? `${folder}/${source}` : `content/${source}`;
}

/** A paper by its key, and by how many with the same key stand before it. Both stay the same when other papers come and go. */
export type PaperName = [key: string, place: number];

export function nameOfPaper(papers: Paper[], index: number): PaperName {
  const key = papers[index]?.key ?? '';
  return [key, papers.slice(0, index).filter((other) => other.key === key).length];
}

export function findPaper(papers: Paper[], [key, place]: PaperName): Paper | undefined {
  const same = papers.filter((paper) => paper.key === key);
  return same[place] ?? same[0];
}

const isSame = (a: Paper, b: Paper) => a.key === b.key && a.type === b.type && Object.keys({ ...a.fields, ...b.fields }).every((field) => a.fields[field] === b.fields[field]);

/** Where a paper stands after its file has changed, here or in another program. Nothing if it is gone. */
export function followPaper(before: string | undefined, after: string | undefined, index: number): number | undefined {
  const [old, now] = [readPapers(before), readPapers(after)];
  const paper = old[index];
  if (!paper || old === now) return index;

  // What is the same above and below stays as it is, so that a copy with the same key is no question
  const shorter = Math.min(old.length, now.length);
  let start = 0;
  while (start < shorter && isSame(old[start], now[start])) start++;
  let rest = 0;
  while (rest < shorter - start && isSame(old.at(-1 - rest)!, now.at(-1 - rest)!)) rest++;
  if (index < start) return index;
  if (index >= old.length - rest) return index + now.length - old.length;

  const [changed, next] = [old, now].map((papers) => papers.slice(start, papers.length - rest));
  const place = index - start;
  for (const isIt of [isSame, (a: Paper, b: Paper) => a.key === b.key]) {
    const found = next.filter((other) => isIt(paper, other));
    if (found.length > 0) return (found[changed.slice(0, place).filter((other) => isIt(paper, other)).length] ?? found[0]).index;
  }
  // Another key in the same place, unless it is the key of a neighbour that has moved up
  return changed.length === next.length && !changed.some(({ key }) => key === next[place].key) ? index : undefined;
}

const toPlain = remembered((text) => parseBibTeXInline(text).plainText.replace(/\s+/g, ' ').trim(), 50_000);

/** Text without LaTeX, for lists and for comparing. */
export const plain = (text = '') => toPlain(text);

function change(files: ProjectFiles, file: string, edit: Parameters<typeof editBibtex>[1]): ProjectFiles {
  return withFile(files, file, done(file, editBibtex(files.texts[file] ?? '', edit)));
}

export function setPaperField(files: ProjectFiles, file: string, paper: Paper, field: string, value: string): ProjectFiles {
  if (value.trim()) return change(files, file, { action: 'setField', entry: paper.index, field, value });
  return Object.hasOwn(paper.fields, field) ? change(files, file, { action: 'removeField', entry: paper.index, field }) : files;
}

/** BibLaTeX writes year and month into one field, such as date = {2025-06}. */
const isInDate = ({ fields }: Paper, part: 'year' | 'month') => Boolean(fields.date && !fields.year && !(part === 'month' && fields.month));

/** The year as it stands in the file, such as "in press" */
export const yearOf = (paper: Paper) => (isInDate(paper, 'year') ? /^[^-/]*/.exec(paper.fields.date)![0] : paper.fields.year ?? '');

export const setYear = (files: ProjectFiles, file: string, paper: Paper, year: string) =>
  isInDate(paper, 'year') ? setPaperField(files, file, paper, 'date', paper.fields.date.replace(/^[^-/]*/, () => year.trim())) : setPaperField(files, file, paper, 'year', year);

/** The name of the month that the paper itself has, such as "jun" */
export const monthOf = ({ fields }: Paper) => MONTHS[(readDate(fields).month ?? 0) - 1] ?? '';

export function setMonth(files: ProjectFiles, file: string, paper: Paper, month: string): ProjectFiles {
  if (!isInDate(paper, 'month')) return setPaperField(files, file, paper, 'month', month);
  return setPaperField(files, file, paper, 'date', [yearOf(paper), ...(month ? [String(MONTHS.indexOf(month) + 1).padStart(2, '0')] : [])].join('-'));
}

export const setPaperKey = (files: ProjectFiles, file: string, paper: Paper, key: string) => change(files, file, { action: 'setKey', entry: paper.index, key });
export const setPaperType = (files: ProjectFiles, file: string, paper: Paper, type: string) => change(files, file, { action: 'setType', entry: paper.index, type });
export const removePapers = (files: ProjectFiles, file: string, indexes: number[]) => withFile(files, file, done(file, removeBibtexEntries(files.texts[file] ?? '', indexes)));

export const isSelected = ({ fields }: Paper) => /^(true|yes)$/i.test(fields.selected ?? '');

export interface PaperChange {
  paper: Paper;
  field: string;
  /** Without text, the field is taken out */
  value: string;
}

/** Changes fields of many papers in one go. Each entry is edited by itself, and stays as it is if that is not possible. */
export function changePapers(files: ProjectFiles, file: string, changes: PaperChange[]): Outcome {
  if (changes.length === 0) return { files, skipped: [] };
  const text = files.texts[file];
  const { entries } = scanBibtex(text);
  const skipped: string[] = [];
  let result = '';
  let last = 0;

  for (const paper of [...new Set(changes.map((each) => each.paper))].sort((a, b) => a.index - b.index)) {
    const { start, end } = entries[paper.index];
    const entry = text.slice(start, end);
    let next: string | undefined = entry;
    for (const { field, value } of changes.filter((each) => each.paper === paper)) {
      if (next === undefined || (!value.trim() && !Object.hasOwn(paper.fields, field))) continue;
      const edited = editBibtex(next, value.trim() ? { action: 'setField', entry: 0, field, value } : { action: 'removeField', entry: 0, field });
      next = edited.ok ? edited.text : undefined;
    }
    if (next === undefined) skipped.push(plain(paper.fields.title) || paper.key);
    result += text.slice(last, start) + (next ?? entry);
    last = end;
  }
  result += text.slice(last);

  const after = scanBibtex(result).entries;
  if (after.length !== entries.length || after.some(({ key }, index) => key !== entries[index].key)) throw new EditRefused(file, 'check-failed');
  return { files: withFile(files, file, result), skipped };
}

/** The paper that a problem is about. Two papers can have the same key, so the line decides. */
export const paperAt = (papers: Paper[], { entry, line = 0 }: Pick<Issue, 'entry' | 'line'>) => papers.find(({ lines: [first, last] }) => entry !== undefined && line >= first && line <= last);

/** The entry as it stands in the file */
export function sourceOf(text: string, index: number): string {
  const { start, end } = scanBibtex(text).entries[index];
  return text.slice(start, end);
}

export function setPaperSource(files: ProjectFiles, file: string, index: number, source: string): ProjectFiles {
  const text = files.texts[file];
  const entry = source.trim();
  const { entries, parts } = scanBibtex(entry);
  const { start, end } = scanBibtex(text).entries[index];
  const next = text.slice(0, start) + entry + text.slice(end);
  const isWhole = entries.length === 1 && parts.length === 0 && entry.startsWith('@') && entries[0].end === entry.length;
  if (!isWhole || scanBibtex(next).entries.length !== scanBibtex(text).entries.length) throw new EditRefused(file, 'incomplete-entry');
  return withFile(files, file, next);
}

function freeKey(wanted: string, taken: Set<string>): string {
  let key = wanted;
  for (let number = 2; taken.has(key); number++) key = `${wanted}-${number}`;
  return key;
}

/** Adds papers at the end of the file and gives them keys that no other paper has. */
export function addPapers(files: ProjectFiles, file: string, papers: NewBibEntry[]): ProjectFiles {
  const present = readPapers(files.texts[file]);
  const keys = new Set(present.map(({ key }) => key));
  // Each one only has to look at the paper before it, which keeps this fast in long lists
  let [before, end] = ['', files.texts[file] ?? ''];
  for (const paper of papers) {
    const key = freeKey(/^[\w:.+-]+$/.test(paper.key) ? paper.key : makeKey(paper.fields), keys);
    keys.add(key);

    const last = scanBibtex(end).entries.at(-1)?.start ?? 0;
    before += end.slice(0, last);
    end = done(file, editBibtex(end.slice(last), { action: 'add', entry: { ...paper, key } }));
  }
  if (readPapers(before + end).length !== present.length + papers.length) throw new EditRefused(file, 'check-failed');
  return withFile(files, file, before + end);
}

/** Whether a paper that was found is in the list already. */
export function isSamePaper(a: Record<string, string>, b: Record<string, string>): boolean {
  const [doi, other] = [a.doi, b.doi].map((text) => text?.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, ''));
  return Boolean(doi && doi === other) || plain(a.title).toLowerCase() === plain(b.title).toLowerCase();
}

/** The section of the home page for the papers with a star, if there are more of them than it shows */
export function fullSection(files: ProjectFiles, folder: string, file: string) {
  const home = [`${folder}/${HOME}.toml`, `content/${HOME}.toml`].find((name) => hasFile(files, name)) ?? '';
  const sections = listOf(readTable(files, home)?.sections);
  const index = sections.findIndex(({ type, filter, source, keywords, types, years }) =>
    type === 'publications' && filter === 'selected' && (textOf(source) || 'publications.bib') === nameIn(file) && !keywords && !types && !years);
  if (index < 0) return undefined;

  const { limit: written, view } = sections[index];
  // As many as in a short list that says nothing about it
  const limit = Number(written) >= 1 ? Math.floor(Number(written)) : view === 'full' ? Infinity : 5;
  const count = listedPapers(files, file).filter(isSelected).length;
  return count > limit ? { count, limit, place: { file: home, path: ['sections', index, 'limit'] } } : undefined;
}

/** How many papers a new home page shows, as long as the user has not chosen any. */
const ON_HOME = 3;

/** Puts the newest of the new papers on the home page if it has hardly any. Those without a year can be of any age. */
export function withHomePapers(present: number, papers: NewBibEntry[]): NewBibEntry[] {
  if (papers.some(({ fields }) => fields.selected)) return papers;
  const newest = papers.map((entry) => ({ entry, ...readDate(entry.fields) }))
    .sort((a, b) => Number(!a.year) - Number(!b.year) || newestFirst(a, b))
    .slice(0, Math.max(ON_HOME - present, 0)).map(({ entry }) => entry);
  return papers.map((entry) => (newest.includes(entry) ? { ...entry, fields: { ...entry.fields, selected: 'true' } } : entry));
}

/** Puts a copy of a paper behind it, with a key of its own. */
export function duplicatePaper(files: ProjectFiles, file: string, index: number): ProjectFiles {
  const text = files.texts[file];
  const { entries } = scanBibtex(text);
  const { key, start, end } = entries[index];
  const copyKey = freeKey(key, new Set(entries.map((entry) => entry.key)));

  const copy = done(file, editBibtex(text.slice(start, end), { action: 'setKey', entry: 0, key: copyKey }));
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  // A comment behind the entry stays with it
  const at = end + (/^[ \t]*(%[^\r\n]*)?(?=[\r\n]|$)/.exec(text.slice(end))?.[0].length ?? 0);
  const next = text.slice(0, at) + newline + newline + copy + text.slice(at);
  if (scanBibtex(next).entries.map((entry) => entry.key).join() !== entries.map((entry) => entry.key).toSpliced(index + 1, 0, copyKey).join()) throw new EditRefused(file, 'check-failed');
  return withFile(files, file, next);
}

const latin = (text: string) => text.normalize('NFKD').replace(/[^a-zA-Z0-9 ]/g, '').toLowerCase();

/** Such as "lovelace2026programs". */
export function makeKey(fields: Record<string, string>): string {
  const surname = latin(authorNames(fields.author)[0] ?? '').trim().split(' ').at(-1);
  const word = latin(plain(fields.title)).split(' ').find((part) => part.length > 3);
  return `${surname || 'paper'}${readDate(fields).year ?? ''}${word ?? ''}`;
}

/** Whether the key was made from the fields as they are now */
const isMadeKey = ({ key, fields }: Paper) => key.replace(/-\d+$/, '') === makeKey(fields);

/** Whether a paper that was added empty still waits for its first author, and so for a key with a name */
export const isUnnamed = (paper: Paper) => paper.key.startsWith('paper') && isMadeKey(paper);

/** Makes the key anew after a change of the fields, unless somebody has chosen another one. */
export function followWithKey(files: ProjectFiles, file: string, paper: Paper): ProjectFiles {
  const { index, fields } = paper;
  if (!isMadeKey(paper)) return files;
  const papers = readPapers(files.texts[file]);
  const wanted = makeKey(papers[index].fields);
  return makeKey(fields) === wanted ? files : setPaperKey(files, file, paper, freeKey(wanted, new Set(papers.map((other) => other.key))));
}

export interface Author {
  /** First name first */
  name: string;
  equal: boolean;
  corresponding: boolean;
  /** As it stands in the file, without the marks */
  raw: string;
  /** Not a person, but the words "and others" */
  isRest: boolean;
}

const readAuthors = remembered((text): Author[] => {
  const authors = splitNames(text).map((part) => {
    const raw = part.replace(/[#*]/g, '').trim();
    const isRest = /^(others|et\.?\s*al\.?)$/i.test(raw);
    return { name: plain(firstNameFirst(raw)), equal: part.includes('#'), corresponding: part.includes('*'), raw: isRest ? 'others' : raw, isRest };
  }).filter(({ name }) => name);
  return [...authors.filter(({ isRest }) => !isRest), ...authors.filter(({ isRest }) => isRest)];
}, 20_000);

/** The authors as the website reads them, in its order. "And others" comes last. */
export const splitAuthors = (text = '') => readAuthors(text);
export const authorNames = (text?: string) => splitAuthors(text).filter(({ isRest }) => !isRest).map(({ name }) => name);

/** What has become of an author whose name was changed: several of them after "Ada Lovelace and Alan Turing", and none as long as there is no name. */
export function renameAuthor(author: Author, text: string): Author[] {
  // Braces hold a name with "and" together
  const [first = '', ...others] = isTogether(author.raw) ? [text] : splitNames(text.replace(/\s+/g, ' '));
  const renamed = withName(author, first);
  return renamed ? [renamed, ...others.flatMap(splitAuthors)] : [];
}

/** Whether a name is in braces. The last one can still be missing. */
const isTogether = (raw: string) => /^\{[^{}\\]+\}?$/.test(raw);

/** "Lovelace, Ada" keeps its order in the file. */
function withName(author: Author, text: string): Author | undefined {
  const name = text.replace(/[#*{}\\]/g, '').replace(/\s+/g, ' ').trim();
  if (!name) return undefined;
  if (isTogether(author.raw) || isTogether(text)) return { ...author, name, raw: `{${name}}` };
  const [last, first, ...others] = author.raw.split(',').map((part) => part.trim());
  if (!first || others.length > 0 || name.includes(',')) return { ...author, name, raw: name };
  const [surname, given] = [plain(last), plain(first)];
  if (name.endsWith(` ${surname}`)) return { ...author, name, raw: `${last}, ${name.slice(0, -surname.length).trim()}` };
  if (name.startsWith(`${given} `)) return { ...author, name, raw: `${name.slice(given.length).trim()}, ${first}` };
  return { ...author, name, raw: name };
}

export const joinAuthors = (authors: Author[]) => authors.map(({ raw, equal, corresponding }) => `${raw}${equal ? '#' : ''}${corresponding ? '*' : ''}`).join(' and ');

const isEastAsian = (text: string) => /^[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}·\s]+$/u.test(text);

/** Whether the two are one name, as in "Lovelace, Ada", "García Márquez, Gabriel", "van der Berg, Jan Peter" or "Smith, J. K." */
const isLastNameFirst = (last: string, first: string) =>
  !isEastAsian(last) && !isEastAsian(first) && (!/\s/.test(last) || !/\s/.test(first) || /^\p{Ll}/u.test(last) || /^(\p{Lu}\.?[\s-]*)+$/u.test(first));

/**
 * Reads names as people type them: "Ada Lovelace, Alan Turing", "Lovelace, Ada; Turing, Alan", one per line, or joined by "and" or a Chinese comma.
 * Braces hold a name together, as in "{Institute for Science and Technology}".
 */
export function readNames(text: string): Author[] {
  return splitOutsideBraces(text, /\sand(?=\s|$)|[;；、，&\n]/).flatMap((group) => {
    const parts = splitAtCommas(group);
    const pairs = parts.flatMap((part, index) => (index % 2 === 0 ? [[part, parts[index + 1] ?? '']] : []));
    return parts.length % 2 === 0 && pairs.every(([last, first]) => isLastNameFirst(last, first)) ? pairs.map((pair) => pair.join(', ')) : parts;
  }).flatMap((name) => splitAuthors(name));
}

const knownKeys = new Map<string, string[]>();

/** Names with a key in common are the same person for the website. */
function keysOf(name: string): string[] {
  if (knownKeys.size > 20_000) knownKeys.clear();
  if (!knownKeys.has(name)) knownKeys.set(name, nameKeys(name));
  return knownKeys.get(name)!;
}

export const sameName = (a: string, b: string) => keysOf(a).some((key) => keysOf(b).includes(key));

export interface Coauthor {
  name: string;
  /** Number of papers */
  count: number;
}

/** Tells the owner of the website from others, by every name that the website knows. */
export function ownerIn(files: ProjectFiles): (name: string) => boolean {
  const authors = Object.keys(files.texts).filter((file) => file.endsWith('/config.toml')).map((file) => tableOf(readTable(files, file)?.author));
  const own = ownerKeys(authors, listOf(readTable(files, PEOPLE)?.people));
  return (name) => keysOf(name).some((key) => own.has(key));
}

/** The papers that visitors see in a list. */
export function listedPapers(files: ProjectFiles, file: string): Paper[] {
  const isOwner = ownerIn(files);
  // A volume that the owner has edited is a work of its own
  return readPapers(files.texts[file]).filter(({ isHelper, fields }) => !isHelper || authorNames(fields.editor).some(isOwner));
}

/** The papers of all lists. */
export const papersOf = (files: ProjectFiles): Paper[] => Object.keys(files.texts).filter((path) => /^content\/.*\.bib$/.test(path)).flatMap((path) => listedPapers(files, path));

/** Everybody who appears in the papers, except for the owner of the website. */
export function readCoauthors(files: ProjectFiles): Coauthor[] {
  const found = new Map<string, Coauthor>();
  const isOwner = ownerIn(files);
  for (const name of papersOf(files).flatMap(({ fields }) => authorNames(fields.author))) {
    if (isOwner(name)) continue;
    const keys = keysOf(name);
    const coauthor = keys.map((key) => found.get(key)).find(Boolean) ?? { name, count: 0 };
    coauthor.count += 1;
    keys.forEach((key) => found.set(key, coauthor));
  }
  return [...new Set(found.values())].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const PEOPLE = 'content/collaborators.toml';

export interface Person {
  index: number;
  name: string;
  homepage: string;
  aliases: string[];
}

export const readPeople = (files: ProjectFiles): Person[] =>
  listOf(readTable(files, PEOPLE)?.people).map((person, index) => ({
    index,
    name: textOf(person.name),
    homepage: textOf(person.homepage),
    aliases: Array.isArray(person.aliases) ? person.aliases.map(textOf) : [],
  }));

export const findPerson = (people: Person[], name: string) => people.find((person) => [person.name, ...person.aliases].some((other) => sameName(other, name)));

export function setHomepage(files: ProjectFiles, name: string, homepage: string): ProjectFiles {
  const people = readPeople(files);
  const person = findPerson(people, name);
  if (person) return setValue(files, PEOPLE, ['people', person.index, 'homepage'], homepage);
  return homepage ? arrangeList(files, PEOPLE, ['people'], [...people.map(({ index }) => index), { name, homepage }]) : files;
}

/** A button of the user, defined once for all papers. */
export interface OwnButton {
  field: string;
  label: string;
  icon: string;
}

export const readButtons = (files: ProjectFiles, page: string): OwnButton[] =>
  listOf(readTable(files, page)?.buttons).map(({ field, label, icon }) => ({ field: textOf(field).toLowerCase(), label: textOf(label) || textOf(field), icon: textOf(icon) }));

export function addButton(files: ProjectFiles, page: string, { label, icon }: Pick<OwnButton, 'label' | 'icon'>, taken: string[]): { files: ProjectFiles; field: string } {
  const buttons = readButtons(files, page);
  const base = latin(label).replace(/ /g, '').replace(/^\d+/, '') || 'button';
  const used = new Set([...taken, ...buttons.map(({ field }) => field)]);
  let field = base;
  // Its files are in a folder with the name of the field
  for (let number = 2; used.has(field) || isDeviceName(field); number++) field = `${base}${number}`;
  const entry: Data = { field, label, ...(icon && { icon }) };
  return { files: arrangeList(files, page, ['buttons'], [...buttons.map((_, i) => i), entry]), field };
}
