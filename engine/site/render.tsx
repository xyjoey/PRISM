// Content files in, website files out. Runs in Node and in browsers.
import { renderToString } from 'react-dom/server.edge';
import { ARRIVAL_KEY, buildFirstVisitScript, buildThemeBootstrapScript, noteArrival, watchMenuBar } from '@/lib/bootstrapScripts';
import { getConfig, type SiteConfig } from '@/lib/config';
import { getI18n, getLanguages, originalOf } from '@/lib/i18n/languages';
import { articleTags, structuredData, type MetaTag } from '@/lib/articleTags';
import { hasFeed, loadHomePage, loadLayoutData, loadNotFound, loadSubPage, type PageMeta, type SitePage } from '@/lib/pageData';
import { loadPaperPages } from '@/lib/paperPages';
import { getBlogPages, getPageSlugs } from '@/lib/pages';
import { plainText } from '@/lib/markdown';
import { setPictures, type Picture } from '@/lib/pictures';
import { loadMessages } from '@/lib/text';
import { textsOf } from '@/lib/values';
import { CUSTOM_CSS, themeCss } from '@/lib/theme/css';
import { loadCustomCss, versionOf } from '@/lib/theme/customCss';
import { startWarnings } from '@/lib/warnOnce';
import App, { type PageData } from './App';
import { drawFeed, drawFeedCss, drawRobots, drawSitemap, FEED_CSS, pageUrl, type SitemapEntry } from '@/lib/feeds';
import { readFile, setFiles } from '@/lib/files';
import { loadPosts } from '@/lib/postPages';
import { setShowDrafts } from '@/lib/posts';
import { setMarked } from '@/lib/origin';
import { setSectionNotices } from '@/lib/sectionNotice';
import { siteAddress } from '@/lib/siteAddress';
import { PAGE_ADDRESS, SITE_ROOT } from '@/lib/siteRoot';
import { isBelowPage, placeHtml, toRelative } from './page-context';
import { PLACES_SCRIPT } from './place';

/** Script and style files of the built engine, as paths from the site root. */
export interface Assets {
  scripts: string[];
  styles: string[];
  /** Styles that only pages with formulas need */
  math?: string[];
}

export interface GenerateOptions {
  /** Folder that the site is served from, such as "/my-repo/". The 404 page needs it, all others work anywhere. */
  base?: string;
  /** Called once for each mistake in the content that a page has to work around. The warnings are printed if left out. */
  onWarning?: (message: string) => void;
  /** Show posts that are not finished yet, for the preview */
  drafts?: boolean;
  /** Say of each part of a page which field of which file it shows, for a preview that can be clicked */
  marks?: boolean;
  /** What is wrong with components in custom/sections/, by their names. The preview shows it in their place. */
  problems?: Record<string, string>;
  /** Sizes of the pictures in public/, by their paths there. Without them, the text jumps while pictures load. */
  pictures?: Record<string, Picture>;
}

/** Tells which component in custom/sections/ was being drawn when generate() threw an error. */
export { takeUnfinished } from '@/lib/sectionNotice';

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inlineJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

// Without the final slash, relative links would point one level too high
const addSlashScript = `if(!/\\/$|\\.html?$/.test(location.pathname))history.replaceState(null,'',location.pathname+'/'+location.search+location.hash)`;

/** "zh_CN" for "zh", as link previews want it. Nothing for a code that no language has. */
function openGraphLocale(locale: string): string | undefined {
  try {
    const { language, region } = new Intl.Locale(locale).maximize();
    return region && `${language}_${region}`;
  } catch {
    return undefined;
  }
}

function metaTags(config: SiteConfig, meta: PageMeta, locale: string, more: MetaTag[]): string {
  const { site, author } = config;
  const shareTitle = meta.headline || site.title;
  const shareDescription = meta.description || site.description;
  const tags: MetaTag[] = [
    ['name', 'description', meta.description],
    ['name', 'author', author.name],
    ['name', 'keywords', [author.name, 'PhD', 'Research', textsOf(author.institution).flatMap((text) => text.trim().split('\n')).map(plainText).join(', ')].join(',')],
    ['name', 'creator', author.name],
    ['name', 'publisher', author.name],
    ['property', 'og:title', shareTitle],
    ['property', 'og:description', shareDescription],
    ['property', 'og:site_name', site.title || author.name],
    ['property', 'og:locale', openGraphLocale(locale)],
    ['name', 'twitter:title', shareTitle],
    ['name', 'twitter:description', shareDescription],
    ...more,
    ...(meta.tags ?? []).map(([name, content]): MetaTag => ['name', name, content]),
  ];

  return tags
    .filter(([, , content]) => content)
    .map(([kind, name, content]) => `<meta ${kind}="${name}" content="${escapeHtml(content!)}"/>`)
    .join('');
}

