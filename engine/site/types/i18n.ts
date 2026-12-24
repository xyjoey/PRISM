export type I18nMode = 'auto' | 'fixed';

export interface I18nConfig {
  enabled?: boolean;
  locales?: string[];
  default_locale?: string;
  mode?: I18nMode;
  fixed_locale?: string;
  persist?: boolean;
  switcher?: boolean;
  labels?: Record<string, string>;
}

export interface I18nRuntimeConfig {
  enabled: boolean;
  locales: string[];
  defaultLocale: string;
  mode: I18nMode;
  fixedLocale: string;
  persist: boolean;
  switcher: boolean;
  labels: Record<string, string>;
}

/** One of the languages of the site. */
export interface Language {
  locale: string;
  /** Its name in the language switcher */
  label: string;
  /** Start of its addresses, such as "zh/". Empty for the default language. */
  folder: string;
}

/** What a page knows about the languages of the site. */
export interface PageLanguage {
  /** Language of the page */
  locale: string;
  /** All languages of the site. Empty if there is only one. */
  all: Language[];
  /** What every language has at an address of its own, such as "cv" and "rss.xml". The posts below "blog" are not listed. */
  pages: string[];
  /** Folders in public/ that this page links to and that are below one of these, such as "publications/demo" */
  folders: string[];
  /** Visitors can change the language. */
  switcher: boolean;
  /** Their choice counts on the next visit too. */
  persist: boolean;
}
