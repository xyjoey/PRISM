// Reads a .bib file for the website and for the check. It uses the scanner of the editor, so that all three see the same
// papers, and adds what the text of a field means: abbreviations, joined parts and entries that refer to others.
import { skipSpace } from '../edit/arrange.ts';
import { scanBibtex, valueEnd, type BibEntry as ScannedEntry } from '../edit/bibtex-scan.ts';
import { excerpt, lineCounter } from './lines.ts';

export interface BibField {
  /** As written, so it can have capital letters. */
  name: string;
  /** The text without its outer braces or quotes, with abbreviations written out. */
  value: string;
  line: number;
  /** The value as written. */
  raw: string;
  /** Where `name = value` starts and ends in the source of the entry. */
  start: number;
  end: number;
}

export interface BibEntry {
  type: string;
  /** Empty if the entry has none. */
  key: string;
  line: number;
  fields: BibField[];
  /** The author's own text of the whole entry, with \n at line ends. */
  source: string;
  /** Where the fields end in the source: before the last bracket. */
  bodyEnd: number;
  /** The entry that `crossref` names. */
  parent?: BibEntry;
}

export type BibProblemCode =
  | 'bib-stray-at'
  | 'bib-key'
  | 'bib-key-comma'
  | 'bib-empty'
  | 'bib-field'
  | 'bib-bare-value'
  | 'bib-comma'
  | 'bib-unclosed-value'
  | 'bib-unclosed-entry'
  | 'bib-quote'
  | 'bib-closed-early';

export interface BibProblem {
  code: BibProblemCode;
  line: number;
  entry?: string;
  params: Record<string, string>;
  /** Whether the entry is left out. */
  lost?: boolean;
}

export interface BibFile {
  entries: BibEntry[];
  problems: BibProblem[];
}

