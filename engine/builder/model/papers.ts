import { readBibtex, valuesOf } from '../../schema/bibtex-reader.ts';
import { editBibtex, removeBibtexEntries, scanBibtex, type NewBibEntry } from '../../edit/index.ts';
import { parseBibTeXInline } from '../../site/lib/bibtexInline.ts';
import { firstNameFirst, nameKeys } from '../../site/lib/names.ts';
import type { Outcome } from './outcome.ts';
import { withFile, type ProjectFiles } from './project.ts';
import { listOf, textOf } from './site.ts';
import { arrangeList, done, EditRefused, readTable, setValue, type Data } from './toml.ts';
import { remembered } from './words.ts';

export interface Paper {
  /** Position in the file */
  index: number;
  key: string;
  type: string;
  /** Field names are in lower case. Values have no outer braces. */
  fields: Record<string, string>;
  /** Where it appeared, as visitors read it */
  venue: string;
}

/** Programs break long texts into lines. Only an empty line starts a new paragraph. */
const withoutBreaks = (text: string) => text.trim().split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).join('\n\n');

const VENUES = ['journal', 'booktitle', 'publisher', 'school', 'institution'];
const venueIn = (fields: Record<string, string>) => plain(VENUES.map((name) => fields[name]).find(Boolean));

/** Reads the venue of the first entry in a text as the website does, with the abbreviations of its file. Most papers share a few. */
const venueReader = remembered((definitions) => remembered((text) => {
  const [paper] = readBibtex(`${text}\n${definitions}`).entries;
  return paper ? venueIn(valuesOf(paper)) : '';
}, 2000), 5);

/** The field that says where each kind of paper has appeared */
const venueFields: Record<string, string> = {
  inproceedings: 'booktitle', conference: 'booktitle', incollection: 'booktitle', book: 'publisher', phdthesis: 'school', mastersthesis: 'school', techreport: 'institution',
};
export const venueOfKind = (type: string) => venueFields[type] ?? 'journal';

/** The field with the venue of a paper, if it has one */
export const venueFieldOf = (type: string, fields: Record<string, string>) => [venueOfKind(type), ...VENUES].find((field) => fields[field]);

