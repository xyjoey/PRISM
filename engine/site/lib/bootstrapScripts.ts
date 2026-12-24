// Inline scripts for <head>. They run before the first paint.
import type { ThemeSettings } from '@/lib/theme/settings';
import type { I18nRuntimeConfig } from '@/types/i18n';

/** Sets the class that lib/stores/themeStore.ts keeps up to date later. */
export function buildThemeBootstrapScript({ mode, switcher }: ThemeSettings): string {
  const chosen = switcher ? "JSON.parse(localStorage.getItem('theme-storage'))?.state?.theme" : 'null';

  return `
(function () {
  var theme;
  try {
    theme = ${chosen};
  } catch (e) {}
  theme = theme || '${mode}';
  if (theme !== 'light' && theme !== 'dark') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  var root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  root.setAttribute('data-theme', theme);
})();
`;
}

export function buildLocaleBootstrapScript(config: I18nRuntimeConfig): string {
  const serialize = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');
  const serializedConfig = serialize(config);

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
      root.lang = ${serialize(config.defaultLocale)};
      root.setAttribute('data-locale', ${serialize(config.defaultLocale)});
    }
  `;
}
