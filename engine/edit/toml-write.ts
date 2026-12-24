import { TomlDate } from 'smol-toml';
import { isTable, isTableList, keysOf, type Data } from './data.ts';

const LINE_WIDTH = 90;
const DAY = 24 * 60 * 60 * 1000;

function escape(text: string): string {
  return text.replace(/[\\\u0000-\u0008\u000a-\u001f\u007f]/g, (char) => {
    const short: Record<string, string> = { '\\': '\\\\', '\b': '\\b', '\n': '\\n', '\f': '\\f', '\r': '\\r' };
    return short[char] ?? `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`;
  });
}

function shortString(value: string): string {
  return `"${escape(value).replaceAll('"', '\\"')}"`;
}

function longString(value: string, firstBreak = '\n'): string {
  const lines = value.replaceAll('\r\n', '\n').split('\n').map(escape).join('\n');
  return `"""${firstBreak}${lines.replace(/"{3,}|"+$/g, (quotes) => '\\"'.repeat(quotes.length))}"""`;
}

function formatKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : shortString(key);
}

export function formatPath(path: string[]): string {
  return path.map(formatKey).join('.');
}

function formatNumber(value: number): string {
  if (Number.isNaN(value)) return 'nan';
  if (!Number.isFinite(value)) return value > 0 ? 'inf' : '-inf';
  return Number.isInteger(value) && !Number.isSafeInteger(value) ? value.toExponential() : String(value);
}

/** Writes a value on one line, or over several lines where `breaks` allows it. */
export function formatValue(value: unknown, breaks: boolean): string {
  if (typeof value === 'string') return breaks && value.includes('\n') ? longString(value) : shortString(value);
  if (typeof value === 'number') return formatNumber(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    const items = value.map((item) => formatValue(item, false));
    const line = `[${items.join(', ')}]`;
    if (!breaks || (line.length <= LINE_WIDTH && !isTableList(value)) || items.length === 0) return line;
    return `[\n${items.map((item) => `  ${item},\n`).join('')}]`;
  }
  if (isTable(value)) {
    const pairs = keysOf(value).map((key) => formatPair(key, value[key], false));
    return pairs.length > 0 ? `{ ${pairs.join(', ')} }` : '{}';
  }
  return String(value);
}

export function formatPair(key: string, value: unknown, breaks: boolean): string {
  return `${formatKey(key)} = ${formatValue(value, breaks)}`;
}

/** Writes a new value for an old one and keeps the old kind of quotes, date or number where the value allows it. */
export function formatLike(old: string, previous: unknown, value: unknown, breaks: boolean): string {
  if (typeof value === 'string') {
    const plain = !/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value.replaceAll('\r\n', '\n'));
    if (old.startsWith("'''") && plain && !value.includes("'''") && !value.endsWith("'")) {
      return `'''${/^'''\r?\n/.test(old) || value.startsWith('\n') ? '\n' : ''}${value.replaceAll('\r\n', '\n')}'''`;
    }
    if (old.startsWith('"""')) return longString(value, /^"""\r?\n/.test(old) || value.startsWith('\n') ? '\n' : '');
    if (/^'(?!'')/.test(old) && plain && !/['\n]/.test(value)) return `'${value}'`;
    if (old.startsWith('"') && String(previous).includes('\n')) return shortString(value);
  }
  if (typeof value === 'number' && Number.isSafeInteger(value) && /^[+-]?[\d_]+[.eE]/.test(old)) return `${value}.0`;
  if (value instanceof Date && !(value instanceof TomlDate) && previous instanceof TomlDate && previous.isDate()) {
    if (value.getTime() % DAY === 0) return value.toISOString().slice(0, 10);
  }
  return formatValue(value, breaks);
}

/** Writes a table with its header. Tables inside a [[list]] entry are written in one line. */
export function formatSection(path: string[], table: Data, isEntry: boolean): string {
  const isSection = (value: unknown) => !isEntry && (isTable(value) || isTableList(value));
  const keys = keysOf(table);
  const pairs = keys.filter((key) => !isSection(table[key])).map((key) => `${formatPair(key, table[key], true)}\n`);
  const sections = keys.filter((key) => isSection(table[key])).map((key) => formatChild([...path, key], table[key]));

  const header = isEntry ? `[[${formatPath(path)}]]\n` : `[${formatPath(path)}]\n`;
  const needsHeader = path.length > 0 && (pairs.length > 0 || sections.length === 0);
  const own = (needsHeader ? header : '') + pairs.join('');
  return [own, ...sections].filter(Boolean).join('\n');
}

export function formatChild(path: string[], value: unknown): string {
  if (isTableList(value)) return value.map((entry) => formatSection(path, entry, true)).join('\n');
  return formatSection(path, value as Data, false);
}