function toPapers(text: string): Paper[] {
  const { entries, parts } = scanBibtex(text);
  const partOf = ({ start, end }: { start: number; end: number }) => text.slice(start, end);
  const readVenue = venueReader(parts.filter(({ kind }) => kind === 'string').map(partOf).join('\n'));

  return entries.map((entry, index) => {
    const { key, type } = entry;
    const fields = Object.fromEntries(entry.fields.map((field) => [field.name.toLowerCase(), withoutBreaks(field.text ?? field.raw)]));
    const venues = entry.fields.filter(({ name }) => VENUES.includes(name.toLowerCase()));
    // A paper can name the entry of the volume that it is in, and a value without braces is an abbreviation
    const volume = fields.crossref && entries.find((other) => other.key.toLowerCase() === fields.crossref.toLowerCase());
    const isShort = venues.some((field) => (field.text ?? field.raw) === field.raw);
    const venue = volume ? readVenue(`${partOf(entry)}\n${partOf(volume)}`) : isShort ? readVenue(`@misc{key, ${venues.map(partOf).join(',\n')}}`) : venueIn(fields);
    return { index, key, type: type.toLowerCase(), fields, venue };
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
  return changed.length === next.length ? index : undefined;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const monthOf = (value = '') => MONTHS.indexOf(value.toLowerCase().slice(0, 3)) + 1 || parseInt(value) || 0;
export const monthNames = MONTHS;

/** Newest first, as on the website. */
export const byDate = (a: Pick<Paper, 'fields'>, b: Pick<Paper, 'fields'>) => (parseInt(b.fields.year) || 9999) - (parseInt(a.fields.year) || 9999) || monthOf(b.fields.month) - monthOf(a.fields.month);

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

export const setPaperType = (files: ProjectFiles, file: string, paper: Paper, type: string) => change(files, file, { action: 'setType', entry: paper.index, type });
export const removePapers = (files: ProjectFiles, file: string, indexes: number[]) => withFile(files, file, done(file, removeBibtexEntries(files.texts[file] ?? '', indexes)));

export const isSelected = ({ fields }: Paper) => ['true', 'yes'].includes(fields.selected);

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

/** Adds papers at the end of the file and gives them keys that no other paper has. */
export function addPapers(files: ProjectFiles, file: string, papers: NewBibEntry[]): ProjectFiles {
  const keys = new Set(readPapers(files.texts[file]).map(({ key }) => key));
  // Each one only has to look at the paper before it, which keeps this fast in long lists
  let [before, end] = ['', files.texts[file] ?? ''];
  for (const paper of papers) {
    const base = /^[\w:.+-]+$/.test(paper.key) ? paper.key : makeKey(paper.fields);
    let key = base;
    for (let number = 2; keys.has(key); number++) key = `${base}-${number}`;
    keys.add(key);

    const last = scanBibtex(end).entries.at(-1)?.start ?? 0;
    before += end.slice(0, last);
    end = done(file, editBibtex(end.slice(last), { action: 'add', entry: { ...paper, key } }));
  }
  if (readPapers(before + end).length !== keys.size) throw new EditRefused(file, 'check-failed');
  return withFile(files, file, before + end);
}

/** Whether a paper that was found is in the list already. */
export function isSamePaper(a: Record<string, string>, b: Record<string, string>): boolean {
  const [doi, other] = [a.doi, b.doi].map((text) => text?.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, ''));
  return Boolean(doi && doi === other) || plain(a.title).toLowerCase() === plain(b.title).toLowerCase();
}

/** How many papers a new home page shows, as long as the user has not chosen any. */
const ON_HOME = 3;

/** Puts the newest of the new papers on the home page if it has hardly any. */
export function withHomePapers(present: number, papers: NewBibEntry[]): NewBibEntry[] {
  if (papers.some(({ fields }) => fields.selected)) return papers;
  const newest = papers.map((entry, index) => ({ ...entry, index })).sort(byDate).slice(0, Math.max(ON_HOME - present, 0)).map(({ index }) => index);
  return papers.map((entry, index) => (newest.includes(index) ? { ...entry, fields: { ...entry.fields, selected: 'true' } } : entry));
}

/** Puts a copy of a paper behind it, with a key of its own. */
export function duplicatePaper(files: ProjectFiles, file: string, index: number): ProjectFiles {
  const text = files.texts[file];
  const { entries } = scanBibtex(text);
  const { key, start, end } = entries[index];
  const keys = new Set(entries.map((entry) => entry.key));
  let number = 2;
  while (keys.has(`${key}-${number}`)) number++;

  const copy = done(file, editBibtex(text.slice(start, end), { action: 'setKey', entry: 0, key: `${key}-${number}` }));
  const newline = text.includes('\r\n') ? '\r\n' : '\n';
  // A comment behind the entry stays with it
  const at = end + (/^[ \t]*(%[^\r\n]*)?(?=[\r\n]|$)/.exec(text.slice(end))?.[0].length ?? 0);
  const next = text.slice(0, at) + newline + newline + copy + text.slice(at);
  if (scanBibtex(next).entries.map((entry) => entry.key).join() !== entries.map((entry) => entry.key).toSpliced(index + 1, 0, `${key}-${number}`).join()) throw new EditRefused(file, 'check-failed');
  return withFile(files, file, next);
}

const latin = (text: string) => text.normalize('NFKD').replace(/[^a-zA-Z0-9 ]/g, '').toLowerCase();

/** Such as "lovelace2026programs". */
export function makeKey({ author = '', year = '', title = '' }: Record<string, string>): string {
  const [first] = splitAuthors(author);
  const surname = latin(first?.name ?? '').trim().split(' ').at(-1);
  const word = latin(plain(title)).split(' ').find((part) => part.length > 3);
  return `${surname || 'paper'}${year}${word ?? ''}`;
}

export interface Author {
  /** First name first */
  name: string;
  equal: boolean;
  corresponding: boolean;
  /** As it stands in the file, without the marks */
  raw: string;
}

export const splitAuthors = (text = ''): Author[] =>
  text.split(/\sand\s/).map((part) => part.trim()).filter(Boolean).map((part) => {
    const raw = part.replace(/[#*]/g, '').trim();
    return { name: plain(firstNameFirst(raw)), equal: part.includes('#'), corresponding: part.includes('*'), raw };
  });

/** An author with another name. "Lovelace, Ada" keeps its order in the file. Nothing if the text is no single name. */
export function renameAuthor(author: Author, text: string): Author | undefined {
  const name = text.replace(/[#*{}\\]/g, '').replace(/\s+/g, ' ').trim();
  if (!name || /\sand(\s|$)/.test(name)) return undefined;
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

/** Reads names as people type them: "Ada Lovelace, Alan Turing", "Lovelace, Ada; Turing, Alan", one per line, or joined by "and" or a Chinese comma. */
export function readNames(text: string): Author[] {
  return text.split(/\sand\s|[;；、，&\n]/).flatMap((group) => {
    const parts = group.split(',').map((part) => part.trim()).filter(Boolean);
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

/** The papers of all lists. */
export const papersOf = (files: ProjectFiles): Paper[] => Object.keys(files.texts).filter((path) => /^content\/.*\.bib$/.test(path)).flatMap((path) => readPapers(files.texts[path]));

/** Everybody who appears in the papers, except for the owner of the website. */
export function readCoauthors(files: ProjectFiles, owner: string[]): Coauthor[] {
  const found = new Map<string, Coauthor>();
  const own = new Set(owner.flatMap(keysOf));
  for (const { name } of papersOf(files).flatMap(({ fields }) => splitAuthors(fields.author))) {
    const keys = keysOf(name);
    if (keys.some((key) => own.has(key))) continue;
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
  for (let number = 2; used.has(field); number++) field = `${base}${number}`;
  const entry: Data = { field, label, ...(icon && { icon }) };
  return { files: arrangeList(files, page, ['buttons'], [...buttons.map((_, i) => i), entry]), field };
}
