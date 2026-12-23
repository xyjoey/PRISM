'use client';

import { createContext, useContext } from 'react';
import { useLocaleStore } from '@/lib/stores/localeStore';

export const DefaultLocaleContext = createContext('en');

// Until the visitor's locale is resolved on the client, render the site's default
// locale so that the exported HTML and the first client render are identical.
export function useLocale(): string {
  const defaultLocale = useContext(DefaultLocaleContext);
  return useLocaleStore((state) => (state.isReady ? state.locale : defaultLocale));
}
