import { labelOf } from '../site/lib/i18n/config.ts';
import { CONFIG, tableOf, textOf, type Site } from './site.ts';

const normalize = (locale: string) => locale.trim().replace('_', '-').toLowerCase();

/** Whether browsers know what to do with it. They would take "english" for the code of a rare language. */
function isLanguageCode(locale: string): boolean {
  try {
    return /^[a-z]{2,3}(-|$)/.test(locale) && Intl.getCanonicalLocales(locale).length === 1;
  } catch {
    return false;
  }
}

/** Codes of countries that people take for the code of the language */
const COUNTRIES: Record<string, string> = { cn: 'zh', cz: 'cs', dk: 'da', gb: 'en', gr: 'el', jp: 'ja', kr: 'ko', ua: 'uk', us: 'en', vn: 'vi' };

/** The languages in [i18n] and the folders with their translations. */
export function checkLanguages({ files, config, i18n, translations, report }: Site) {
  const settings = tableOf(config.data.i18n);
  const at = (key: string) => ({ file: CONFIG, path: ['i18n', key], line: config.lineOf(['i18n', key]) });

  const wrong = i18n.locales.filter((locale) => !isLanguageCode(locale));
  for (const locale of wrong) report('locale-code', { ...at(i18n.enabled ? 'locales' : 'default_locale'), params: { locale } });
  // The folders are named after the codes
  if (wrong.length > 0) return;

  for (const locale of i18n.enabled ? i18n.locales : []) {
    const suggestion = COUNTRIES[locale];
    if (suggestion) report('locale-country', { ...at('locales'), params: { locale, suggestion } });
    else if (settings.switcher !== false && [i18n.labels[locale], labelOf(locale)].every((label) => label === locale)) report('locale-name', { ...at('locales'), params: { locale } });
  }

  for (const key of ['default_locale', 'fixed_locale'] as const) {
    const value = textOf(settings[key]);
    if (i18n.enabled && value && !i18n.locales.includes(normalize(value))) {
      report('locale-default', { ...at(key), params: { value, used: key === 'fixed_locale' ? i18n.fixedLocale : i18n.defaultLocale } });
    }
  }

  const folders = new Set(Object.keys(files).map((file) => file.split('/')[0]));
  for (const folder of folders) {
    if (folder === 'content' || translations.includes(folder)) continue;

    const locale = folder.replace(/^content_/, '');
    const expected = `content_${normalize(locale)}`;
    if (translations.includes(expected)) report('folder-name', { ...at('locales'), params: { folder, expected } });
    else report('unused-folder', { ...at(i18n.enabled ? 'locales' : 'enabled'), params: { folder, locale } });
  }

  // content/ stands in for one language, usually the default one
  const without = i18n.locales.filter((locale) => !folders.has(`content_${locale}`));
  if (without.length < 2) return;
  for (const locale of without) {
    if (locale !== i18n.defaultLocale) report('locale-folder', { ...at('locales'), params: { locale } });
  }
}
