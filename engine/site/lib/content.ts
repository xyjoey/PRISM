import { parse } from 'smol-toml';
import { readFile } from './files';

const DEFAULT_CONTENT_DIR = 'content';

interface ReadOptions {
  /** The site may do without this file, so its absence is no reason for a warning. */
  optional?: boolean;
}

export function normalizeLocale(locale: string): string {
  return locale.trim().replace('_', '-').toLowerCase();
}

function readFirstAvailableFile(filename: string, locale?: string, { optional }: ReadOptions = {}): string {
  const folders = locale ? [`${DEFAULT_CONTENT_DIR}_${normalizeLocale(locale)}`, DEFAULT_CONTENT_DIR] : [DEFAULT_CONTENT_DIR];

  for (const folder of folders) {
    const text = readFile(`${folder}/${filename}`);
    if (text !== undefined) return text;
  }

  if (optional) {
    return '';
  }

  if (locale) {
    console.warn(`Missing localized file "${filename}" for locale "${locale}", and no fallback found in content/.`);
  } else {
    console.warn(`Missing file "${filename}" in content/.`);
  }

  return '';
}

export function getMarkdownContent(filename: string, locale?: string): string {
  return readFirstAvailableFile(filename, locale);
}

export function getBibtexContent(filename: string, locale?: string): string {
  return readFirstAvailableFile(filename, locale);
}

export function getTomlContent<T>(filename: string, locale?: string, options?: ReadOptions): T | null {
  const content = readFirstAvailableFile(filename, locale, options);
  if (!content) {
    return null;
  }

  try {
    return parse(content) as unknown as T;
  } catch (error) {
    console.error(`Error parsing TOML file ${filename}:`, error);
    return null;
  }
}

/** The file of a page. A translation of it takes the fields that it leaves out from the file in content/. */
export function getPageConfig<T = unknown>(pageName: string, locale?: string): T | null {
  const config = getTomlContent<T>(`${pageName}.toml`, locale);
  return config && { ...getTomlContent<T>(`${pageName}.toml`, undefined, { optional: true }), ...config };
}
