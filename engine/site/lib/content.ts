import { parse } from 'smol-toml';
import { readFile, remember } from './files';
import { isBlankFile, withOriginal } from './translation';

const DEFAULT_CONTENT_DIR = 'content';

interface ReadOptions {
  /** The site may do without this file, so its absence is no reason for a warning. */
  optional?: boolean;
}

export function normalizeLocale(locale: string): string {
  return locale.trim().replace('_', '-').toLowerCase();
}

/** The file that a language shows: its own, unless nothing is written there yet, or else the one in content/. */
export function findFile(filename: string, locale?: string): string | undefined {
  const original = `${DEFAULT_CONTENT_DIR}/${filename}`;
  if (!locale) return readFile(original) === undefined ? undefined : original;

  const own = `${DEFAULT_CONTENT_DIR}_${normalizeLocale(locale)}/${filename}`;
  const text = readFile(own);
  const isWritten = text !== undefined && !remember(`blank ${own}`, () => isBlankFile(filename, text));
  return isWritten ? own : findFile(filename) ?? (text === undefined ? undefined : own);
}

function readFirstAvailableFile(filename: string, locale?: string): string {
  const file = findFile(filename, locale);
  if (file === undefined) warnMissing(filename, locale);
  return file === undefined ? '' : readFile(file)!;
}

const warnMissing = (filename: string, locale?: string) =>
  console.warn(locale ? `Missing localized file "${filename}" for locale "${locale}", and no fallback found in content/.` : `Missing file "${filename}" in content/.`);

export function getMarkdownContent(filename: string, locale?: string): string {
  return readFirstAvailableFile(filename, locale);
}

export function getBibtexContent(filename: string, locale?: string): string {
  return readFirstAvailableFile(filename, locale);
}

/** What stands in one TOML file, or nothing if there is no such file or it cannot be read. */
export function readToml<T>(file: string): T | null {
  const text = readFile(file);
  if (!text) return null;

  try {
    return parse(text) as unknown as T;
  } catch (error) {
    console.error(`Error parsing TOML file ${file}:`, error);
    return null;
  }
}

/** A TOML file in one language. A translation of it takes the fields that it leaves out from the file in content/. */
export function getTomlContent<T extends object>(filename: string, locale?: string, { optional }: ReadOptions = {}): T | null {
  const file = findFile(filename, locale);
  if (file === undefined) {
    if (!optional) warnMissing(filename, locale);
    return null;
  }

  const own = readToml<T>(file);
  const original = file.startsWith(`${DEFAULT_CONTENT_DIR}/`) ? null : readToml<T>(`${DEFAULT_CONTENT_DIR}/${filename}`);
  return own && original ? withOriginal(original, own) : own;
}

export const getPageConfig = <T extends object>(pageName: string, locale?: string): T | null => getTomlContent<T>(`${pageName}.toml`, locale);
