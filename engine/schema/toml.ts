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
  code: 'toml-syntax' | 'toml-open-text' | 'toml-quotes' | 'toml-backslash' | 'toml-duplicate' | 'toml-duplicate-block' | 'toml-single-brackets' | 'toml-colon' | 'toml-switch' | 'merge-marks';
  line: number;
  params: Record<string, string>;
}

export function readToml(text: string): TomlFile | { problem: TomlProblem } {
  try {
    return { data: parse(text), lineOf: lineFinder(text) };
  } catch (error) {
    if (!(error instanceof TomlError)) throw error;
    return { problem: explain(text, error) };
  }
}

/** Lists whose entries are blocks. People write them in single brackets, which only works once. */
const LISTS = /^(.+\.)?(navigation|sections|items|links|news|people|buttons|badges)$/;

/** The line of a block in single brackets that should have double ones, because it is an entry of a list. */
function lineOfSingleBrackets(text: string, line: number): { line: number; name: string } | undefined {
  const heads = text.split('\n').map((row) => row.match(/^\s*(\[\[?)\s*([\w.-]+)\s*\]/));
  const name = heads[line - 1]?.[2];
  if (!name || !(LISTS.test(name) || heads.some((head) => head?.[1] === '[[' && head[2] === name))) return undefined;
  return { line: heads.findIndex((head) => head?.[1] === '[' && head[2] === name) + 1, name };
}

function explain(text: string, error: TomlError): TomlProblem {
  // For text without a second quote, smol-toml names the start of the list around it or the end of the file
  const openLine = lineOfOpenText(text);
  const isOpenText = openLine !== undefined && (openLine <= error.line || error.message.includes('unfinished'));
  const line = isOpenText ? openLine : error.line;
  const params = { text: excerpt(text, line) };

  if (/^(<{7}|={7}|>{7})( |$)/.test(params.text)) return { code: 'merge-marks', line, params: {} };
  if (/[“”„‘’「」『』＂＝，［］]/.test(params.text)) return { code: 'toml-quotes', line, params };
  if (isOpenText) return { code: 'toml-open-text', line, params };
  if (error.message.includes('redefine')) {
    const single = lineOfSingleBrackets(text, line);
    if (single) return { code: 'toml-single-brackets', line: single.line, params: { name: single.name, text: excerpt(text, single.line) } };
    return { code: params.text.startsWith('[') ? 'toml-duplicate-block' : 'toml-duplicate', line, params };
  }
  if (error.message.includes('escape')) return { code: 'toml-backslash', line, params };
  if (/^["\w.-]+\s*[:：]/.test(params.text)) return { code: 'toml-colon', line, params };
  if (/=\s*(true|false|yes|no|on|off)\s*(#.*)?$/i.test(params.text)) return { code: 'toml-switch', line, params };
  return { code: 'toml-syntax', line, params };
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
