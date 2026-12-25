// Inline scripts for <head>. They run before the first paint.
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/config';
import type { ThemeSettings } from '@/lib/theme/settings';
import type { I18nRuntimeConfig } from '@/types/i18n';

/** In the storage of the tab: whether the next page comes after another one of the website, and which one it is */
export const ARRIVAL_KEY = 'prism-arrival';

const inlineJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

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

/**
 * Opens the home page in the language that a visitor chose earlier or that the browser asks for. It is only for the home
 * page of the default language, because every other address says which language it means, and so does a link on the site.
 */
export function buildFirstVisitScript({ locales, defaultLocale, mode, fixedLocale, persist }: I18nRuntimeConfig): string {
  const chosen = persist ? `localStorage.getItem('${LOCALE_STORAGE_KEY}')` : 'null';
  const wanted = mode === 'fixed' ? inlineJson([fixedLocale]) : 'navigator.languages';

  return `
(function () {
  // Search engines see each page as it is, and so does whoever shows it in a frame, such as a preview
  if (self !== top || /bot|crawl|spider|inspection/i.test(navigator.userAgent)) return;
  // Reload and Back show what was there before. In a folder on the disk, the browser would list the files of the language.
  if (/reload|back/.test(performance.getEntriesByType('navigation')[0]?.type) || location.protocol === 'file:') return;
  if (document.referrer.indexOf(new URL('.', document.baseURI).href) === 0) return;
  var locales = ${inlineJson(locales)};
  var match = function (language) {
    var code = String(language).trim().replace('_', '-').toLowerCase();
    return [code, code.split('-')[0]].find(function (locale) { return locales.includes(locale); });
  };
  var chosen;
  try {
    chosen = match(${chosen});
  } catch (e) {}
  var locale = chosen || ${wanted}.map(match).find(Boolean);
  if (!locale || locale === ${inlineJson(defaultLocale)}) return;
  var home = new URL(locale + '/' + location.search + location.hash, document.baseURI);
  try {
    sessionStorage.setItem('${ARRIVAL_KEY}', 'new ' + home.pathname);
  } catch (e) {}
  location.replace(home);
})();
`;
}

/**
 * Says on <html> that the visitor comes from another page of the website, where the menu bar was there already. The browser
 * itself loads pages that have scripts of their own. A note for this address counts more than what the browser says.
 */
export function noteArrival(root: string, key: string) {
  let isInside = document.referrer.startsWith(new URL(root || '.', document.baseURI).href);
  try {
    const [kind, address] = sessionStorage.getItem(key)?.split(' ') ?? [];
    if (address === location.pathname) {
      sessionStorage.removeItem(key);
      isInside = kind === 'inside';
    }
  } catch {
    // Some browsers keep nothing
  }
  document.documentElement.toggleAttribute('data-inside', isInside);
}

/** Says on <html> whether the page has scrolled, because the menu bar then needs a background. Runs in every page before the other scripts, and in the menu bar for the preview. */
export function watchMenuBar() {
  const update = () => document.documentElement.toggleAttribute('data-scrolled', window.scrollY > 20);
  update();
  window.addEventListener('scroll', update);
  return () => window.removeEventListener('scroll', update);
}
