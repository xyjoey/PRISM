import { getRuntimeI18nConfig } from '../site/lib/i18n/config.ts';
import { isBlankFile } from '../site/lib/translation.ts';
import type { I18nRuntimeConfig } from '../site/types/i18n.ts';
import { postAddresses } from './post-addresses.ts';
import { References } from './check-references.ts';
import { paperPageAddresses } from './paper-addresses.ts';
import type { Report } from './issue.ts';
import { readToml, type TomlData, type TomlFile } from './toml.ts';

export const CONFIG = 'content/config.toml';
/** Homepages of co-authors, for the papers on all pages. */
export const COLLABORATORS = 'collaborators.toml';
/** Name of the home page's file. It is always at the address "/". */
export const HOME = 'about';

/** The same addresses with a language in front, such as "zh/cv" for "cv". Links can name each language of the site, the default one too. */
export const inAllLanguages = ({ locales }: I18nRuntimeConfig, addresses: string[]): string[] =>
  locales.length === 1 ? addresses : [...addresses, ...locales.flatMap((locale) => ['', ...addresses].map((address) => addressOf(`${locale}/${address}`)))];

export interface MenuEntry {
  index: number;
  title: string;
  /** Has an empty title, and visitors see the entry */
  isNameless: boolean;
  isPage: boolean;
  target?: string;
  href?: string;
}

export type PageEntry = MenuEntry & { target: string };

export const isPageEntry = (entry: MenuEntry): entry is PageEntry => entry.isPage && Boolean(entry.target);

/** What the content files add up to. */
export interface Site {
  files: Record<string, string>;
  publicFiles?: Record<string, number>;
  report: Report;
  config: TomlFile;
  i18n: I18nRuntimeConfig;
  /** Folder of each language that is switched on, such as "content_zh". It need not exist. */
  translations: string[];
  menu: MenuEntry[];
  /** Pages that are built, by their address, such as "cv". Without the home page. */
  pages: Map<string, PageEntry>;
  /** BibTeX fields that become buttons on papers, besides the built-in ones. */
  buttons: string[];
  /** Components of the owner that sections can name. Unknown if left out. */
  components?: string[];
  /** All pages below each other on the home page. */
  onePage: boolean;
  references: References;
  /** Names of the content files that some page shows. */
  used: Set<string>;
  /** Content of a TOML file, or nothing if it cannot be read. */
  read: (file: string) => TomlFile | undefined;
  /** The file for one language, or the one in content/ if nothing is translated yet. */
  find: (folder: string, name: string) => string | undefined;
}

export const textOf = (value: unknown) => (typeof value === 'string' ? value : undefined);
export const tableOf = (value: unknown): TomlData => (typeof value === 'object' && value !== null ? (value as TomlData) : {});
export const listOf = (value: unknown): TomlData[] => (Array.isArray(value) ? value.map(tableOf) : []);

/** Address of a page without slashes around it. */
export const addressOf = (target: string) => target.replace(/^\/+|\/+$/g, '');

export function menuOf({ data }: TomlFile): MenuEntry[] {
  return listOf(data.navigation).map(({ title, type, target, href, hidden }, index) => ({
    index,
    title: textOf(title)?.trim() || textOf(target) || String(index + 1),
    isNameless: textOf(title)?.trim() === '' && hidden !== true,
    isPage: type === 'page',
    target: textOf(target),
    href: textOf(href),
  }));
}

export function openSite(files: Record<string, string>, publicFiles: Record<string, number> | undefined, report: Report, components?: string[]): Site | undefined {
  const tomlFiles = new Map<string, TomlFile | undefined>();
  const read = (file: string) => {
    if (!tomlFiles.has(file)) {
      const result = readToml(files[file]);
      if ('problem' in result) report(result.problem.code, { file, ...result.problem });
      tomlFiles.set(file, 'problem' in result ? undefined : result);
    }
    return tomlFiles.get(file);
  };

  if (!Object.hasOwn(files, CONFIG)) {
    report('config-missing', { file: CONFIG });
    return undefined;
  }
  const config = read(CONFIG);
  if (!config) return undefined;

  const { enabled, locales, default_locale, fixed_locale, labels } = tableOf(config.data.i18n);
  const i18n = getRuntimeI18nConfig({
    enabled: Boolean(enabled),
    locales: Array.isArray(locales) ? locales.filter((locale) => typeof locale === 'string') : undefined,
    default_locale: textOf(default_locale),
    fixed_locale: textOf(fixed_locale),
    labels: tableOf(labels) as Record<string, string>,
  });
  const menu = menuOf(config);
  const pages = new Map(menu.filter(isPageEntry).filter(({ target }) => target !== HOME).map((entry) => [addressOf(entry.target), entry]));

  const translations = i18n.locales.map((locale) => `content_${locale}`);
  const buttons = [HOME, ...[...pages.values()].map(({ target }) => target)].flatMap((target) =>
    ['content', ...translations].map((folder) => `${folder}/${target}.toml`).filter((file) => Object.hasOwn(files, file))
      .flatMap((file) => listOf(read(file)?.data.buttons).flatMap(({ field }) => textOf(field)?.trim().toLowerCase() ?? [])));

  const posts = postAddresses({ files, translations, pages, read });
  const addresses = [...pages.keys(), ...posts.published, ...paperPageAddresses({ files, translations, pages, read })];

  return {
    files,
    publicFiles,
    report,
    config,
    i18n,
    translations,
    menu,
    pages,
    buttons,
    components,
    onePage: Boolean(tableOf(config.data.features).enable_one_page_mode),
    references: new References(publicFiles, new Set(inAllLanguages(i18n, addresses)), new Set(inAllLanguages(i18n, posts.drafts)), report),
    used: new Set(['config.toml', 'head.html', COLLABORATORS]),
    read,
    find: (folder, name) => {
      const present = [`${folder}/${name}`, `content/${name}`].filter((file) => Object.hasOwn(files, file));
      return present.length > 1 && isBlankFile(name, files[present[0]]) ? present[1] : present[0];
    },
  };
}
