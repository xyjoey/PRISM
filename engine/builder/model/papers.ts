import { editBibtex, scanBibtex, type BibEntry, type NewBibEntry } from '../../edit/index.ts';
import { parseBibTeXInline } from '../../site/lib/bibtexInline.ts';
import { firstNameFirst, nameKeys } from '../../site/lib/names.ts';
import { withFile, type ProjectFiles } from './project.ts';
import { listOf, textOf } from './site.ts';
import { arrangeList, done, EditRefused, readTable, setValue, type Data } from './toml.ts';

export interface Paper {
  /** Position in the file */
  index: number;
  key: string;
  type: string;
  /** Field names are in lower case. Values have no outer braces. */
  fields: Record<string, string>;
}

/** Programs break long texts into lines. Only an empty line starts a new paragraph. */
const withoutBreaks = (text: string) => text.trim().split(/\n\s*\n/).map((paragraph) => paragraph.replace(/\s+/g, ' ').trim()).join('\n\n');

const toPaper = ({ key, type, fields }: BibEntry, index: number): Paper => ({
  index,
  key,
  type: type.toLowerCase(),
  fields: Object.fromEntries(fields.map((field) => [field.name.toLowerCase(), withoutBreaks(field.text ?? field.raw)])),
});

const known = new Map<string, Paper[]>();

/** The papers of a BibTeX text. Long lists are asked for many times with every letter that is typed. */
export function readPapers(text = ''): Paper[] {
  if (!known.has(text)) {
    if (known.size > 20) known.clear();
    known.set(text, scanBibtex(text).entries.map(toPaper));
  }
  return known.get(text)!;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const monthOf = (value = '') => MONTHS.indexOf(value.toLowerCase().slice(0, 3)) + 1 || parseInt(value) || 0;
export const monthNames = MONTHS;

/** Newest first, as on the website. */
export const byDate = (a: Paper, b: Paper) => (parseInt(b.fields.year) || 9999) - (parseInt(a.fields.year) || 9999) || monthOf(b.fields.month) - monthOf(a.fields.month);

/** Text without LaTeX, for lists and for comparing. */
export const plain = (text = '') => parseBibTeXInline(text).plainText.replace(/\s+/g, ' ').trim();

export const venueOf = ({ fields }: Paper) => plain(fields.journal || fields.booktitle || fields.publisher || fields.school || fields.institution);

function change(files: ProjectFiles, file: string, edit: Parameters<typeof editBibtex>[1]): ProjectFiles {
  return withFile(files, file, done(file, editBibtex(files.texts[file] ?? '', edit)));
}

export function setPaperField(files: ProjectFiles, file: string, paper: Paper, field: string, value: string): ProjectFiles {
  if (value.trim()) return change(files, file, { action: 'setField', entry: paper.index, field, value });
  return Object.hasOwn(paper.fields, field) ? change(files, file, { action: 'removeField', entry: paper.index, field }) : files;
}

export const setPaperType = (files: ProjectFiles, file: string, paper: Paper, type: string) => change(files, file, { action: 'setType', entry: paper.index, type });
export const removePaper = (files: ProjectFiles, file: string, index: number) => change(files, file, { action: 'remove', entry: index });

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

/** Everybody who appears in the papers, except for the owner of the website. */
export function readCoauthors(files: ProjectFiles, owner: string[]): Coauthor[] {
  const found = new Map<string, Coauthor>();
  const own = new Set(owner.flatMap(keysOf));
  const papers = Object.keys(files.texts).filter((path) => /^content\/.*\.bib$/.test(path)).flatMap((path) => readPapers(files.texts[path]));

  for (const { name } of papers.flatMap(({ fields }) => splitAuthors(fields.author))) {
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
