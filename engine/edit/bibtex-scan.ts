import { skipSpace } from './arrange.ts';
import { lineStart, type Range } from './text.ts';

/** `name = value`, from the start of the name to the end of the value. */
export interface BibField extends Range {
  name: string;
  valueStart: number;
  /** The value as written, with its braces or quotes. */
  raw: string;
  /** The text between the braces or quotes, a number or a name; null for values joined with #. */
  text: string | null;
}

export interface BibEntry extends Range {
  type: string;
  typeStart: number;
  key: string;
  keyStart: number;
  /** After the comma that follows the key. */
  bodyStart: number;
  /** Before the closing bracket. */
  bodyEnd: number;
  fields: BibField[];
  /** A comma is missing between two fields. Most programs do not see the fields after that place. */
  missingComma: boolean;
}

export interface BibPart extends Range {
  kind: 'string' | 'preamble' | 'comment' | 'unreadable';
  line: number;
  /** The name that an @string defines. */
  name?: string;
  /** What is wrong with an unreadable part. */
  problem?: string;
}

export interface BibFile {
  entries: BibEntry[];
  parts: BibPart[];
}

const NAME = /[^\s"#%(),={}@]+/y;
const NEXT_ENTRY = /^[ \t]*@[ \t]*[A-Za-z]+\s*[{(]/gm;

export class Unreadable extends Error {}

/** Where a value ends that starts with { or ". Braces and quotes after a backslash do not count. */
function delimitedEnd(text: string, start: number): number {
  const quoted = text[start] === '"';
  let depth = 0;
  for (let at = start + 1; at < text.length; at++) {
    const char = text[at];
    if (depth === 0 && char === (quoted ? '"' : '}')) return at + 1;
    if (char === '\\') at++;
    else if (char === '{') depth++;
    else if (char === '}' && depth > 0) depth--;
  }
  throw new Unreadable(quoted ? 'a quote is not closed' : 'a brace is not closed');
}

function read(pattern: RegExp, text: string, at: number): string {
  pattern.lastIndex = at;
  return pattern.exec(text)?.[0] ?? '';
}

/** Where a value ends, with all its parts joined by #. The names of @string definitions in it are added to `names`. */
export function valueEnd(text: string, start: number, names: string[] = []): number {
  for (let at = start; ; ) {
    const name = read(NAME, text, at);
    if (/\D/.test(name)) names.push(name.toLowerCase());
    const end = text[at] === '{' || text[at] === '"' ? delimitedEnd(text, at) : at + name.length;
    if (end === at) throw new Unreadable('a value is missing');
    const next = skipSpace(text, end, '%');
    if (text[next] !== '#') return end;
    at = skipSpace(text, next + 1, '%');
  }
}

function plainText(raw: string): string | null {
  if (raw[0] !== '{' && raw[0] !== '"') return raw.includes('#') ? null : raw;
  return delimitedEnd(raw, 0) === raw.length ? raw.slice(1, -1) : null;
}

function readField(text: string, start: number): BibField {
  const name = read(NAME, text, start);
  if (!name) throw new Unreadable('a field name is missing');
  const equals = skipSpace(text, start + name.length, '%');
  if (text[equals] !== '=') throw new Unreadable(`there is no = after ${name}`);
  const valueStart = skipSpace(text, equals + 1, '%');
  const end = valueEnd(text, valueStart);
  const raw = text.slice(valueStart, end);
  return { start, end, name, valueStart, raw, text: plainText(raw) };
}

/** Reads the fields up to the closing bracket and returns where that is. */
function readFields(text: string, start: number, close: string, fields: BibField[]): { bodyEnd: number; missingComma: boolean } {
  let missingComma = false;
  for (let at = start, needsComma = false; ; ) {
    at = skipSpace(text, at, '%');
    if (at >= text.length) throw new Unreadable('the entry is not closed');
    if (text[at] === close) return { bodyEnd: at, missingComma };
    if (text[at] === ',') {
      at++;
      needsComma = false;
      continue;
    }
    if (text[at] === '@') throw new Unreadable('the entry is not closed');
    const field = readField(text, at);
    if (needsComma) missingComma = true;
    needsComma = true;
    fields.push(field);
    at = field.end;
  }
}

function readEntry(text: string, start: number, type: string, typeStart: number, open: number): BibEntry {
  const close = text[open] === '{' ? '}' : ')';
  const keyStart = skipSpace(text, open + 1, '%');
  let key = read(close === '}' ? /[^\s,{}=%]*/y : /[^\s,{}=%()]*/y, text, keyStart);
  let bodyStart = skipSpace(text, keyStart + key.length, '%');
  if (text[bodyStart] === ',') {
    bodyStart++;
  } else if (text[bodyStart] === '=') {
    // The key was left out, and this is the first field.
    key = '';
    bodyStart = keyStart;
  } else if (text[bodyStart] !== close) {
    throw new Unreadable('there is no comma after the key');
  }

  const fields: BibField[] = [];
  const { bodyEnd, missingComma } = readFields(text, bodyStart, close, fields);
  return { start, end: bodyEnd + 1, type, typeStart, key, keyStart, bodyStart, bodyEnd, fields, missingComma };
}

/** Text after a % on the same line is a comment, as in the bibliography programs that PRISM's users export from. */
function isCommentedOut(text: string, at: number, previousEnd: number): boolean {
  return text.slice(Math.max(lineStart(text, at), previousEnd), at).includes('%');
}

/** Finds every entry of a BibTeX text with exact positions. Entries that cannot be read are listed among the parts. */
export function scanBibtex(text: string): BibFile {
  const file: BibFile = { entries: [], parts: [] };
  let line = 1;
  let counted = 0;
  let previousEnd = 0;

  for (let start = text.indexOf('@'); start >= 0; ) {
    const typeStart = skipSpace(text, start + 1, '%');
    const type = read(/[A-Za-z][\w-]*/y, text, typeStart);
    const open = skipSpace(text, typeStart + type.length, '%');
    const isOpen = text[open] === '{' || text[open] === '(';
    const kind = type.toLowerCase();
    let end = start + 1;

    if (type && (isOpen || kind === 'comment') && !isCommentedOut(text, start, previousEnd)) {
      line += text.slice(counted, start).split('\n').length - 1;
      counted = start;
      try {
        if (kind === 'comment' || kind === 'preamble') {
          if (text[open] === '{') end = delimitedEnd(text, open);
          else end = start + read(/[^\r\n]*/y, text, start).length;
          file.parts.push({ kind, start, end, line });
        } else if (kind === 'string') {
          const fields: BibField[] = [];
          end = readFields(text, open + 1, text[open] === '{' ? '}' : ')', fields).bodyEnd + 1;
          file.parts.push({ kind, start, end, line, name: fields[0]?.name });
        } else {
          const entry = readEntry(text, start, type, typeStart, open);
          end = entry.end;
          file.entries.push(entry);
        }
      } catch (error) {
        if (!(error instanceof Unreadable)) throw error;
        // Go on with the next entry that starts on a line of its own.
        NEXT_ENTRY.lastIndex = start + 1;
        end = NEXT_ENTRY.exec(text)?.index ?? text.length;
        file.parts.push({ kind: 'unreadable', start, end, line, problem: error.message });
      }
      previousEnd = end;
    }
    start = text.indexOf('@', end);
  }

  return file;
}
