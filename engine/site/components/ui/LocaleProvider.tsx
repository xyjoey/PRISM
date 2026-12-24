import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { LocaleMessages } from '@/lib/i18n/messages';
import { DefaultLocaleContext } from '@/lib/i18n/useLocale';
import { OwnMessagesContext } from '@/lib/i18n/useMessages';
import { useLocaleStore } from '@/lib/stores/localeStore';
import type { I18nRuntimeConfig } from '@/types/i18n';

interface LocaleProviderProps {
  config: I18nRuntimeConfig;
  messages: Record<string, LocaleMessages | undefined>;
  children: ReactNode;
}

export function LocaleProvider({ config, messages, children }: LocaleProviderProps) {
  const initialize = useLocaleStore((state) => state.initialize);

  useEffect(() => {
    initialize(config);
    // Set by the bootstrap script in layout.tsx while a non-default locale is pending
    document.documentElement.removeAttribute('data-locale-pending');
  }, [initialize, config]);

  return (
    <DefaultLocaleContext.Provider value={config.defaultLocale}>
      <OwnMessagesContext.Provider value={messages}>{children}</OwnMessagesContext.Provider>
    </DefaultLocaleContext.Provider>
  );
}