export const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const ENTRY_IN_VALUE = /^[ \t]*@[ \t]*[A-Za-z]+\s*[{(]\s*[^\s,{}=]*\s*,/m;
const FIELD_IN_VALUE = /,\s*\n\s*[A-Za-z][\w-]*\s*=\s*[{"]/;
const FIELD_AFTER_ENTRY = /,?\s*[A-Za-z][\w-]*\s*=\s*["{\d]/y;
const HEAD_WITHOUT_BRACE = /^[ \t]*@[ \t]*(?:article|book|booklet|conference|in(?:book|collection|proceedings)|manual|mastersthesis|misc|online|patent|phdthesis|proceedings|report|techreport|thesis|unpublished)\b\s*[^\s{(]/gim;

/** What an entry takes over from the one that its `crossref` names. Links and pictures belong to one paper only. */
const INHERITED = ['year', 'month', 'date', 'journal', 'journaltitle', 'booktitle', 'publisher', 'series', 'venue_short', 'volume', 'number', 'institution', 'school'];

/** Entries of BibLaTeX that hold settings or data for other entries. */
const HELPERS = ['set', 'xdata'];

interface Scan {
  entries: ScannedEntry[];
  broken: { start: number; end: number }[];
  definitions: string[];
}

const shift = <Item extends { start: number; end: number }>(items: Item[], by: number) => items.map((item) => ({ ...item, start: item.start + by, end: item.end + by }));

/** With a brace missing here and one too many further down, a field can hide whole entries. This finds them again. */
function scan(text: string): Scan {
  const { entries, parts } = scanBibtex(text);

  for (const entry of entries) {
    for (const field of entry.fields) {
      const hidden = field.raw.search(ENTRY_IN_VALUE);
      if (hidden < 0) continue;

      const at = field.valueStart + hidden;
      const [before, after] = [scan(text.slice(0, at)), scan(text.slice(at))];
      return {
        entries: [...before.entries, ...shift(after.entries, at).map((found) => ({ ...found, bodyStart: found.bodyStart + at, bodyEnd: found.bodyEnd + at, fields: shift(found.fields, at) }))],
        broken: [...before.broken, ...shift(after.broken, at)],
        definitions: [...before.definitions, ...after.definitions],
      };
    }
  }

  return {
    entries,
    broken: parts.filter(({ kind }) => kind === 'unreadable'),
    definitions: parts.filter(({ kind }) => kind === 'string').map(({ start, end }) => text.slice(start, end)),
  };
}

/** The parts of a value that are joined by #. */
export function partsOf(raw: string): string[] {
  const parts: string[] = [];
  for (let at = 0; at < raw.length; ) {
    let end = at;
    if (raw[at] === '{' || raw[at] === '"') {
      const quoted = raw[at] === '"';
      let depth = 0;
      for (end = at + 1; end < raw.length && !(depth === 0 && raw[end] === (quoted ? '"' : '}')); end++) {
        if (raw[end] === '\\') end++;
        else if (raw[end] === '{') depth++;
        else if (raw[end] === '}' && depth > 0) depth--;
      }
      end++;
    } else {
      while (end < raw.length && !/[\s#%]/.test(raw[end])) end++;
    }
    parts.push(raw.slice(at, end));
    at = skipSpace(raw, end, '%');
    if (raw[at] !== '#') break;
    at = skipSpace(raw, at + 1, '%');
  }
  return parts;
}

type Abbreviations = Map<string, string>;

const isWord = (part: string) => !/^["{]|^\d+$/.test(part);

const textOf = (raw: string, abbreviations: Abbreviations) =>
  partsOf(raw).map((part) => (/^["{]/.test(part) ? part.slice(1, -1) : abbreviations.get(part.toLowerCase()) ?? part)).join('').trim();

/** The names in a value that stand for a text elsewhere in the file. Those of months work everywhere. */
export const abbreviationsIn = (raw: string) => partsOf(raw).filter((part) => isWord(part) && !MONTHS.includes(part.toLowerCase()));

export function readDefinitions(definitions: string[]): Abbreviations {
  const abbreviations: Abbreviations = new Map(MONTHS.map((month) => [month, month]));
  for (const definition of definitions) {
    const [entry] = scanBibtex(definition.replace(/^@[^{(]*([{(])/, '@string-definition$1key,')).entries;
    for (const { name, raw } of entry?.fields ?? []) abbreviations.set(name.toLowerCase(), textOf(raw, abbreviations));
  }
  return abbreviations;
}

interface Diagnosis {
  code: BibProblemCode;
  at: number;
  params?: Record<string, string>;
}

/** Why an entry cannot be read, and where that is. The text ends where the entry has to end at the latest. */
function diagnose(text: string, start: number): { name: string; problem: Diagnosis } {
  const space = (at: number) => skipSpace(text, at, '%');
  const lines = lineCounter(text);
  const typeStart = space(start + 1);
  const [type] = text.slice(typeStart).match(/^[\w-]*/)!;
  const keyStart = space(space(typeStart + type.length) + 1);
  const key = text.slice(keyStart).match(/^[^\s,{}=%()]*/)![0];
  const name = key || `@${type}`;
  let at = space(keyStart + key.length);

  if (text[at] === '=') at = keyStart;
  else if (at >= text.length) return { name, problem: { code: 'bib-unclosed-entry', at: start } };
  else if (text[at] !== ',') {
    const withSpaces = text.slice(keyStart).match(/^([^,{}=\n]*),/)?.[1].trim();
    return withSpaces ? { name: withSpaces, problem: { code: 'bib-key', at: keyStart, params: { key: withSpaces } } } : { name, problem: { code: 'bib-key-comma', at: start } };
  }

  let last: { name: string; at: number; raw: string } | undefined;
  for (;;) {
    while (at < text.length && (text[at] === ',' || space(at) !== at)) at = text[at] === ',' ? at + 1 : space(at);
    const swallowed = last && FIELD_IN_VALUE.test(last.raw);
    if (swallowed) return { name, problem: { code: 'bib-unclosed-value', at: last!.at, params: { field: last!.name } } };
    if (at >= text.length || text[at] === '@') return { name, problem: { code: 'bib-unclosed-entry', at: last?.at ?? start } };

    const [written = '', field] = text.slice(at).match(/^([^\s"#%(),={}@]+)\s*=\s*/) ?? [];
    if (!field) {
      if (last?.raw.startsWith('"')) return { name, problem: { code: 'bib-quote', at: last.at, params: { field: last.name } } };
      return { name, problem: { code: 'bib-field', at, params: { text: excerpt(text, lines(at)) } } };
    }

    const valueStart = space(at + written.length);
    let end: number;
    try {
      end = valueEnd(text, valueStart);
    } catch {
      const isOpen = /["{]/.test(text[valueStart] ?? '');
      return { name, problem: isOpen ? { code: 'bib-unclosed-value', at, params: { field } } : { code: 'bib-field', at, params: { text: excerpt(text, lines(at)) } } };
    }
    last = { name: field, at, raw: text.slice(valueStart, end) };
    at = end;
  }
}

/** The first field with no comma behind it, although another field follows. */
function fieldWithoutComma(text: string, { fields }: ScannedEntry) {
  return fields.find((field, index) => index < fields.length - 1 && text[skipSpace(text, field.end, '%')] !== ',');
}

/** What the entries of a text say. Each is linked to the one that its `crossref` names. */
export function readEntries(text: string, scanned: ScannedEntry[], abbreviations: Abbreviations): BibEntry[] {
  const lineAt = lineCounter(text);
  const entries: BibEntry[] = scanned.map(({ type, key, start, end, bodyEnd, fields }) => ({
    type,
    key,
    line: lineAt(start),
    fields: fields.map((field) => ({
      name: field.name,
      // Most values are one text in braces, which the scanner has read already
      value: field.text !== null && /^["{]/.test(field.raw) ? field.text.trim() : textOf(field.raw, abbreviations),
      line: lineAt(field.start),
      raw: field.raw,
      start: field.start - start,
      end: field.end - start,
    })),
    source: text.slice(start, end),
    bodyEnd: bodyEnd - start,
  }));

  const byKey = new Map(entries.map((entry) => [entry.key.toLowerCase(), entry]));
  for (const entry of entries) {
    const wanted = entry.fields.find(({ name }) => name.toLowerCase() === 'crossref')?.value.toLowerCase();
    const parent = wanted && byKey.get(wanted);
    if (parent && parent !== entry) entry.parent = parent;
  }
  return entries;
}

/** Reads every paper that can be read. The others are among the problems, and so is whatever looks like a mistake. */
export function readBibtex(source: string): BibFile {
  const text = source.replace(/\r\n?/g, '\n');
  const lineAt = lineCounter(text);
  const { entries: scanned, broken, definitions } = scan(text);
  const abbreviations = readDefinitions(definitions);
  const problems: BibProblem[] = [];

  for (const entry of scanned) {
    const { type, key, start, end } = entry;
    const report = (code: BibProblemCode, at: number, params: Record<string, string> = {}, lost = false) =>
      problems.push({ code, line: lineAt(at), entry: key || `@${type}`, params, ...(lost && { lost }) });

    if (entry.fields.length === 0) {
      report('bib-empty', start, {}, true);
      continue;
    }

    for (const { name, raw, start: at } of entry.fields) {
      if (FIELD_IN_VALUE.test(raw)) report('bib-unclosed-value', at, { field: name });
      const unknown = abbreviationsIn(raw).find((word) => !abbreviations.has(word.toLowerCase()));
      if (unknown) report('bib-bare-value', at, { field: name, value: unknown });
    }
    const open = fieldWithoutComma(text, entry);
    if (open) report('bib-comma', open.start, { field: open.name });
    FIELD_AFTER_ENTRY.lastIndex = end;
    if (FIELD_AFTER_ENTRY.test(text)) report('bib-closed-early', end - 1);
  }

  for (const { start, end } of broken) {
    const { name, problem } = diagnose(text.slice(0, end), start);
    problems.push({ code: problem.code, line: lineAt(problem.at), entry: name, params: problem.params ?? {}, lost: true });
  }

  const isInside = (at: number) => [...scanned, ...broken].some(({ start, end }) => at >= start && at < end);
  for (const { index } of text.matchAll(HEAD_WITHOUT_BRACE)) {
    if (!isInside(index)) problems.push({ code: 'bib-stray-at', line: lineAt(index), params: { text: excerpt(text, lineAt(index)) }, lost: true });
  }

  const entries = readEntries(text, scanned.filter(({ fields }) => fields.length > 0), abbreviations);
  return { entries, problems: problems.sort((a, b) => a.line - b.line) };
}

const ownValues = ({ fields }: BibEntry) => Object.fromEntries(fields.map(({ name, value }) => [name.toLowerCase(), value]));

/** The text of each field by its name in lower case, with what the entry takes over from its parent. */
export function valuesOf(entry: BibEntry): Record<string, string> {
  const own = ownValues(entry);
  if (!entry.parent) return own;

  const parent = ownValues(entry.parent);
  const inherited = Object.entries({ booktitle: parent.title, ...parent }).filter(([name, value]) => INHERITED.includes(name) && value);
  const hasDate = own.year || own.date;
  return { ...Object.fromEntries(inherited.filter(([name]) => !hasDate || !['year', 'month', 'date'].includes(name))), ...own };
}

/** The entries that are papers, books and the like. Others only help them: a volume that they refer to, or a set of BibLaTeX. */
export function papersIn(entries: BibEntry[], isOwner: (names: string) => boolean): BibEntry[] {
  const volumes = new Set(entries.map(({ parent }) => parent));

  return entries.filter((entry) => {
    if (HELPERS.includes(entry.type.toLowerCase())) return false;
    const { author, editor = '', selected, preview } = ownValues(entry);
    // A volume that the owner edited or wants to show is more than a source for other papers
    return !volumes.has(entry) || Boolean(author || selected || preview) || isOwner(editor);
  });
}

/** The month that a text names, such as "jun", "12 March", "July-September" or "6". */
export function monthIn(text: string): number | undefined {
  const [name] = text.toLowerCase().match(new RegExp(MONTHS.join('|'))) ?? [];
  const number = name ? MONTHS.indexOf(name) + 1 : parseInt(text);
  return number >= 1 && number <= 12 ? number : undefined;
}

export interface PaperDate {
  year?: number;
  month?: number;
  day?: number;
}

export function readDate({ year = '', month = '', date = '' }: Record<string, string>): PaperDate {
  // BibLaTeX writes 2025-06-30, and 2025-06/2025-07 for a time span
  const [, dateYear, dateMonth, dateDay] = date.match(/(\d{4})(?:-(\d\d))?(?:-(\d\d))?/) ?? [];
  const foundYear = Number(year.match(/\d{4}/)?.[0] ?? dateYear) || undefined;
  if (month) return { year: foundYear, month: monthIn(month) };
  return foundYear === Number(dateYear) ? { year: foundYear, month: Number(dateMonth) || undefined, day: Number(dateDay) || undefined } : { year: foundYear };
}

/** The newest first. A paper without a year is most often not published yet, and one without a month comes after the others of its year. */
export function newestFirst(a: PaperDate, b: PaperDate): number {
  if (a.year !== b.year) return (b.year ?? Infinity) - (a.year ?? Infinity);
  return (b.month ?? 1) - (a.month ?? 1) || (b.day ?? 0) - (a.day ?? 0);
}
