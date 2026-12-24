import { TomlDate } from 'smol-toml';
import { Refusal } from './result.ts';

export type Data = Record<string, unknown>;

export function isTable(value: unknown): value is Data {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

export function isTableList(value: unknown): value is Data[] {
  return Array.isArray(value) && value.length > 0 && value.every(isTable);
}

export function keysOf(table: Data): string[] {
  return Object.keys(table).filter((key) => table[key] !== undefined);
}

function sameDate(a: Date, b: Date): boolean {
  // A copied TOML date is a plain Date, which no longer knows that it was only a day or a time.
  if (a instanceof TomlDate && b instanceof TomlDate) return a.toISOString() === b.toISOString();
  return a.getTime() === b.getTime();
}

/** Deep comparison. Key order is ignored, and so are Windows line endings inside strings. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'string' && typeof b === 'string') return a.replaceAll('\r\n', '\n') === b.replaceAll('\r\n', '\n');
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (a instanceof Date && b instanceof Date) return sameDate(a, b);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => same(item, b[i]));
  if (!isTable(a) || !isTable(b)) return false;

  const keys = keysOf(a);
  return keys.length === keysOf(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
}

export interface Allowed {
  dates: boolean;
  empty: boolean;
}

/** Refuses values that would be lost or changed by writing them. */
export function checkValue(value: unknown, allowed: Allowed, path = ''): void {
  const refuse = () => {
    throw new Refusal('unsupported-value', path || 'the whole file');
  };

  if (typeof value === 'string') {
    if (/\p{Surrogate}/u.test(value)) refuse();
  } else if (value === null) {
    if (!allowed.empty) refuse();
  } else if (value instanceof Date) {
    if (!allowed.dates || Number.isNaN(value.getTime())) refuse();
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => checkValue(item, allowed, `${path}[${i}]`));
  } else if (isTable(value)) {
    for (const key of keysOf(value)) {
      if (/\p{Surrogate}/u.test(key)) refuse();
      checkValue(value[key], allowed, path ? `${path}.${key}` : key);
    }
  } else if (typeof value !== 'number' && typeof value !== 'boolean') {
    refuse();
  }
}

function likeness(a: unknown, b: unknown): number {
  if (!isTable(a) || !isTable(b)) return 0;
  const keys = new Set([...keysOf(a), ...keysOf(b)]);
  return [...keys].filter((key) => Object.hasOwn(a, key) && Object.hasOwn(b, key) && same(a[key], b[key])).length / keys.size;
}

/** For each wanted item, the index of the old item that it comes from, or -1 for a new one. */
export function matchItems(old: unknown[], next: unknown[]): number[] {
  const from = next.map(() => -1);
  const used = new Set<number>();
  const pair = (i: number, j: number) => {
    from[i] = j;
    used.add(j);
  };

  let head = 0;
  while (head < Math.min(old.length, next.length) && same(old[head], next[head])) pair(head, head++);
  for (let i = next.length - 1, j = old.length - 1; i >= head && j >= head && same(old[j], next[i]); i--, j--) pair(i, j);

  const openNext = () => next.map((_, i) => i).filter((i) => from[i] < 0);
  const openOld = () => old.map((_, j) => j).filter((j) => !used.has(j));

  for (const i of openNext()) {
    const j = openOld().find((candidate) => same(old[candidate], next[i]));
    if (j !== undefined) pair(i, j);
  }

  if (old.length === next.length) {
    for (const i of openNext()) if (!used.has(i) && likeness(old[i], next[i]) >= 0.5) pair(i, i);
  }

  const alike = openNext()
    .flatMap((i) => openOld().map((j) => ({ i, j, score: likeness(old[j], next[i]) })))
    .filter(({ score }) => score >= 0.5)
    .sort((a, b) => b.score - a.score || Math.abs(a.i - a.j) - Math.abs(b.i - b.j));
  for (const { i, j } of alike) if (from[i] < 0 && !used.has(j)) pair(i, j);

  // As many gone as new: these were most likely edited where they stand.
  const [rest, gone] = [openNext(), openOld()];
  if (rest.length === gone.length) rest.forEach((i, k) => pair(i, gone[k]));

  return from;
}
