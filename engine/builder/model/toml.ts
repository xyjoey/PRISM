import { parse } from 'smol-toml';
import { editFrontMatter, editToml, readFrontMatter, rewriteToml, type EditRefusal, type EditResult, type Origins } from '../../edit/index.ts';
import type { Path } from '../../schema/index.ts';
import { readPostFile } from '../../site/lib/postFiles.ts';
import { isBlank, withOriginal } from '../../site/lib/translation.ts';
import { nameIn, withFile, type ProjectFiles } from './project.ts';
import { remembered } from './words.ts';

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

/** Content of a TOML text, or null if it cannot be read. */
export const parseToml = remembered((text): Data | null => {
  try {
    return parse(text);
  } catch {
    return null;
  }
}, 300);

/** Puts quotes around a title such as "Causal inference: a primer". The website can do without them, but an edit cannot. */
function withQuotes(text: string): string {
  const post = readFrontMatter(text).ok ? undefined : readPostFile(text);
  if (!post?.ok) return text;
  return text.replace(/^\s*---[^]*?\n---/, (settings) =>
    settings.replace(/^(title|description)([ \t]*:[ \t]+)(?!["'|>]).+$/gm, (_, field: 'title' | 'description', sign: string) => `${field}${sign}${JSON.stringify(String(post.settings[field]))}`));
}

/** The settings at the top of a post */
const parseSettings = remembered((text) => {
  const settings = readFrontMatter(withQuotes(text));
  return settings.ok ? settings.data : null;
}, 3000);

export const hasFile = (files: ProjectFiles, file: string) => Object.hasOwn(files.texts, file);

/** The data of a TOML file, or the settings at the top of a Markdown file. */
export function readTable(files: ProjectFiles, file: string): Data | null {
  if (!hasFile(files, file)) return {};
  if (!file.endsWith('.md')) return parseToml(files.texts[file]);
  return parseSettings(files.texts[file]);
}

const originalOf = (file: string) => `content/${nameIn(file)}`;

/** Whether nothing is written in a file, or in one field of it */
export function isEmpty(files: ProjectFiles, file: string, ...path: Path): boolean {
  if (path.length > 0) return isBlank(valueAt(readTable(files, file), path));
  return file.endsWith('.toml') ? isBlank(readTable(files, file)) : !files.texts[file]?.trim();
}

/** Whether a translation says nothing yet, so that visitors get the main language */
export const isBorrowed = (files: ProjectFiles, file: string, ...path: Path) =>
  file !== originalOf(file) && isEmpty(files, file, ...path) && !isEmpty(files, originalOf(file), ...path);

/** The file where a language has a text, or one field: its own, or the one in content/ */
export function shownFile(files: ProjectFiles, folder: string, name: string, field?: string): string {
  const own = `${folder}/${name}`;
  return hasFile(files, own) && !isBorrowed(files, own, ...(field === undefined ? [] : [field])) ? own : `content/${name}`;
}

/** What a language shows of a TOML file */
export const shownTable = (files: ProjectFiles, folder: string, name: string): Data =>
  withOriginal(readTable(files, `content/${name}`) ?? {}, readTable(files, `${folder}/${name}`) ?? {});

/** Writes a text. A translation without words is none, so its file goes away. */
export const writeText = (files: ProjectFiles, file: string, text: string) =>
  withFile(files, file, !text.trim() && file !== originalOf(file) && hasFile(files, originalOf(file)) ? undefined : text);

export function writeTable(files: ProjectFiles, file: string, next: Data, origins?: Origins): ProjectFiles {
  const text = files.texts[file] ?? '';
  if (file.endsWith('.md')) return withFile(files, file, done(file, editFrontMatter(withQuotes(text), next)));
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

/** Whether the main language would stand in for a field with nothing in it. `false` keeps it out of a translation. */
export const wouldBorrow = (files: ProjectFiles, file: string, path: Path) =>
  file !== originalOf(file) && path.every((part) => typeof part === 'string') && !isEmpty(files, originalOf(file), ...path);

/** New order of a list: each number is the old position of an entry, and anything else is a new entry. */
export function arrangeList(files: ProjectFiles, file: string, path: Path, order: Array<number | Data>): ProjectFiles {
  const data = readTable(files, file);
  if (!data) throw new EditRefused(file, 'unreadable');
  const old = (valueAt(data, path) || []) as unknown[];
  const list = order.map((item) => (typeof item === 'number' ? old[item] : item));
  return writeTable(files, file, withValue(data, path, list), { [path.join('.')]: order.map((item) => (typeof item === 'number' ? item : -1)) });
}

export const without = (count: number, index: number) => Array.from({ length: count }, (_, i) => i).filter((i) => i !== index);

/** Takes an entry out of a list. Without the last one, a translation has none, and not those of the main language again. In the settings, an empty list would be in the way of the example in the comments. */
export function removeEntry(files: ProjectFiles, file: string, path: Path, index: number): ProjectFiles {
  const { length } = valueAt(readTable(files, file), path) as unknown[];
  const next = arrangeList(files, file, path, without(length, index));
  if (length > 1) return next;
  if (wouldBorrow(files, file, path) || isBorrowed(next, file)) return setValue(files, file, path, false);
  return file === 'content/config.toml' && path[0] !== 'navigation' ? setValue(files, file, path, undefined) : next;
}

export function moved(count: number, from: number, to: number): number[] {
  const order = without(count, from);
  order.splice(to, 0, from);
  return order;
}
