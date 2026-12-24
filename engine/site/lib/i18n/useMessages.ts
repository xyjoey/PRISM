import { createContext, useContext } from 'react';
import { getMessages, type LocaleMessages } from '@/lib/i18n/messages';
import { useLocale } from '@/lib/i18n/useLocale';

/** The texts of the languages in which the site has words of its own. */
export const OwnMessagesContext = createContext<Record<string, LocaleMessages | undefined>>({});

export function useMessages() {
  const locale = useLocale();
  return useContext(OwnMessagesContext)[locale] ?? getMessages(locale);
}
