import { getConfig } from './config';
import { getRuntimeI18nConfig } from './i18n/config';
import { getMessages, type LocaleMessages } from './i18n/messages';
import { textOf } from './values';

function replaceTexts<T extends object>(texts: T, own: unknown): T {
  if (typeof own !== 'object' || own === null) return texts;

  const entries = Object.entries(texts).map(([key, text]) => {
    const value = (own as Record<string, unknown>)[key];
    return [key, typeof text === 'object' ? replaceTexts(text, value) : textOf(value) ?? text];
  });
  return Object.fromEntries(entries) as T;
}

/** The texts of the interface, with those from [text] in the config.toml of the same language. */
export function loadMessages(locale = getRuntimeI18nConfig(getConfig().i18n).defaultLocale): LocaleMessages {
  return replaceTexts(getMessages(locale), getConfig(locale).text);
}

export const hasOwnMessages = (locale: string) => getConfig(locale).text !== undefined;
