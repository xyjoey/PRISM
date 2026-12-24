import { parse, TomlError } from 'smol-toml';
import { Refusal } from '../edit/result.ts';
import { scanToml, type TomlPair, type TomlSection, type TomlValue } from '../edit/toml-scan.ts';
import type { Path } from './fields.ts';
import { excerpt, lineCounter } from './lines.ts';

export type TomlData = Record<string, unknown>;

export interface TomlFile {
  data: TomlData;
  /** Line of a field, or of the block around it if the field is missing. */
  lineOf: (path: Path) => number | undefined;
}

export interface TomlProblem {
  code: 'toml-syntax' | 'toml-open-text' | 'toml-quotes' | 'toml-backslash' | 'toml-duplicate' | 'byte-order-mark';
  line: number;
  params: Record<string, string>;
}

export function readToml(source: string): TomlFile | { problem: TomlProblem } {
  // In an open list, smol-toml looks forever for the end of a comment that has no line end
  const text = /#[^\n]*$/.test(source) ? `${source} \n` : source;
  try {
    return { data: parse(text), lineOf: lineFinder(text) };
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    return { problem: explain(text, error) };
  }
}

function explain(text: string, error: TomlError): TomlProblem {
  if (text.startsWith('\uFEFF')) return { code: 'byte-order-mark', line: 1, params: {} };

  // For text without a second quote, smol-toml names the start of the list around it or the end of the file
  const openLine = lineOfOpenText(text);
  const errorLine = lineOfError(text) ?? error.line;
  const isOpenText = openLine !== undefined && (openLine <= errorLine || error.message.includes('unfinished'));
  const line = isOpenText ? openLine : errorLine;
  const params = { text: excerpt(text, line) };

  if (/[“”„‘’「」『』＂＝，［］]/.test(params.text)) return { code: 'toml-quotes', line, params };
  if (isOpenText) return { code: 'toml-open-text', line, params };
  if (error.message.includes('redefine')) return { code: 'toml-duplicate', line, params };
  if (error.message.includes('escape')) return { code: 'toml-backslash', line, params };
  return { code: 'toml-syntax', line, params };
}

/** With Windows line ends, smol-toml can name a line further down. */
function lineOfError(text: string): number | undefined {
  try {
    parse(text.replaceAll('\r\n', '\n'));
  } catch (error) {
    if (error instanceof TomlError) return error.line;
  }
  return undefined;
}

/** Line of the first quote that has no partner. */
function lineOfOpenText(text: string): number | undefined {
  const texts = /#.*|"""(?:\\[^]|[^\\])*?"{3,5}|'''[^]*?'{3,5}|"(?:\\.|[^"\\\r\n])*"|'[^'\r\n]*'|["']/g;
  for (const { 0: found, index } of text.matchAll(texts)) {
    if (found.length === 1 && found !== '#') return lineCounter(text)(index);
  }
  return undefined;
}

/** smol-toml reads some texts that are not quite TOML. Their fields have no lines here. */
function sectionsOf(text: string): TomlSection[] {
  try {
    return scanToml(text);
  } catch (error) {
    if (error instanceof Refusal) return [];
    throw error;
  }
}

function lineFinder(text: string): TomlFile['lineOf'] {
  const lineAt = lineCounter(text);
  const lines = new Map<string, number>();
  const blocks = new Map<string, number>();
  const id = (path: Path) => JSON.stringify(path);
  const mark = (path: Path, at: number) => {
    if (!lines.has(id(path))) lines.set(id(path), lineAt(at));
  };

  const markValue = (path: Path, value: TomlValue) => {
    value.pairs.forEach((pair) => markPair(path, pair));
    value.items.forEach((item, index) => {
      mark([...path, index], item.start);
      markValue([...path, index], item);
    });
  };
  const markPair = (block: Path, pair: TomlPair) => {
    const path = [...block, ...pair.path];
    mark(path, pair.start);
    markValue(path, pair.value);
  };

  for (const { path: keys, isEntry, start, pairs } of sectionsOf(text)) {
    // [[items]] is items[0] the first time, items[1] the second time, and [items.more] belongs to the latest one
    const path: Path = [];
    keys.forEach((key, index) => {
      path.push(key);
      if (isEntry && index === keys.length - 1) blocks.set(id(path), (blocks.get(id(path)) ?? -1) + 1);
      const count = blocks.get(id(path));
      if (count !== undefined) path.push(count);
    });

    if (keys.length > 0) {
      mark(keys, start);
      mark(path, start);
    }
    pairs.forEach((pair) => markPair(path, pair));
  }

  return (path) => {
    for (let length = path.length; length > 0; length -= 1) {
      const line = lines.get(id(path.slice(0, length)));
      if (line) return line;
    }
    return undefined;
  };
}
