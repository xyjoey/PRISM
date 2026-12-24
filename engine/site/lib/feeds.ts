// Files for search engines and feed readers. They need the full address of the site, from [site] url.
import type { FeedItem } from './posts';

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // XML has no way to write these
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''); // eslint-disable-line no-control-regex

/** Full address of a page, such as "/blog/hello". */
export const pageUrl = (address: string, path: string) => address + encodeURI(path.replace(/^\/|\/$/g, '')).replace(/[?#]/g, encodeURIComponent) + (path.replace(/\//g, '') && '/');

interface FeedSettings {
  title: string;
  description?: string;
  language: string;
  /** Full address of the home page in this language */
  home: string;
}

export function drawFeed({ title, description, language, home }: FeedSettings, posts: FeedItem[]): string {
  const items = posts.map((post) => {
    const url = escapeXml(pageUrl(home, post.href));
    return [
      '<item>',
      `<title>${escapeXml(post.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      post.date ? `<pubDate>${new Date(post.date).toUTCString()}</pubDate>` : '',
      `<description>${escapeXml(post.summary)}</description>`,
      ...post.tags.map((tag) => `<category>${escapeXml(tag)}</category>`),
      '</item>',
    ].filter(Boolean).join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${escapeXml(title)}</title>`,
    `<link>${escapeXml(home)}</link>`,
    `<description>${escapeXml(description || title)}</description>`,
    `<language>${escapeXml(language)}</language>`,
    `<atom:link href="${escapeXml(home)}rss.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    '</channel>',
    '</rss>\n',
  ].join('\n');
}

export interface SitemapEntry {
  url: string;
  /** Known for posts only */
  modified?: string;
  /** The page in each language, this one included. Empty if there is only one. */
  translations: Array<[locale: string, url: string]>;
}

export function drawSitemap(entries: SitemapEntry[]): string {
  const urls = entries.map(({ url, modified, translations }) => [
    `<url><loc>${escapeXml(url)}</loc>`,
    modified ? `<lastmod>${modified}</lastmod>` : '',
    ...translations.map(([locale, address]) => `<xhtml:link rel="alternate" hreflang="${escapeXml(locale)}" href="${escapeXml(address)}"/>`),
    '</url>',
  ].join(''));
  const xhtml = entries.some(({ translations }) => translations.length > 0) ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : '';

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${xhtml}>\n${urls.join('\n')}\n</urlset>\n`;
}

export const drawRobots = (address: string) => `User-agent: *\nAllow: /\n\nSitemap: ${address}sitemap.xml\n`;
