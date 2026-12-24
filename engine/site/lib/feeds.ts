// Files for search engines and feed readers. They need the full address of the site, from [site] url.
import type { FeedItem } from './posts';

const escapeXml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // XML has no way to write these
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ''); // eslint-disable-line no-control-regex

/** Full address of a page, such as "/blog/hello". */
const pageUrl = (address: string, path: string) => address + encodeURI(path.replace(/^\/|\/$/g, '')).replace(/[?#]/g, encodeURIComponent) + (path.replace(/\//g, '') && '/');

export function drawFeed(address: string, { title, description, language }: { title: string; description?: string; language: string }, posts: FeedItem[]): string {
  const items = posts.map((post) => {
    const url = escapeXml(pageUrl(address, post.href));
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
    `<link>${escapeXml(address)}</link>`,
    `<description>${escapeXml(description || title)}</description>`,
    `<language>${escapeXml(language)}</language>`,
    `<atom:link href="${escapeXml(address)}rss.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    '</channel>',
    '</rss>\n',
  ].join('\n');
}

/** Lists all pages. The days of the last change are known for posts only. */
export function drawSitemap(address: string, paths: string[], modified: Map<string, string | undefined>): string {
  const urls = paths.map((path) => {
    const day = modified.get(path);
    return `<url><loc>${escapeXml(pageUrl(address, path))}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export const drawRobots = (address: string) => `User-agent: *\nAllow: /\n\nSitemap: ${address}sitemap.xml\n`;
