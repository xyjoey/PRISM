// Inline scripts for <head>. They run before the first paint.
import type { I18nRuntimeConfig } from '@/types/i18n';

export const themeBootstrapScript = `
try {
  const theme = localStorage.getItem('theme-storage');
  const parsed = theme ? JSON.parse(theme) : null;
  const setting = parsed?.state?.theme || 'system';
  const prefersDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effective = setting === 'dark' ? 'dark' : (setting === 'light' ? 'light' : (prefersDark ? 'dark' : 'light'));
  var root = document.documentElement;
  root.classList.add(effective);
  root.setAttribute('data-theme', effective);
} catch (e) {
  var root = document.documentElement;
  root.classList.add('light');
  root.setAttribute('data-theme', 'light');
}
`;

export function buildLocaleBootstrapScript(config: I18nRuntimeConfig): string {
  const serializedConfig = JSON.stringify(config).replace(/</g, '\\u003c');

  return `
    try {
      const cfg = ${serializedConfig};
      const storageKey = 'locale-storage';
      const normalize = (value) => typeof value === 'string' ? value.trim().replace('_', '-').toLowerCase() : '';
      const matchLocale = (candidate) => {
        const normalized = normalize(candidate);
        if (!normalized) return null;
        if (cfg.locales.includes(normalized)) return normalized;
        const language = normalized.split('-')[0];
        if (cfg.locales.includes(language)) return language;
        return null;
      };

      let resolved = null;

      if (!cfg.enabled) {
        resolved = cfg.defaultLocale;
      } else if (cfg.persist) {
        resolved = matchLocale(localStorage.getItem(storageKey));
      }

      if (!resolved) {
        if (cfg.mode === 'fixed') {
          resolved = cfg.fixedLocale;
        } else {
          resolved = matchLocale(navigator.language);
        }
      }

      if (!resolved) {
        resolved = cfg.defaultLocale;
      }

      const root = document.documentElement;
      root.lang = resolved;
      root.setAttribute('data-locale', resolved);

      // The exported HTML is in the default locale. Hide it until LocaleProvider
      // has switched languages, so visitors don't see a flash of the wrong one.
      if (resolved !== cfg.defaultLocale) {
        root.setAttribute('data-locale-pending', '');
      }

      if (cfg.persist) {
        localStorage.setItem(storageKey, resolved);
      }
    } catch (e) {
      const root = document.documentElement;
      root.lang = '${config.defaultLocale}';
      root.setAttribute('data-locale', '${config.defaultLocale}');
    }
  `;
}
