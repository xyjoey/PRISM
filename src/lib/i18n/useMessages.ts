'use client';

import { getMessages } from '@/lib/i18n/messages';
import { useLocale } from '@/lib/i18n/useLocale';

export function useMessages() {
  const locale = useLocale();
  return getMessages(locale);
}
