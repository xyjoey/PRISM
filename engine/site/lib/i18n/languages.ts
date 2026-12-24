// The languages of the site, and in which of them something is written.
import type { Language } from '@/types/i18n';
import { getConfig } from '../config';
import { listFiles, readFile, remember } from '../files';
import { getRuntimeI18nConfig } from './config';

export const getI18n = () => remember('i18n', () => getRuntimeI18nConfig(getConfig().i18n));

/** The default language is at "/cv/", and every other one has a folder of its own, as in "/zh/cv/". */
export function getLanguages(): Language[] {
  const { locales, defaultLocale, labels } = getI18n();
  return locales.map((locale) => ({ locale, label: labels[locale], folder: locale === defaultLocale ? '' : `${locale}/` }));
}

/** The language of content/ itself: the default one, unless that has a folder of its own. */
export function mainLocale(): string {
  const { defaultLocale, locales } = getI18n();
  const hasFolder = (locale: string) => listFiles().some((file) => file.startsWith(`content_${locale}/`));

  return hasFolder(defaultLocale) ? locales.find((locale) => !hasFolder(locale)) ?? defaultLocale : defaultLocale;
}

/** Of the languages in which something is written, the one that all others can point to. */
export function originalOf(languages: string[]): string {
  const { defaultLocale } = getI18n();
  return languages.includes(defaultLocale) ? defaultLocale : languages[0];
}

/**
 * The languages in which a page is written, by the names of the files that it shows in each of them. A language without
 * a translation shows the files of content/, so it says the same as the language of content/. The first file has to exist.
 */
export function languagesOf(namesIn: (locale: string) => string[]): string[] {
  const { locales } = getI18n();
  const seen = new Set<string>();

  return [...new Set([mainLocale(), ...locales])].filter((locale) => {
    const files = namesIn(locale).map((name) => [`content_${locale}/${name}`, `content/${name}`].find((file) => readFile(file) !== undefined));
    const isNew = files[0] !== undefined && !seen.has(files.join());
    seen.add(files.join());
    return isNew;
  });
}
