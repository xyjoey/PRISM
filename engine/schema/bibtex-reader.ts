// Reads a .bib file the way bibtex-parse-js does, which draws the publications, but keeps going after a mistake.
// That parser gives up on the whole file at the first one, and drops some text without a word.
import { excerpt, lineCounter } from './lines.ts';

export interface BibField {
  name: string;
  value: string;
  line: number;
}

export interface BibEntry {
  type: string;
  /** Empty if the entry has none. */
  key: string;
  line: number;
  fields: BibField[];
}

export type BibProblemCode =
  | 'bib-stray-at'
  | 'bib-commented-out'
  | 'bib-string'
  | 'bib-comment'
  | 'bib-parentheses'
  | 'bib-key'
  | 'bib-key-comma'
  | 'bib-empty'
  | 'bib-field'
  | 'bib-bare-value'
  | 'bib-comma'
  | 'bib-unclosed-value'
  | 'bib-unclosed-entry'
  | 'bib-quote'
  | 'bib-closed-early'
  | 'bib-final-comment';

export interface BibProblem {
  code: BibProblemCode;
  line: number;
  entry?: string;
  params: Record<string, string>;
}

export interface BibFile {
  entries: BibEntry[];
  problems: BibProblem[];
}

const MONTH = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$/i;
const NAME_END = /[,{} =]/g;
const ENTRY_HEAD = /@[ \t]*([^\s,{}=()@%"]+)\s*([{(])/y;
const ENTRY_AT_LINE_START = /^[ \t]*@[ \t]*[A-Za-z]+\s*[{(]\s*[^\s,{}=]*\s*,/m;
const FIELD_AT_LINE_START = /,\s*\n\s*[A-Za-z][\w-]*\s*=\s*[{"]/;
const FIELD_AFTER_ENTRY = /,?\s*[A-Za-z][\w-]*\s*=\s*["{\d]/y;

class Stop extends Error {
  code: BibProblemCode;
  at: number;
  params: Record<string, string>;

  constructor(code: BibProblemCode, at: number, params: Record<string, string> = {}) {
    super(code);
    this.code = code;
    this.at = at;
    this.params = params;
  }
}

export function readBibtex(text: string): BibFile {
  const entries: BibEntry[] = [];
  const problems: BibProblem[] = [];
  let pos = 0;

  const lineAt = lineCounter(text);
  const report = (code: BibProblemCode, at: number, entry?: string, params: Record<string, string> = {}) =>
    problems.push({ code, line: lineAt(at), ...(entry && { entry }), params });

  const matchHere = (pattern: RegExp, at = pos) => {
    pattern.lastIndex = at;
    return pattern.exec(text);
  };

  const skipSpace = () => {
    while (/[ \t\r\n]/.test(text[pos] ?? '')) pos += 1;
  };

  const skipSpaceAndComments = () => {
    skipSpace();
    while (text[pos] === '%') {
      const end = text.indexOf('\n', pos);
      // Here the parser would look for the end of the line forever
      if (end < 0) throw new Stop('bib-final-comment', pos);
      pos = end;
      skipSpace();
    }
  };

  const readName = (): string => {
    const start = pos;
    pos = matchHere(NAME_END)?.index ?? text.length;
    return text.slice(start, pos);
  };

  /** Text up to the matching brace or quote. */
  const readDelimited = (field: string): string => {
    const quoted = text[pos] === '"';
    const open = pos;
    pos += 1;
    skipSpace();
    const start = pos;
    let depth = 0;

    for (; pos < text.length; pos += 1) {
      const char = text[pos];
      if (char === '\\') pos += 1;
      else if (quoted && char === '"') break;
      else if (char === '{') depth += 1;
      else if (char === '}') {
        if (!quoted && depth === 0) break;
        depth -= 1;
      }
    }

    const value = text.slice(start, pos);
    const swallowsMore = ENTRY_AT_LINE_START.test(value) || FIELD_AT_LINE_START.test(value);
    if (pos >= text.length || swallowsMore) throw new Stop('bib-unclosed-value', open, { field });
    if (quoted && depth > 0) throw new Stop('bib-quote', open, { field });

    pos += 1;
    return value;
  };

  const readValue = (field: string): string => {
    let value = '';
    for (;;) {
      if (text[pos] === '{' || text[pos] === '"') {
        value += readDelimited(field);
      } else {
        const start = pos;
        const word = readName();
        if (MONTH.test(word)) value += word.toLowerCase();
        else if (/^[0-9]+$/.test(word)) value += word;
        else throw new Stop('bib-bare-value', start, { field, value: word.trim() });
      }
      skipSpaceAndComments();
      if (text[pos] !== '#') return value;
      pos += 1;
      skipSpaceAndComments();
    }
  };

  const atNextEntry = () => pos >= text.length || matchHere(ENTRY_HEAD) !== null;

  const readFields = (entry: BibEntry) => {
    let start = pos;
    for (;;) {
      if (atNextEntry()) throw new Stop('bib-unclosed-entry', start);
      start = pos;

      const name = readName().trim();
      skipSpaceAndComments();
      if (text[pos] !== '=' || !name || /\s/.test(name)) {
        if (pos >= text.length) throw new Stop('bib-unclosed-entry', start);
        if (entry.fields.length === 0 && text[pos] === '}') throw new Stop('bib-empty', start);
        throw new Stop('bib-field', start, { text: excerpt(text, lineAt(start)) });
      }
      pos += 1;
      skipSpaceAndComments();
      entry.fields.push({ name, value: readValue(name), line: lineAt(start) });

      if (text[pos] === ',') {
        pos += 1;
        skipSpaceAndComments();
        if (text[pos] !== '}') continue;
      }
      if (text[pos] === '}') break;
      throw atNextEntry() ? new Stop('bib-unclosed-entry', start) : new Stop('bib-comma', start, { field: name });
    }
    pos += 1;
  };

  const readEntry = (type: string, at: number) => {
    const entry: BibEntry = { type, key: '', line: lineAt(at), fields: [] };
    // Only for messages, as a broken entry may have no clear key
    const name = text.slice(pos).match(/^\s*([^\s,{}=]+)(?:\s*[,}]|\s+[\w-]+\s*=)/)?.[1] ?? `@${type}`;

    try {
      skipSpaceAndComments();
      const start = pos;
      const key = readName();
      if (text[pos] === ',') {
        entry.key = key.trim();
        pos += 1;
        skipSpaceAndComments();
      } else {
        const rest = text.slice(start);
        const keyWithSpace = rest.match(/^([^,{}=]*),/)?.[1];
        if (keyWithSpace) throw new Stop('bib-key', start, { key: keyWithSpace.trim() });
        if (/^[^\s,{}=]+\s+[\w-]+\s*=/.test(rest)) throw new Stop('bib-key-comma', start);
        pos = start;
      }
      readFields(entry);
      entries.push(entry);
    } catch (error) {
      if (!(error instanceof Stop)) throw error;
      report(error.code, error.at, entry.key || name, error.params);
      nextEntry(error.code === 'bib-unclosed-value' ? error.at : Math.max(pos, at + 1));
      return;
    }

    const leftover = matchHere(FIELD_AFTER_ENTRY);
    if (leftover) report('bib-closed-early', pos, entry.key || name);
    skipSpaceAndComments();
  };

  /** End of a block that starts inside its first brace. */
  const blockEnd = (from: number) => {
    let depth = 1;
    let end = from;
    for (; end < text.length && depth > 0; end += 1) {
      if (text[end] === '{') depth += 1;
      else if (text[end] === '}') depth -= 1;
    }
    return depth > 0 ? from : end;
  };

  /** Goes on with the first entry that starts on a line of its own. */
  const nextEntry = (from: number) => {
    const next = text.slice(from).search(ENTRY_AT_LINE_START);
    pos = next < 0 ? text.length : from + next;
  };

  try {
    while ((pos = text.indexOf('@', pos)) >= 0) {
      const at = pos;
      const lineStart = text.lastIndexOf('\n', at) + 1;
      const head = matchHere(ENTRY_HEAD);

      if (/^\s*%/.test(text.slice(lineStart, at))) {
        report('bib-commented-out', at);
        nextEntry(at + 1);
      } else if (!head) {
        report('bib-stray-at', at, undefined, { text: excerpt(text, lineAt(at)) });
        nextEntry(at + 1);
      } else if (head[2] === '(') {
        report('bib-parentheses', at);
        nextEntry(at + 1);
      } else {
        const type = head[1];
        pos = at + head[0].length;
        if (/^string$/i.test(type)) report('bib-string', at);
        else if (/^(comment|preamble)$/i.test(type)) report('bib-comment', at, undefined, { type });
        else {
          readEntry(type, at);
          continue;
        }
        nextEntry(blockEnd(pos));
      }
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    report(error.code, error.at);
  }

  return { entries, problems };
}
