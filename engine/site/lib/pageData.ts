// Turns the files in content/ into the props of each page.
import { getThemeSettings, type ThemeSettings } from '@/lib/theme/settings';
import type { HomeData } from '@/components/home/HomePageClient';
import type { FooterData, MenuItem, PageContent } from '@/types/blocks';
import type { I18nRuntimeConfig } from '@/types/i18n';
import type { BasePageConfig } from '@/types/page';
import { isPageConfig, loadBlocks } from './blocks';
import { getConfig } from './config';
import { getPageConfig } from './content';
import { getRuntimeI18nConfig } from './i18n/config';
import type { LocaleMessages } from './i18n/messages';
import { resolveLinks, toIcon, toLinkAddress } from './links';
import { renderLines, renderMarkdown } from './markdown';
import { getHomeSlugs, HOME, pageAddress } from './pages';
import { loadProfile } from './profile';
import { hasOwnMessages, loadMessages } from './text';
import { textOf, textsOf } from './values';

export interface LocaleLayout {
  siteTitle: string;
  menu: MenuItem[];
  footer: FooterData;
  /** Only if [text] changes some of them */
  messages?: LocaleMessages;
}

export interface LayoutData {
  i18n: I18nRuntimeConfig;
  theme: ThemeSettings;
  favicon: string;
  /** All pages below each other on the home page */
  onePage: boolean;
  byLocale: Record<string, LocaleLayout>;
}

export type ByLocale<T> = { dataByLocale: Record<string, T>; defaultLocale: string };

const getI18n = () => getRuntimeI18nConfig(getConfig().i18n);
const isOnePage = () => Boolean(getConfig().features.enable_one_page_mode);

function loadMenu(locale: string): MenuItem[] {
  return getConfig(locale).navigation.filter(({ hidden }) => !hidden).map(({ title, type, target, href, icon }) => {
    const isPage = type === 'page';
    return {
      title: textOf(title) ?? '',
      href: isPage ? pageAddress(target) : toLinkAddress(href) ?? '/',
      icon: toIcon(icon),
      page: isPage && isOnePage() ? target : undefined,
    };
  });
}

function loadFooter(locale: string): FooterData {
  const { footer = {}, site } = getConfig(locale);
  const today = () => new Date().toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });

  return {
    text: textsOf(footer.text).flatMap(renderLines),
    links: resolveLinks(footer.links),
    lastUpdated: footer.show_date === false ? undefined : textOf(site.last_updated) ?? today(),
    showPrism: footer.show_prism !== false,
  };
}

export function loadLayoutData(): LayoutData {
  const i18n = getI18n();
  const loadLocale = (locale: string): LocaleLayout => ({
    siteTitle: getConfig(locale).site.title,
    menu: loadMenu(locale),
    footer: loadFooter(locale),
    messages: hasOwnMessages(locale) ? loadMessages(locale) : undefined,
  });

  return {
    i18n,
    theme: getThemeSettings(getConfig().theme),
    favicon: getConfig().site.favicon,
    onePage: isOnePage(),
    byLocale: Object.fromEntries(i18n.locales.map((locale) => [locale, loadLocale(locale)])),
  };
}

/** A page with its blocks, or null if its file is missing or says nothing about what to show. */
/** On the home page, the names of sections that other pages have already taken are given. */
function loadPage(slug: string, locale: string, takenIds?: Set<string>): PageContent | null {
  const config = getPageConfig<BasePageConfig>(slug, locale);
  if (!config || !isPageConfig(config)) return null;

  return {
    id: slug,
    // The home page has the name of its owner instead
    ...(slug !== HOME && { title: textOf(config.title), description: textsOf(config.description).map((text) => renderMarkdown(text, { locale }))[0] }),
    blocks: loadBlocks(config, { page: slug, locale, anchors: !takenIds }, takenIds ?? new Set()),
  };
}

export function loadHomeData(): ByLocale<HomeData> {
  const { locales, defaultLocale } = getI18n();
  const onePage = isOnePage();

  const loadLocale = (locale: string): HomeData => {
    const slugs = getHomeSlugs(locale);
    const takenIds = new Set(onePage ? slugs : []);
    const pages = slugs.flatMap((slug) => loadPage(slug, locale, takenIds) ?? []);
    return { profile: loadProfile(locale), onePage, pages };
  };

  return { dataByLocale: Object.fromEntries(locales.map((locale) => [locale, loadLocale(locale)])), defaultLocale };
}

/** null means that the page has no usable content file, so visitors get the 404 page. */
export function loadSubPageData(slug: string): ByLocale<PageContent> | null {
  const { locales, defaultLocale } = getI18n();
  const pages = locales.flatMap((locale) => {
    const page = loadPage(slug, locale);
    return page ? [[locale, page] as const] : [];
  });

  return pages.length > 0 ? { dataByLocale: Object.fromEntries(pages), defaultLocale } : null;
}
