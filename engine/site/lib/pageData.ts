// Turns the files in content/ into the props of each page.
import { getConfig, type SiteConfig } from '@/lib/config';
import { getMarkdownContent, getBibtexContent, getTomlContent, getPageConfig } from '@/lib/content';
import { parseBibTeX } from '@/lib/bibtexParser';
import { loadPaperButtons } from '@/lib/paperButtons';
import { getRuntimeI18nConfig } from '@/lib/i18n/config';
import { getThemeSettings, type ThemeSettings } from '@/lib/theme/settings';
import type { HomePageLocaleData } from '@/components/home/HomePageClient';
import type { DynamicPageLocaleData } from '@/components/pages/DynamicPageClient';
import type { I18nRuntimeConfig } from '@/types/i18n';
import type { Publication } from '@/types/publication';
import type { BasePageConfig, PublicationPageConfig, TextPageConfig, CardPageConfig } from '@/types/page';

function getSiteLocales() {
  const config = getConfig();
  const runtimeI18n = getRuntimeI18nConfig(config.i18n);
  const targetLocales = runtimeI18n.enabled ? runtimeI18n.locales : [runtimeI18n.defaultLocale];

  return { config, runtimeI18n, targetLocales };
}

function buildLocalizedConfigMaps(
  locales: string[]
): {
  navigationByLocale: Record<string, SiteConfig['navigation']>;
  siteTitleByLocale: Record<string, string>;
  lastUpdatedByLocale: Record<string, string | undefined>;
} {
  const navigationByLocale: Record<string, SiteConfig['navigation']> = {};
  const siteTitleByLocale: Record<string, string> = {};
  const lastUpdatedByLocale: Record<string, string | undefined> = {};

  for (const locale of locales) {
    const localizedConfig = getConfig(locale);
    navigationByLocale[locale] = localizedConfig.navigation;
    siteTitleByLocale[locale] = localizedConfig.site.title;
    lastUpdatedByLocale[locale] = localizedConfig.site.last_updated;
  }

  return {
    navigationByLocale,
    siteTitleByLocale,
    lastUpdatedByLocale,
  };
}

export interface LayoutData {
  i18n: I18nRuntimeConfig;
  theme: ThemeSettings;
  favicon: string;
  navigation: {
    items: SiteConfig['navigation'];
    siteTitle: string;
    enableOnePageMode?: boolean;
    itemsByLocale: Record<string, SiteConfig['navigation']>;
    siteTitleByLocale: Record<string, string>;
  };
  footer: {
    lastUpdated?: string;
    lastUpdatedByLocale: Record<string, string | undefined>;
  };
}

export function loadLayoutData(): LayoutData {
  const { config, runtimeI18n, targetLocales } = getSiteLocales();
  const { navigationByLocale, siteTitleByLocale, lastUpdatedByLocale } = buildLocalizedConfigMaps(targetLocales);

  return {
    i18n: runtimeI18n,
    theme: getThemeSettings(config.theme),
    favicon: config.site.favicon,
    navigation: {
      items: config.navigation,
      siteTitle: config.site.title,
      enableOnePageMode: config.features.enable_one_page_mode,
      itemsByLocale: navigationByLocale,
      siteTitleByLocale,
    },
    footer: {
      lastUpdated: config.site.last_updated,
      lastUpdatedByLocale,
    },
  };
}

interface SectionConfig {
  id: string;
  type: 'markdown' | 'publications' | 'list';
  title?: string;
  source?: string;
  filter?: string;
  limit?: number;
  content?: string;
  publications?: Publication[];
  items?: NewsItem[];
}

interface NewsItem {
  date: string;
  content: string;
}

type PageData =
  | { type: 'about'; id: string; sections: SectionConfig[] }
  | { type: 'publication'; id: string; config: PublicationPageConfig; publications: Publication[] }
  | { type: 'text'; id: string; config: TextPageConfig; content: string }
  | { type: 'card'; id: string; config: CardPageConfig };

function isPaperPage(slug: string): boolean {
  return getTomlContent<BasePageConfig>(`${slug}.toml`, undefined, { optional: true })?.type === 'publication';
}

/** Buttons that one page defines work for all papers of the site, but each page can have its own text and icon for them. */
function loadPapers(source: string, locale?: string, page?: string): Publication[] {
  const otherPages = getPageSlugs().filter((slug) => slug !== page && isPaperPage(slug));
  const buttons = loadPaperButtons(page ? [...otherPages, page] : otherPages, locale);

  return parseBibTeX(getBibtexContent(source, locale), buttons, locale);
}

function processSections(sections: SectionConfig[], locale?: string): SectionConfig[] {
  return sections.map((section: SectionConfig) => {
    switch (section.type) {
      case 'markdown':
        return {
          ...section,
          content: section.source ? getMarkdownContent(section.source, locale) : '',
        };
      case 'publications': {
        const allPubs = loadPapers('publications.bib', locale);
        const filteredPubs = section.filter === 'selected'
          ? allPubs.filter((p) => p.selected)
          : allPubs;
        return {
          ...section,
          publications: filteredPubs.slice(0, section.limit || 5),
        };
      }
      case 'list': {
        const newsData = section.source ? getTomlContent<{ news: NewsItem[] }>(section.source, locale) : null;
        return {
          ...section,
          items: newsData?.news || [],
        };
      }
      default:
        return section;
    }
  });
}

