import { parse } from 'smol-toml';
import { editFrontMatter, editToml, readFrontMatter, rewriteToml, type EditRefusal, type EditResult, type Origins } from '../../edit/index.ts';
import type { Path } from '../../schema/index.ts';
import { withFile, type ProjectFiles } from './project.ts';

export type Data = Record<string, unknown>;

type RefusalReason = EditRefusal | 'incomplete-entry';

/** The file is written in a way that does not allow the change. With `next`, it can be written anew. */
export class EditRefused extends Error {
  readonly file: string;
  readonly reason: RefusalReason;
  readonly next?: Data;

  constructor(file: string, reason: RefusalReason, next?: Data) {
    super(`${file}: ${reason}`);
    this.file = file;
    this.reason = reason;
    this.next = next;
  }
}

/** Text of an edit that went well. */
export function done(file: string, result: EditResult, next?: Data): string {
  if (!result.ok) throw new EditRefused(file, result.reason, result.reason === 'unreadable' ? undefined : next);
  return result.text;
}

const cache = new Map<string, Data | null>();

/** Content of a TOML text, or null if it cannot be read. */
export function parseToml(text: string): Data | null {
  if (!cache.has(text)) {
    if (cache.size > 300) cache.clear();
    try {
      cache.set(text, parse(text));
    } catch {
      cache.set(text, null);
    }
  }
  return cache.get(text)!;
}

export const hasFile = (files: ProjectFiles, file: string) => Object.hasOwn(files.texts, file);

/** The data of a TOML file, or the settings at the top of a Markdown file. */
export function readTable(files: ProjectFiles, file: string): Data | null {
  if (!hasFile(files, file)) return {};
  if (!file.endsWith('.md')) return parseToml(files.texts[file]);
  const settings = readFrontMatter(files.texts[file]);
  return settings.ok ? settings.data : null;
}

export function writeTable(files: ProjectFiles, file: string, next: Data, origins?: Origins): ProjectFiles {
  const text = files.texts[file] ?? '';
  if (file.endsWith('.md')) return withFile(files, file, done(file, editFrontMatter(text, next)));
  return withFile(files, file, done(file, text.trim() ? editToml(text, next, origins) : rewriteToml(next), next));
}

/** Writes the whole file anew, without its comments, and keeps the old one next to it. */
export function rewriteFile(files: ProjectFiles, file: string, next: Data): ProjectFiles {
  const backup = withFile(files, `${file}.bak`, files.texts[file]);
  return withFile(backup, file, done(file, rewriteToml(next)));
}

export const valueAt = (data: unknown, path: Path) => path.reduce<unknown>((value, part) => (value as Data | undefined)?.[part], data);

/** The data with one value changed. Without a value, the field is taken out. */
export function withValue<Table>(data: Table, path: Path, value: unknown): Table {
  const [first, ...rest] = path;
  const copy = (Array.isArray(data) ? [...data] : { ...data }) as Data;
  const next = rest.length > 0 ? withValue(copy[first] ?? (typeof rest[0] === 'number' ? [] : {}), rest, value) : value;
  if (next === undefined) delete copy[first];
  else copy[first] = next;
  return copy as Table;
}

export function setValue(files: ProjectFiles, file: string, path: Path, value: unknown): ProjectFiles {
  const data = readTable(files, file);
  if (!data) throw new EditRefused(file, 'unreadable');
  return writeTable(files, file, withValue(data, path, value));
}

/** New order of a list: each number is the old position of an entry, and anything else is a new entry. */
export function arrangeList(files: ProjectFiles, file: string, path: Path, order: Array<number | Data>): ProjectFiles {
  const data = readTable(files, file);
  if (!data) throw new EditRefused(file, 'unreadable');
  const old = (valueAt(data, path) ?? []) as unknown[];
  const list = order.map((item) => (typeof item === 'number' ? old[item] : item));
  return writeTable(files, file, withValue(data, path, list), { [path.join('.')]: order.map((item) => (typeof item === 'number' ? item : -1)) });
}

export const without = (count: number, index: number) => Array.from({ length: count }, (_, i) => i).filter((i) => i !== index);

export function moved(count: number, from: number, to: number): number[] {
  const order = without(count, from);
  order.splice(to, 0, from);
  return order;
}
