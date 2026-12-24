// Files for search engines and feed readers. They need the full address of the site, from [site] url.
import type { FeedItem } from './postPages';

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // XML has no way to write these
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''); // eslint-disable-line no-control-regex

/** Full address of a page, such as "/blog/hello". */
export const pageUrl = (address: string, path: string) => address + encodeURI(path.replace(/^\/|\/$/g, '')).replace(/[?#]/g, encodeURIComponent) + (path.replace(/\//g, '') && '/');

/** Full address of a picture or file, which can be on another site. */
export const fileUrl = (address: string, file: string) => (/^https?:/i.test(file) ? file : address + encodeURI(decodeURI(file.replace(/^\//, ''))));

/** Takes out what is drawn for the eye beside the MathML of a formula, because feed readers have no styles for it. */
function withoutDrawnFormulas(html: string): string {
  const [first, ...others] = html.split('<span class="katex-html"');
  return first + others.map((part) => {
    let depth = 1;
    for (const { 0: tag, index } of part.matchAll(/<\/?span\b/g)) {
      depth += tag === '<span' ? 1 : -1;
      if (depth === 0) return part.slice(index + '</span>'.length);
    }
    return '';
  }).join('');
}

/** The text of a post for feed readers. Its addresses are full ones already, apart from those of its own headings and footnotes. */
const toFeedHtml = (html: string, url: string) =>
  withoutDrawnFormulas(html).replace(/<a [^>]*class="heading-link"[^>]*><\/a>/g, '')
    // Code in the text can have the same words
    .replace(/<[a-z](?:"[^"]*"|[^">])*>/g, (tag) => tag.replace(/ href="#/, ` href="${url}#`).replace(/ (?:loading|decoding|tabindex)="[^"]*"/g, ''));

const inCdata = (html: string) => `<![CDATA[${html.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`; // eslint-disable-line no-control-regex

/** Browsers show the feed with these styles, next to it in the same folder. */
export const FEED_CSS = 'rss.css';

/** Turns the feed into a page that says what it is for. */
export const drawFeedCss = (hint: string) => `:root { color-scheme: light dark; background: Canvas; color: CanvasText; font: 1rem/1.6 system-ui, sans-serif; }
channel { display: block; max-width: 40rem; margin: 0 auto; padding: 3rem 1.5rem; }
channel::before { content: ${JSON.stringify(hint)}; display: block; margin-bottom: 2.5rem; padding: 0.75rem 1rem; border: 1px solid color-mix(in srgb, currentColor 25%, transparent); }
channel > * { display: none; }
channel > title { display: block; font-size: 1.75rem; font-weight: 700; line-height: 1.3; }
channel > description { display: block; margin-bottom: 2rem; }
item { display: block; padding: 1.25rem 0; border-top: 1px solid color-mix(in srgb, currentColor 15%, transparent); }
item > * { display: none; }
item > title { display: block; font-weight: 600; }
item > link, item > description { display: block; font-size: 0.875rem; overflow-wrap: anywhere; }
`;

interface FeedSettings {
  title: string;
  description?: string;
  language: string;
  /** Full address of the website */
  address: string;
  /** Full address of the home page in this language */
  home: string;
  /** Finishes the addresses in the HTML of a page */
  finishHtml: (html: string, path: string) => string;
}

export function drawFeed({ title, description, language, address, home, finishHtml }: FeedSettings, posts: FeedItem[]): string {
  const items = posts.map((post) => {
    const url = escapeXml(pageUrl(home, post.href));
    return [
      '<item>',
      `<title>${escapeXml(post.title)}</title>`,
      `<link>${url}</link>`,
      `<guid isPermaLink="true">${url}</guid>`,
      post.date ? `<pubDate>${new Date(post.date).toUTCString()}</pubDate>` : '',
      post.updated ? `<atom:updated>${new Date(post.updated).toISOString()}</atom:updated>` : '',
      ...post.authors.map((name) => `<dc:creator>${escapeXml(name)}</dc:creator>`),
      post.summary ? `<description>${escapeXml(post.summary)}</description>` : '',
      post.image ? `<media:content url="${escapeXml(fileUrl(address, post.image))}" medium="image"/>` : '',
      ...post.tags.map((tag) => `<category>${escapeXml(tag)}</category>`),
      post.html ? `<content:encoded>${inCdata(toFeedHtml(finishHtml(post.html, `${post.href}/`), url))}</content:encoded>` : '',
      '</item>',
    ].filter(Boolean).join('\n');
  });
  const lastChange = posts.flatMap(({ date, updated }) => updated ?? date ?? []).sort().at(-1);

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<?xml-stylesheet type="text/css" href="${FEED_CSS}"?>`,
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    '<channel>',
    `<title>${escapeXml(title)}</title>`,
    `<link>${escapeXml(home)}</link>`,
    `<description>${escapeXml(description || title)}</description>`,
    `<language>${escapeXml(language)}</language>`,
    ...(lastChange ? [`<lastBuildDate>${new Date(lastChange).toUTCString()}</lastBuildDate>`] : []),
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
