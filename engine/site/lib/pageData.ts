// Turns the files in content/ into the pages of the site, in one language at a time.
import { getThemeSettings, type ThemeSettings } from '@/lib/theme/settings';
import type { PageView } from '@/App';
import type { HomeData } from '@/components/home/HomePageClient';
import type { FooterData, MenuItem, PageContent } from '@/types/blocks';
import type { PageLanguage } from '@/types/i18n';
import type { BasePageConfig, SectionConfig } from '@/types/page';
import { isPageConfig, loadBlocks } from './blocks';
import { getConfig } from './config';
import { getPageConfig, getTomlContent } from './content';
import { getI18n, getLanguages, languagesOf } from './i18n/languages';
import type { LocaleMessages } from './i18n/messages';
import { resolveLinks, toIcon, toLinkAddress } from './links';
import { plainText, renderLines, renderMarkdown } from './markdown';
import { comesFrom, originAs, partOf, type HasOrigin } from './origin';
import { getBlogPages, getHomeSlugs, getPageSlugs, HOME, pageAddress, pageName } from './pages';
import { loadBlogHints } from './postPages';
import { loadProfile } from './profile';
import { siteAddress } from './siteAddress';
import { hasOwnMessages, loadMessages } from './text';
import { tablesOf, textOf, textsOf } from './values';

export interface LayoutData {
  language: PageLanguage;
  theme: ThemeSettings;
  favicon: string;
  /** All pages below each other on the home page */
  onePage: boolean;
  siteTitle: string;
  titleOrigin?: HasOrigin;
  menu: MenuItem[];
  footer: FooterData;
  /** Only if [text] changes some of them */
  messages?: LocaleMessages;
}

/** What link previews and search engines want to know about a post. */
export interface PageArticle {
  published?: string;
  authors: string[];
  tags: string[];
  /** Its cover, or else its first picture */
  image?: string;
  hasCover: boolean;
}

export interface PageMeta {
  title: string;
  description?: string;
  /** Title of the page alone, for link previews. The site's title if left out. */
  headline?: string;
  /** More <meta> tags, as names and contents */
  tags?: Array<[name: string, content: string]>;
  /** Day of the last change */
  modified?: string;
  article?: PageArticle;
  /** Search engines follow the links of the page, but do not list it */
  unlisted?: boolean;
}

/** A page in one language, with everything that generate() needs for it. */
export type SitePage = PageView & {
  /** Path inside the site, such as "/cv/". It is the same in all languages. */
  path: string;
  /** The languages in which the page is written. The others show one of these. */
  languages: string[];
  meta: PageMeta;
};

const isOnePage = () => Boolean(getConfig().features.enable_one_page_mode);

/** Whether there is an RSS feed. It needs the full address of the site. */
export const hasFeed = () => siteAddress(getConfig().site.url) !== undefined && getBlogPages().length > 0;

function loadMenu(locale: string): MenuItem[] {
  return getConfig(locale).navigation.filter(({ hidden }) => !hidden).map(({ title, type, target, href, icon }) => {
    const isPage = type === 'page';
    return {
      // Without a name, nobody would see the link
      title: textOf(title) ?? (isPage ? pageName(target, locale) : textOf(href)) ?? '',
      href: isPage ? pageAddress(target) : toLinkAddress(href) ?? '/',
      icon: toIcon(icon),
      page: isPage && isOnePage() ? target : undefined,
    };
  });
}

function loadFooter(locale: string): FooterData {
  const { footer: written, site } = getConfig(locale);
  const footer = written ?? {};
  const file = comesFrom('config.toml');
  const lastUpdated = textOf(site.last_updated);
  const today = new Date().toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });

  return {
    text: textsOf(footer.text).flatMap(renderLines),
    ...file,
    ...(written && originAs('settings', partOf(file, 'footer'))),
    links: resolveLinks(footer.links, partOf(file, 'footer', 'links')),
    ...(footer.show_date !== false && (lastUpdated ? { lastUpdated } : { madeOn: today })),
  };
}