/** Turns addresses that a text on a page starts with "./" into those from the site root. */
const fromRootOf = (path: string, text: string) =>
  text.replace(PAGE_ADDRESS, (_, address) => SITE_ROOT + new URL(address, `https://site.invalid${path}`).pathname.slice(1));

/** Finishes the addresses in the data of a page, now that it is known where the page is and which others there are. */
function finishAddresses(page: PageData, base: string, places: Set<string>): PageData {
  const json = fromRootOf(page.path, JSON.stringify(page));
  // Authors may write the folder of the site in front of these pictures. Without it, pages work in every folder.
  const finished: PageData = JSON.parse(json, (key, value) =>
    (key === 'avatar' || key === 'favicon') && value.startsWith?.(base) ? value.slice(base.length - 1) : value,
  );

  // In all the data, "/publications/demo/" looks like the page of a paper, but it can be a folder in public/
  const { language } = finished.layout;
  const linked = [...json.matchAll(/["'\uE000]\/?([^"'\uE000?#\\/]+\/[^"'\uE000?#\\]+)/g)].map(([, address]) => address.replace(/\/$/, ''));
  language.folders = [...new Set(linked)].filter((place) => isBelowPage(place, language.pages) && !places.has(place));
  return finished;
}

export function generate(files: Record<string, string>, assets: Assets, { base = '/', drafts = false, marks = false, problems, pictures, onWarning }: GenerateOptions = {}): Record<string, string> {
  setFiles(files);
  setPictures(pictures);
  setShowDrafts(drafts);
  setMarked(marks);
  setSectionNotices(drafts, problems);
  startWarnings(onWarning);

  const config = getConfig();
  const pages: Record<string, string> = {};
  const customCss = loadCustomCss(config.theme);
  const ownStyles = customCss === undefined ? [] : [`${CUSTOM_CSS}?v=${versionOf(customCss)}`];
  const ownHead = [config.head?.html, readFile('content/head.html')].filter((html) => typeof html === 'string').join('\n');
  const address = siteAddress(config.site.url);
  const blogs = getBlogPages();
  const languages = getLanguages();
  const sitemap: SitemapEntry[] = [];

  /** Full addresses of a page in the languages in which it is written */
  const translationsOf = (path: string, written: string[]): Array<[locale: string, url: string]> =>
    languages.filter(({ locale }) => written.includes(locale)).map(({ locale, folder }) => [locale, pageUrl(address!, folder + path.slice(1))]);

  /** Tells search engines where the same page is in other languages. A page that is not translated names its original. */
  const languageLinks = (path: string, written: string[], language: string): string => {
    if (!address || languages.length === 1) return '';
    const urls = new Map(translationsOf(path, written));
    const original = urls.get(originalOf(written))!;
    const alternates = urls.has(language) && urls.size > 1 ? [...urls, ['x-default', original]] : [];
    return [
      `<link rel="canonical" href="${escapeHtml(urls.get(language) ?? original)}"/>`,
      ...alternates.map(([locale, url]) => `<link rel="alternate" hreflang="${escapeHtml(locale)}" href="${escapeHtml(url)}"/>`),
    ].join('');
  };

  /** Address of a page for link previews. One that is not translated has that of its original. */
  const mainUrl = (path: string, written: string[], language: string) => {
    const urls = new Map(address ? translationsOf(path, written) : []);
    return urls.get(language) ?? urls.get(originalOf(written));
  };

  for (const { locale, folder } of languages) {
    const settings = getConfig(locale);
    const layout = loadLayoutData(locale);
    const htmlClass = layout.theme.mode === 'dark' ? 'dark' : '';

    const { pages: postPages, feed, searches } = loadPosts(locale);
    const slugs = getPageSlugs().filter((slug) => !blogs.includes(slug));
    const sitePages = [loadHomePage(locale), ...slugs.map((slug) => loadSubPage(slug, locale)), ...loadPaperPages(locale), ...postPages];
    // Links have letters such as "é" as they are, or encoded
    const places = new Set(sitePages.flatMap(({ path }) => [path.slice(1, -1), encodeURI(path.slice(1, -1))]));

    const drawPage = ({ meta, languages: written, ...view }: SitePage, root: string): string => {
      const page = finishAddresses({ ...view, root, layout }, base, places);
      const data = inlineJson(page);
      const styles = [...assets.styles, ...(/class=\\"katex/.test(data) ? assets.math ?? [] : []), ...ownStyles];
      const url = (file: string) => escapeHtml(toRelative(root, `/${file}`));
      // React puts <link rel="preload"> for images in front of the markup
      const [, preloads, body] = renderToString(<App page={page} />).match(/^((?:<link [^>]*>)*)([\s\S]*)$/)!;
      const { favicon } = page.layout;
      const icon = favicon ? ` href="${escapeHtml(toRelative(root, favicon))}"` : '';
      const place = { address, base, url: mainUrl(page.path, written, locale) };
      const isEntry = page.path === '/' && folder === '' && languages.length > 1;

      return [
        `<!DOCTYPE html><html lang="${escapeHtml(locale)}" class="${htmlClass}"><head>`,
        '<meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>',
        root.startsWith('/') ? '' : `<script>${addSlashScript}</script>`,
        isEntry ? `<script>${buildFirstVisitScript(getI18n())}</script>` : '',
        `<script>${buildThemeBootstrapScript(layout.theme)}</script>`,
        meta.title ? `<title>${escapeHtml(meta.title)}</title>` : '',
        `<link rel="icon"${icon} type="image/svg+xml"/>`,
        page.view === 'not-found' ? '<meta name="robots" content="noindex"/>' : metaTags(settings, meta, locale, articleTags(meta, settings, place)) + languageLinks(page.path, written, locale) + structuredData(meta, settings, locale, place),
        icon ? `<link rel="icon"${icon}/>` : '',
        `<style id="prism-theme">${themeCss(config.theme)}</style>`,
        hasFeed() ? `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(settings.site.title)}" href="${url(`${folder}rss.xml`)}"/>` : '',
        ...styles.map((file) => `<link rel="stylesheet" href="${url(file)}"/>`),
        preloads,
        ...assets.scripts.map((file) => `<script type="module" src="${url(file)}"></script>`),
        ownHead,
        // Below the styles, because it measures the page
        `</head><body class="font-sans antialiased"><script>${PLACES_SCRIPT};(${noteArrival})(${JSON.stringify(root)},'${ARRIVAL_KEY}');(${watchMenuBar})()</script><div id="root">${body}</div>`,
        `<script id="prism-data" type="application/json">${data}</script></body></html>`,
      ].join('');
    };

    for (const page of sitePages) {
      const file = `${folder}${page.path.slice(1)}index.html`;
      pages[file] = drawPage(page, '../'.repeat(file.split('/').length - 1) || './');
      if (address && page.languages.includes(locale) && !page.meta.unlisted) {
        const translations = translationsOf(page.path, page.languages);
        sitemap.push({ url: new Map(translations).get(locale)!, modified: page.meta.modified, translations: translations.length > 1 ? translations : [] });
      }
    }

    for (const { file, posts } of searches) pages[file] = inlineJson(posts);

    // Most hosts show the file in the main folder for all unknown addresses. The script of the page then gets the one for the language.
    pages[`${folder}404.html`] = drawPage({ path: '/404.html', ...loadNotFound(locale) }, base);
    if (address && hasFeed()) {
      const { title, description } = settings.site;
      const finishHtml = (html: string, path: string) => placeHtml({ path, root: address, language: layout.language }, fromRootOf(path, html));
      pages[`${folder}rss.xml`] = drawFeed({ title, description, language: locale, address, home: address + folder, finishHtml }, feed);
      pages[`${folder}${FEED_CSS}`] = drawFeedCss(loadMessages(locale).blog.feedHint);
    }
  }

  pages['404/index.html'] = pages['404.html'];
  if (address) {
    pages['sitemap.xml'] = drawSitemap(sitemap);
    // Search engines look for it at the top of a domain only
    if (new URL(address).pathname === '/') pages['robots.txt'] = drawRobots(address);
  }
  if (customCss !== undefined) pages[CUSTOM_CSS] = customCss;

  return pages;
}
