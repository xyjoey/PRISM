import type { I18nConfig, I18nRuntimeConfig } from '@/types/i18n';

/** Where the browser keeps the language that a visitor chose. PRISM 1.x used the same name. */
export const LOCALE_STORAGE_KEY = 'locale-storage';

const DEFAULT_LOCALE = 'en';

function normalizeLocaleCode(locale: string): string {
  return locale.trim().replace('_', '-').toLowerCase();
}

function uniqueLocales(locales: string[]): string[] {
  return Array.from(new Set(locales.map(normalizeLocaleCode).filter(Boolean)));
}

/** The name of a language in another one, or in itself. Nothing if the code belongs to no language. */
export function languageName(language: string, locale = language): string | undefined {
  try {
    return new Intl.DisplayNames([locale, DEFAULT_LOCALE], { type: 'language', fallback: 'none' }).of(language);
  } catch {
    return undefined;
  }
}

/** What stands on the button if the settings give no name: "Português" for "pt-br", and "Português (Brasil)" beside "pt". */
export function labelOf(locale: string, locales: string[] = []): string {
  const [language] = locale.split('-');
  const hasOther = locales.some((other) => other !== locale && other.split('-')[0] === language);
  const name = languageName(hasOther ? locale : locale.replace(/-([a-z]{2}|\d{3})$/, ''));
  return name?.replace(/^[\p{Script=Latin}\p{Script=Cyrillic}]/u, (letter) => letter.toUpperCase()) ?? locale;
}

export function getRuntimeI18nConfig(i18n?: I18nConfig): I18nRuntimeConfig {
  const rawLocales = i18n?.locales && i18n.locales.length > 0 ? i18n.locales : [DEFAULT_LOCALE];
  const locales = uniqueLocales(rawLocales);

  const defaultLocale = locales.includes(normalizeLocaleCode(i18n?.default_locale || ''))
    ? normalizeLocaleCode(i18n?.default_locale || '')
    : locales[0] || DEFAULT_LOCALE;

  const fixedCandidate = normalizeLocaleCode(i18n?.fixed_locale || '');
  const fixedLocale = locales.includes(fixedCandidate) ? fixedCandidate : defaultLocale;

  const names = Object.fromEntries(Object.entries(i18n?.labels ?? {}).map(([code, name]) => [normalizeLocaleCode(code), name]));
  const labels = Object.fromEntries(locales.map((locale) => [locale, names[locale] || labelOf(locale, locales)]));

  const enabled = i18n?.enabled ?? false;

  if (!enabled) {
    return {
      enabled: false,
      locales: [defaultLocale],
      defaultLocale,
      mode: 'fixed',
      fixedLocale: defaultLocale,
      persist: false,
      switcher: false,
      labels: {
        [defaultLocale]: labels[defaultLocale],
      },
    };
  }

  return {
    enabled: true,
    locales,
    defaultLocale,
    mode: i18n?.mode === 'fixed' ? 'fixed' : 'auto',
    fixedLocale,
    persist: i18n?.persist ?? true,
    switcher: i18n?.switcher ?? true,
    labels,
  };
}