function loadLanguage(locale: string): PageLanguage {
  const { persist, switcher } = getI18n();
  const all = getLanguages();
  if (all.length === 1) return { locale, all: [], pages: [], folders: [], switcher: false, persist: false };

  // In a link, "/简历" can also be written as "/%E7%AE%80%E5%8E%86"
  const pages = [...getPageSlugs(), ...(hasFeed() ? ['rss.xml'] : [])].flatMap((page) => [page, encodeURI(page)]);
  return { locale, all, pages: [...new Set(pages)], folders: [], switcher, persist };
}

export const loadLayoutData = (locale: string): LayoutData => ({
  language: loadLanguage(locale),
  theme: getThemeSettings(getConfig().theme),
  favicon: getConfig().site.favicon,
  onePage: isOnePage(),
  siteTitle: getConfig(locale).site.title,
  ...originAs('titleOrigin', comesFrom('config.toml', 'site', 'title')),
  menu: loadMenu(locale),
  footer: loadFooter(locale),
  messages: hasOwnMessages(locale) ? loadMessages(locale) : undefined,
});

/**
 * A page with its blocks, or null if its file is missing or says nothing about what to show.
 * On the home page, the names of sections that other pages have already taken are given.
 */
function loadPage(slug: string, locale: string, takenIds?: Set<string>): PageContent | null {
  const config = getPageConfig<BasePageConfig>(slug, locale);
  if (!config || !isPageConfig(config)) return null;

  return {
    id: slug,
    ...comesFrom(`${slug}.toml`),
    // The home page has the name of its owner instead
    ...(slug !== HOME && { title: textOf(config.title), description: textsOf(config.description).map((text) => renderMarkdown(text, { locale }))[0] }),
    blocks: loadBlocks(config, { page: slug, locale, anchors: !takenIds }, takenIds ?? new Set()),
  };
}

/** Names of the files that a page shows, its own first. */
function filesOf(slug: string, locale: string): string[] {
  const page = getTomlContent<Pick<SectionConfig, 'source'> & Pick<BasePageConfig, 'sections'>>(`${slug}.toml`, locale, { optional: true });
  const sources = [page, ...tablesOf<SectionConfig>(page?.sections)].flatMap((part) => textOf(part?.source) ?? []);
  return [`${slug}.toml`, ...sources];
}

export function loadHomePage(locale: string): SitePage {
  const onePage = isOnePage();
  const slugs = getHomeSlugs(locale);
  const takenIds = new Set(onePage ? slugs : []);
  const props: HomeData = { profile: loadProfile(locale), onePage, pages: slugs.flatMap((slug) => loadPage(slug, locale, takenIds) ?? []) };
  const { title, description } = getConfig(locale).site;

  return {
    path: '/',
    view: 'home',
    props,
    languages: languagesOf((language) => ['config.toml', ...getHomeSlugs(language).flatMap((slug) => filesOf(slug, language))]),
    meta: { title, description },
  };
}

/** A page of the menu. If it is missing in a language, visitors see it in another one, and if there is none, the 404 page. */
export function loadSubPage(slug: string, locale: string): SitePage {
  const { defaultLocale, locales } = getI18n();
  const path = `/${slug}/`;

  for (const candidate of new Set([locale, defaultLocale, ...locales])) {
    const props = loadPage(slug, candidate);
    if (!props) continue;

    const { description } = getPageConfig<BasePageConfig>(slug, candidate)!;
    const name = pageName(slug, candidate);
    return {
      path,
      view: 'page',
      props,
      languages: languagesOf((language) => filesOf(slug, language)),
      meta: { title: `${name} | ${getConfig(locale).site.title}`, headline: name, description: textsOf(description).map(plainText).join(' ') },
    };
  }

  return { path, ...loadNotFound(locale) };
}

export const loadNotFound = (locale: string) =>
  ({ view: 'not-found', props: { blogs: loadBlogHints(locale) }, languages: [], meta: { title: `404: ${loadMessages(locale).notFound.text}` } }) satisfies Omit<SitePage, 'path'>;
