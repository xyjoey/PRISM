import { parse } from 'smol-toml';
import type { BadgeConfig } from '@/types/badge';
import type { ThemeConfig } from '@/lib/theme/css';
import type { I18nConfig } from '@/types/i18n';
import type { LinkConfig } from '@/types/page';
import { readFile } from './files';
import { getRuntimeI18nConfig } from './i18n/config';
import type { LocaleMessages } from './i18n/messages';

type Partly<T> = { [Key in keyof T]?: T[Key] extends string ? string : Partly<T[Key]> };

/** A link under the photo. Without an address, it shows its detail. */
export interface ProfileLinkConfig extends Partial<LinkConfig> {
  detail?: string;
}

export interface SiteConfig {
  site: {
    title: string;
    description: string;
    favicon: string;
    url?: string;
    last_updated?: string;
  };
  author: {
    name: string;
    aliases?: string[];
    title: string;
    institution: string;
    avatar: string;
    avatar_shape?: 'rounded' | 'circle' | 'square';
    avatar_position?: string;
    avatar_link?: string;
  };
  /** The other fields are links, see socialLinks.ts */
  social: {
    email?: string;
    location?: string;
    location_url?: string;
    location_details?: string[];
    [key: string]: string | string[] | undefined;
  };
  links?: ProfileLinkConfig[];
  features: {
    enable_likes?: boolean;
    enable_one_page_mode?: boolean;
  };
  navigation: Array<{
    title: string;
    type: 'section' | 'page' | 'link';
    target: string;
    href: string;
    icon?: string;
    hidden?: boolean;
  }>;
  footer?: {
    text?: string;
    links?: LinkConfig[];
    show_date?: boolean;
  };
  /** Own words for the texts of the interface */
  text?: Partly<LocaleMessages>;
  /** Own HTML for the head of every page */
  head?: {
    html?: string;
  };
  i18n?: I18nConfig;
  theme?: ThemeConfig;
  badges?: BadgeConfig[];
}

const DEFAULT_CONTENT_DIR = 'content';

function normalizeLocale(locale: string): string {
  return locale.trim().replace('_', '-').toLowerCase();
}

function readConfig(path: string): Partial<SiteConfig> | null {
  const text = readFile(path);
  return text === undefined ? null : (parse(text) as unknown as Partial<SiteConfig>);
}

function mergeConfig(base: SiteConfig, localized: Partial<SiteConfig> | null, locale: string): SiteConfig {
  // Words are only right in their own language
  const isDefault = locale === getRuntimeI18nConfig(base.i18n).defaultLocale;
  const text = localized?.text ?? (isDefault ? base.text : undefined);
  if (!localized) return { ...base, text };

  return {
    ...base,
    site: {
      ...base.site,
      ...(localized.site || {}),
    },
    author: {
      ...base.author,
      ...(localized.author || {}),
    },
    social: {
      ...base.social,
      ...(localized.social || {}),
    },
    links: localized.links || base.links,
    navigation: localized.navigation || base.navigation,
    footer: {
      ...base.footer,
      ...(localized.footer || {}),
    },
    text,
  };
}

function getDefaultConfig(): SiteConfig {
  const parsed = readConfig(`${DEFAULT_CONTENT_DIR}/config.toml`);

  if (!parsed) {
    throw new Error('Failed to load content/config.toml');
  }

  return { social: {}, features: {}, ...parsed } as SiteConfig;
}

export function getConfig(locale?: string): SiteConfig {
  try {
    const baseConfig = getDefaultConfig();

    if (!locale) {
      return baseConfig;
    }

    const normalizedLocale = normalizeLocale(locale);
    const localizedConfig = readConfig(`${DEFAULT_CONTENT_DIR}_${normalizedLocale}/config.toml`);

    return mergeConfig(baseConfig, localizedConfig, normalizedLocale);
  } catch (error) {
    console.error('Error loading config:', error);
    throw new Error('Failed to load configuration');
  }
}
