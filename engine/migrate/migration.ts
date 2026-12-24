import { parse, TomlError } from 'smol-toml';
import { editToml, rewriteToml } from '../edit/index.ts';
import { isOwnLine, isPrismFile, isUnchanged } from './baseline.ts';
import type { FindingCode } from './findings.ts';

export type TomlData = Record<string, unknown>;

export interface Finding {
  code: FindingCode;
  /** Place in the old website */
  file?: string;
  line?: number;
  params: Record<string, string | number>;
}

export interface OwnLine {
  number: number;
  text: string;
}

export interface Languages {
  enabled: boolean;
  main: string;
  others: string[];
}

export const CONFIG = 'content/config.toml';
export const HOME = 'content/about.toml';

/** Text files that PRISM reads in content/ and its translations */
export const isContent = (path: string) => /^content(_[\w-]+)?\/.*\.(toml|md|bib|html|css)$/.test(path);
const isCode = (path: string) => /^(src|app|components|lib)\/|^(next|tailwind|postcss)\.config\.\w+$/.test(path);

/** The new website while it is being made, and what has to be said about it. */
export class Migration {
  /** Texts of the old website, by path from its folder */
  readonly old: Record<string, string>;
  /** Text files of the new one */
  readonly files: Record<string, string>;
  /** Files of public/, by path from there */
  readonly publicFiles: Record<string, Uint8Array>;
  readonly findings: Finding[] = [];
  /** Code files that differ from PRISM, and their lines that PRISM never had */
  readonly changed: Map<string, OwnLine[]>;
  private words?: Set<string>;
  private readonly explained = new Map<string, Set<number>>();

  constructor(old: Record<string, string>, publicFiles: Record<string, Uint8Array>) {
    this.old = old;
    this.publicFiles = publicFiles;
    this.files = Object.fromEntries(Object.entries(old).filter(([path]) => isContent(path)));
    this.changed = new Map(Object.entries(old).filter(([path, text]) => isCode(path) && !isUnchanged(path, text)).map(([path, text]) =>
      [path, text.split('\n').map((line, index) => ({ number: index + 1, text: line.trim() })).filter((line) => isOwnLine(path, line.text))]));
  }

  note(code: FindingCode, place: { file?: string; line?: number } = {}, params: Finding['params'] = {}) {
    if (!this.findings.some((other) => other.code === code && other.file === place.file && other.line === place.line && JSON.stringify(other.params) === JSON.stringify(params))) {
      this.findings.push({ code, ...place, params });
    }
  }

  /** Runs a rule. One odd value should not keep the rest of the website from moving, so what cannot be changed stays as it is. */
  attempt(rule: () => void, file?: string) {
    const [files, count] = [{ ...this.files }, this.findings.length];
    try {
      rule();
    } catch (error) {
      for (const path of Object.keys(this.files)) delete this.files[path];
      Object.assign(this.files, files);
      this.findings.length = count;
      this.note('failed', { file }, { reason: error instanceof Error ? error.message : String(error) });
    }
  }

  /** The text of a code file that the owner changed. */
  changedText(path: string): string | undefined {
    return this.changed.has(path) ? this.old[path] : undefined;
  }

  /** Says that nothing is left to report about these lines. */
  explain(path: string, isExplained: (line: OwnLine) => boolean = () => true) {
    if (!this.explained.has(path)) this.explained.set(path, new Set());
    for (const line of this.changed.get(path) ?? []) if (isExplained(line)) this.explained.get(path)!.add(line.number);
  }

  /** Own code files that are called like a page or a kind of section, whose work PRISM 2 does now. */
  replace(name: string) {
    const word = name.replace(/s$/, '').replace(/[^\p{L}\p{N}]/gu, '');
    if (word.length < 4) return;
    for (const path of this.changed.keys()) if (!isPrismFile(path) && new RegExp(`[/.]${word}`, 'i').test(path)) this.explain(path);
  }

  /** The owner's lines that no rule has dealt with. */
  unexplained(path: string): OwnLine[] {
    return (this.changed.get(path) ?? []).filter(({ number }) => !this.explained.get(path)?.has(number));
  }

  /** Whether the owner's own lines of code say this word. */
  isInCode(word: string): boolean {
    this.words ??= new Set([...this.changed.values()].flatMap((lines) => lines.flatMap(({ text }) => text.match(/[\p{L}\p{N}_-]+/gu) ?? [])));
    return this.words.has(word);
  }

  lineOf(path: string, pattern: RegExp): number | undefined {
    const index = this.old[path]?.split('\n').findIndex((line) => pattern.test(line)) ?? -1;
    return index < 0 ? undefined : index + 1;
  }

  /** The data of a TOML file. Nothing if it is missing or cannot be read. */
  read(file: string): TomlData | undefined {
    return Object.hasOwn(this.files, file) ? this.parse(this.files[file]) : undefined;
  }

  parse(text: string): TomlData | undefined {
    try {
      return parse(text);
    } catch (error) {
      if (error instanceof TomlError) return undefined;
      throw error;
    }
  }

  /** Changes a TOML file and keeps its comments. Only a file that is written in an unusual way is written anew. */
  change(file: string, edit: (data: TomlData) => void): boolean {
    const data = Object.hasOwn(this.files, file) ? this.read(file) : {};
    if (!data) return false;
    edit(data);
    const result = editToml(this.files[file] ?? '', data);
    const written = result.ok ? result : rewriteToml(data);
    if (!written.ok) return false;
    if (!result.ok && /^\s*#/m.test(this.files[file])) this.note('comments-lost', { file });
    this.files[file] = written.text;
    return true;
  }

  get languages(): Languages {
    const { enabled, locales, default_locale } = (this.read(CONFIG)?.i18n ?? {}) as TomlData;
    const all = (Array.isArray(locales) ? locales : []).map((locale) => String(locale).trim().replace('_', '-').toLowerCase());
    const main = typeof default_locale === 'string' ? default_locale.trim().replace('_', '-').toLowerCase() : (all[0] ?? 'en');
    return { enabled: enabled === true, main, others: enabled === true ? all.filter((locale) => locale !== main) : [] };
  }

  /** Whether the menu leads to a page with this file name. */
  isPage(name: string): boolean {
    const menu = this.read(CONFIG)?.navigation;
    return isTableList(menu) && menu.some(({ target, type }) => target === name && type !== 'link');
  }

  /** TOML files of pages in content/ and its translations. */
  get tomlFiles(): string[] {
    return Object.keys(this.files).filter((file) => file.endsWith('.toml') && !file.endsWith('/config.toml'));
  }
}

export { isPrismFile };
export const isTable = (value: unknown): value is TomlData => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
export const isTableList = (value: unknown): value is TomlData[] => Array.isArray(value) && value.length > 0 && value.every(isTable);
export const tableIn = (data: TomlData, key: string): TomlData => {
  if (!isTable(data[key])) data[key] = {};
  return data[key] as TomlData;
};
export const listIn = (data: TomlData, key: string): TomlData[] => {
  if (!Array.isArray(data[key])) data[key] = [];
  return data[key] as TomlData[];
};
export const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
/** The path behind an address. A sign such as the one in "50%off.pdf" stays as it is. */
export function decoded(address: string): string {
  try {
    return decodeURI(address);
  } catch {
    return address;
  }
}
/** "project_page" is "Project page". */
export const words = (name: string) => {
  const text = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
  return text.slice(0, 1).toUpperCase() + text.slice(1).toLowerCase();
};