function loadPageDataForLocale(locale: string | undefined): HomePageLocaleData {
  const localeConfig = getConfig(locale);
  const enableOnePageMode = localeConfig.features.enable_one_page_mode;

  const aboutConfig = getPageConfig<{ profile?: { research_interests?: string[] }; sections?: SectionConfig[] }>('about', locale);
  const researchInterests = aboutConfig?.profile?.research_interests;

  let pagesToShow: PageData[] = [];

  if (enableOnePageMode) {
    pagesToShow = localeConfig.navigation
      .filter((item) => item.type === 'page')
      .map((item) => {
        const rawConfig = getPageConfig(item.target, locale);
        if (!rawConfig) return null;

        const pageConfig = rawConfig as BasePageConfig;

        if (pageConfig.type === 'about' || 'sections' in (rawConfig as object)) {
          return {
            type: 'about',
            id: item.target,
            sections: processSections((rawConfig as { sections: SectionConfig[] }).sections || [], locale),
          } as PageData;
        }

        if (pageConfig.type === 'publication') {
          const pubConfig = pageConfig as PublicationPageConfig;
          return {
            type: 'publication',
            id: item.target,
            config: pubConfig,
            publications: loadPapers(pubConfig.source, locale, item.target),
          } as PageData;
        }

        if (pageConfig.type === 'text') {
          const textConfig = pageConfig as TextPageConfig;
          return {
            type: 'text',
            id: item.target,
            config: textConfig,
            content: getMarkdownContent(textConfig.source, locale),
          } as PageData;
        }

        if (pageConfig.type === 'card') {
          return {
            type: 'card',
            id: item.target,
            config: pageConfig as CardPageConfig,
          } as PageData;
        }

        return null;
      })
      .filter((item): item is PageData => item !== null);
  } else if (aboutConfig) {
    pagesToShow = [{
      type: 'about',
      id: 'about',
      sections: processSections(aboutConfig.sections || [], locale),
    }];
  }

  return {
    author: localeConfig.author,
    social: localeConfig.social,
    features: localeConfig.features,
    enableOnePageMode,
    researchInterests,
    pagesToShow,
  };
}

export function loadHomeData(): { dataByLocale: Record<string, HomePageLocaleData>; defaultLocale: string } {
  const { runtimeI18n, targetLocales } = getSiteLocales();
  const dataByLocale: Record<string, HomePageLocaleData> = {};

  for (const locale of targetLocales) {
    dataByLocale[locale] = loadPageDataForLocale(locale);
  }

  if (!dataByLocale[runtimeI18n.defaultLocale]) {
    dataByLocale[runtimeI18n.defaultLocale] = loadPageDataForLocale(undefined);
  }

  return { dataByLocale, defaultLocale: runtimeI18n.defaultLocale };
}

function loadDynamicPageData(slug: string, locale?: string): DynamicPageLocaleData | null {
  const pageConfig = getPageConfig(slug, locale) as BasePageConfig | null;

  if (!pageConfig) {
    return null;
  }

  if (pageConfig.type === 'publication') {
    const pubConfig = pageConfig as PublicationPageConfig;
    return {
      type: 'publication',
      config: pubConfig,
      publications: loadPapers(pubConfig.source, locale, slug),
    };
  }

  if (pageConfig.type === 'text') {
    const textConfig = pageConfig as TextPageConfig;
    const content = getMarkdownContent(textConfig.source, locale);
    return {
      type: 'text',
      config: textConfig,
      content,
    };
  }

  if (pageConfig.type === 'card') {
    return {
      type: 'card',
      config: pageConfig as CardPageConfig,
    };
  }

  return null;
}

export function getPageSlugs(): string[] {
  return getConfig()
    .navigation.filter((nav) => nav.type === 'page' && nav.target !== 'about')
    .map((nav) => nav.target);
}

// null means that the page has no usable content file, so visitors get the 404 page.
export function loadSubPageData(slug: string): { dataByLocale: Record<string, DynamicPageLocaleData>; defaultLocale: string } | null {
  const { runtimeI18n, targetLocales } = getSiteLocales();
  const dataByLocale: Record<string, DynamicPageLocaleData> = {};

  for (const locale of targetLocales) {
    const localizedData = loadDynamicPageData(slug, locale);
    if (localizedData) {
      dataByLocale[locale] = localizedData;
    }
  }

  const defaultData = loadDynamicPageData(slug);
  if (defaultData) {
    dataByLocale[runtimeI18n.defaultLocale] = dataByLocale[runtimeI18n.defaultLocale] || defaultData;
  }

  if (Object.keys(dataByLocale).length === 0) {
    return null;
  }

  return { dataByLocale, defaultLocale: runtimeI18n.defaultLocale };
}
