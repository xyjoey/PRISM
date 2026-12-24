import { parse } from 'smol-toml';
import { skipSpace } from './arrange.ts';
import { isTable } from './data.ts';
import { Refusal } from './result.ts';
import { lineEnd, lineStart, type Range } from './text.ts';

export interface TomlValue extends Range {
  kind: 'scalar' | 'array' | 'table';
  items: TomlValue[];
  pairs: TomlPair[];
}

/** `path = value`, from the start of the key to the end of the value. */
export interface TomlPair extends Range {
  path: string[];
  keyEnd: number;
  value: TomlValue;
}

/** A `[header]` or `[[header]]` line with the pairs below it. The first section has no header. */
export interface TomlSection extends Range {
  path: string[];
  isEntry: boolean;
  headerEnd: number;
  pairs: TomlPair[];
}

export interface TomlTable {
  kind: 'table';
  path: string[];
  children: Map<string, TomlNode>;
  /** The table belongs to an entry of a [[list]]. */
  inEntry: boolean;
  section?: TomlSection;
  /** The pairs that make up this table when it is written with dotted keys, and their common prefix. */
  dotted: { prefix: string[]; pairs: { section: TomlSection; pair: TomlPair }[] };
}

export type TomlNode =
  | TomlTable
  | { kind: 'list'; entries: TomlTable[] }
  | { kind: 'value'; section: TomlSection; pair: TomlPair };

function unusual(at: number): never {
  throw new Refusal('unusual-layout', `at character ${at}`);
}

function stringEnd(text: string, start: number): number {
  const quote = text[start];
  const long = text.startsWith(quote.repeat(3), start);
  const mark = long ? quote.repeat(3) : quote;
  let at = start + mark.length;
  while (at < text.length && !text.startsWith(mark, at)) at += quote === '"' && text[at] === '\\' ? 2 : 1;
  if (at >= text.length) unusual(start);
  at += mark.length;
  // A long string may end with one or two quotes of its own.
  for (let extra = 0; long && extra < 2 && text[at] === quote; extra++) at++;
  return at;
}

function readKey(text: string, start: number): { path: string[]; end: number } {
  const blank = (at: number) => {
    while (text[at] === ' ' || text[at] === '\t') at++;
    return at;
  };

  let end = start;
  for (let at = start; ; ) {
    if (text[at] === '"' || text[at] === "'") end = stringEnd(text, at);
    else {
      end = at;
      while (/[\w-]/.test(text[end] ?? '')) end++;
      if (end === at) unusual(at);
    }
    at = blank(end);
    if (text[at] !== '.') break;
    at = blank(at + 1);
  }

  const key = text.slice(start, end);
  if (/^[\w-]+$/.test(key)) return { path: [key], end };

  const path: string[] = [];
  for (let node: unknown = parse(`${key} = 1`); isTable(node); node = node[path[path.length - 1]]) path.push(Object.keys(node)[0]);
  return { path, end };
}

function readPair(text: string, start: number): TomlPair {
  const { path, end: keyEnd } = readKey(text, start);
  let at = keyEnd;
  while (text[at] === ' ' || text[at] === '\t') at++;
  if (text[at] !== '=') unusual(at);
  at++;
  while (text[at] === ' ' || text[at] === '\t') at++;
  const value = readValue(text, at);
  return { start, end: value.end, path, keyEnd, value };
}

function readValue(text: string, start: number): TomlValue {
  const value: TomlValue = { kind: 'scalar', start, end: start, items: [], pairs: [] };
  const open = text[start];

  if (open === '[' || open === '{') {
    value.kind = open === '[' ? 'array' : 'table';
    const close = open === '[' ? ']' : '}';
    let at = skipSpace(text, start + 1, '#');
    while (text[at] !== close) {
      if (at >= text.length) unusual(start);
      const item = open === '[' ? readValue(text, at) : readPair(text, at);
      if ('path' in item) value.pairs.push(item);
      else value.items.push(item);
      at = skipSpace(text, item.end, '#');
      if (text[at] === ',') at = skipSpace(text, at + 1, '#');
      else if (text[at] !== close) unusual(at);
    }
    value.end = at + 1;
  } else if (open === '"' || open === "'") {
    value.end = stringEnd(text, start);
  } else {
    value.end = start + (/^[^,\]}#\r\n]*/.exec(text.slice(start, start + 200))?.[0].trimEnd().length ?? 0);
    if (value.end === start) unusual(start);
  }

  return value;
}

/** Finds every header and pair of a TOML text that is known to be valid. */
export function scanToml(text: string): TomlSection[] {
  const sections: TomlSection[] = [{ path: [], isEntry: false, start: 0, headerEnd: 0, end: 0, pairs: [] }];

  for (let at = skipSpace(text, 0, '#'); at < text.length; at = skipSpace(text, at, '#')) {
    if (text[at] === '[') {
      const isEntry = text[at + 1] === '[';
      const { path, end } = readKey(text, skipSpace(text, at + (isEntry ? 2 : 1), '#'));
      const headerEnd = lineEnd(text, end);
      sections.push({ path, isEntry, start: lineStart(text, at), headerEnd, end: headerEnd, pairs: [] });
      at = headerEnd;
    } else {
      const pair = readPair(text, at);
      const section = sections[sections.length - 1];
      section.pairs.push(pair);
      section.end = lineEnd(text, pair.end);
      at = section.end;
    }
  }

  return sections;
}

function newTable(path: string[], inEntry: boolean): TomlTable {
  return { kind: 'table', path, children: new Map(), inEntry, dotted: { prefix: [], pairs: [] } };
}

/** The table at this key: an existing one, the last entry of a list, or a new one. */
function stepInto(table: TomlTable, key: string, at: number): TomlTable {
  const node = table.children.get(key);
  if (node?.kind === 'table') return node;
  if (node?.kind === 'list') return node.entries[node.entries.length - 1];
  if (node) unusual(at);

  const child = newTable([...table.path, key], table.inEntry);
  table.children.set(key, child);
  return child;
}

/** Arranges the sections as the data they stand for, so that each value can be traced to its place in the text. */
export function readTomlTree(text: string): TomlTable {
  const sections = scanToml(text);
  const root = newTable([], false);

  for (const section of sections) {
    let table = root;
    if (section.path.length > 0) {
      const parent = section.path.slice(0, -1).reduce((node, key) => stepInto(node, key, section.start), root);
      const key = section.path[section.path.length - 1];
      if (section.isEntry) {
        table = newTable(section.path, true);
        const list = parent.children.get(key);
        if (list?.kind === 'list') list.entries.push(table);
        else parent.children.set(key, { kind: 'list', entries: [table] });
      } else {
        table = stepInto(parent, key, section.start);
      }
    }
    table.section = section;

    for (const pair of section.pairs) {
      let owner = table;
      pair.path.slice(0, -1).forEach((key, i) => {
        owner = stepInto(owner, key, pair.start);
        owner.dotted.prefix = pair.path.slice(0, i + 1);
        owner.dotted.pairs.push({ section, pair });
      });
      owner.children.set(pair.path[pair.path.length - 1], { kind: 'value', section, pair });
    }
  }

  return root;
}

/** All sections of a table or list, those of its children included, in the order of the file. */
export function sectionsOf(node: TomlNode): TomlSection[] {
  if (node.kind === 'value') return [];
  const inside = node.kind === 'list' ? node.entries.flatMap(sectionsOf) : [...node.children.values()].flatMap(sectionsOf);
  const own = node.kind === 'table' && node.section ? [node.section] : [];
  return [...own, ...inside].sort((a, b) => a.start - b.start);
}
