// Content files in, website files out. Runs in Node and in browsers.
import { renderToString } from 'react-dom/server.edge';
import { buildLocaleBootstrapScript, buildThemeBootstrapScript } from '@/lib/bootstrapScripts';
import { getConfig, type SiteConfig } from '@/lib/config';
import { getPageConfig } from '@/lib/content';
import { loadHomeData, loadLayoutData, loadSubPageData } from '@/lib/pageData';
import { loadPaperPages } from '@/lib/paperPages';
import { getBlogPages, getPageSlugs } from '@/lib/pages';
import { plainText } from '@/lib/markdown';
import { textsOf } from '@/lib/values';
import { CUSTOM_CSS, themeCss } from '@/lib/theme/css';
import { loadCustomCss, versionOf } from '@/lib/theme/customCss';
import { startWarnings } from '@/lib/warnOnce';
import type { BasePageConfig } from '@/types/page';
import App, { type PageData, type PageView } from './App';
import { drawFeed, drawRobots, drawSitemap } from '@/lib/feeds';
import { readFile, setFiles } from '@/lib/files';
import { loadPosts, setShowDrafts } from '@/lib/posts';
import { siteAddress } from '@/lib/siteAddress';
import { toRelative } from './page-context';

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
}

interface PageMeta {
  title: string;
  description?: string;
  /** Title of the one thing that the page is about, for link previews. The site's title if left out. */
  headline?: string;
  /** More <meta> tags, as names and contents */
  tags?: Array<[name: string, content: string]>;
  /** Say nothing else about the page in <head>. */
  titleOnly?: boolean;
}

const NOT_FOUND_TITLE = '404: This page could not be found.';

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inlineJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

// Without the final slash, relative links would point one level too high
const addSlashScript = `if(!/\\/$|\\.html?$/.test(location.pathname))history.replaceState(null,'',location.pathname+'/'+location.search+location.hash)`;

function metaTags(config: SiteConfig, meta: PageMeta, openGraphLocale: string): string {
  const { site, author } = config;
  const shareTitle = meta.headline ?? (site.title || meta.title);
  const shareDescription = meta.headline ? meta.description : site.description || meta.description;
  const tags: Array<['name' | 'property', string, string | undefined]> = [
    ['name', 'description', meta.description],
    ['name', 'author', author.name],
    ['name', 'keywords', [author.name, 'PhD', 'Research', textsOf(author.institution).flatMap((text) => text.trim().split('\n')).map(plainText).join(', ')].join(',')],
    ['name', 'creator', author.name],
    ['name', 'publisher', author.name],
    ['property', 'og:title', shareTitle],
    ['property', 'og:description', shareDescription],
    ['property', 'og:site_name', `${author.name}'s Academic Website`],
    ['property', 'og:locale', openGraphLocale],
    ['property', 'og:type', 'website'],
    ['name', 'twitter:card', 'summary'],
    ['name', 'twitter:title', shareTitle],
    ['name', 'twitter:description', shareDescription],
    ...(meta.tags ?? []).map(([name, content]): ['name', string, string] => ['name', name, content]),
  ];

  return tags
    .filter(([, , content]) => content)
    .map(([kind, name, content]) => `<meta ${kind}="${name}" content="${escapeHtml(content!)}"/>`)
    .join('');
}

/** Authors may write the folder of the site in front of these pictures. Without it, pages work in every folder. */
function withoutBase(page: PageData, base: string): PageData {
  return JSON.parse(JSON.stringify(page), (key, value) =>
    (key === 'avatar' || key === 'favicon') && value.startsWith?.(base) ? value.slice(base.length - 1) : value,
  );
}

export function generate(files: Record<string, string>, assets: Assets, { base = '/', drafts = false, onWarning }: GenerateOptions = {}): Record<string, string> {
  setFiles(files);
  setShowDrafts(drafts);
  startWarnings(onWarning);

  const config = getConfig();
  const layout = loadLayoutData();
  const { defaultLocale } = layout.i18n;
  const pages: Record<string, string> = {};
  const customCss = loadCustomCss(config.theme);
  const ownStyles = customCss === undefined ? [] : [`${CUSTOM_CSS}?v=${versionOf(customCss)}`];
  const htmlClass = layout.theme.mode === 'dark' ? 'scroll-smooth dark' : 'scroll-smooth';
  const ownHead = [config.head?.html, readFile('content/head.html')].filter((html) => typeof html === 'string').join('\n');
  const address = siteAddress(config.site.url);
  const blogs = getBlogPages();
  const hasFeed = address !== undefined && blogs.length > 0;

  const renderPage = (view: PageView, path: string, root: string, meta: PageMeta): string => {
    const page = withoutBase({ ...view, path, root, layout }, base);
    const data = inlineJson(page);
    // Formulas can be in any language of the page
    const styles = [...assets.styles, ...(/class=\\"katex/.test(data) ? assets.math ?? [] : []), ...ownStyles];
    const url = (file: string) => escapeHtml(toRelative(root, `/${file}`));
    // React puts <link rel="preload"> for images in front of the markup
    const [, preloads, body] = renderToString(<App page={page} />).match(/^((?:<link [^>]*>)*)([\s\S]*)$/)!;
    const absolute = root.startsWith('/');
    const { favicon } = page.layout;
    const icon = favicon ? ` href="${escapeHtml(toRelative(root, favicon))}"` : '';

    return [
      `<!DOCTYPE html><html lang="${escapeHtml(defaultLocale)}" class="${htmlClass}"><head>`,
      '<meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>',
      absolute ? '' : `<script>${addSlashScript}</script>`,
      `<script>${buildThemeBootstrapScript(layout.theme)}</script>`,
      `<script>${buildLocaleBootstrapScript(layout.i18n)}</script>`,
      meta.title ? `<title>${escapeHtml(meta.title)}</title>` : '',
      view.view === 'not-found' ? '<meta name="robots" content="noindex"/>' : '',
      `<link rel="icon"${icon} type="image/svg+xml"/>`,
      meta.titleOnly ? '' : metaTags(config, meta, defaultLocale === 'zh' ? 'zh_CN' : 'en_US'),
      icon && !meta.titleOnly ? `<link rel="icon"${icon}/>` : '',
      `<style id="prism-theme">${themeCss(config.theme)}</style>`,
      hasFeed ? `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(config.site.title)}" href="${url('rss.xml')}"/>` : '',
      ...styles.map((file) => `<link rel="stylesheet" href="${url(file)}"/>`),
      preloads,
      ...assets.scripts.map((file) => `<script type="module" src="${url(file)}"></script>`),
      ownHead,
      `</head><body class="font-sans antialiased"><div id="root">${body}</div>`,
      `<script id="prism-data" type="application/json">${data}</script></body></html>`,
    ].join('');
  };

  const { title, description } = config.site;
  pages['index.html'] = renderPage({ view: 'home', props: loadHomeData() }, '/', './', { title, description });

  for (const slug of getPageSlugs().filter((slug) => !blogs.includes(slug))) {
    const props = loadSubPageData(slug);
    const path = `/${slug}/`;
    const root = '../'.repeat(slug.split('/').length);

    if (props) {
      const page = getPageConfig<BasePageConfig>(slug)!;
      const pageTitle = page.title === undefined ? '' : `${page.title} | ${title}`;
      pages[`${slug}/index.html`] = renderPage({ view: 'page', props }, path, root, { title: pageTitle, description: textsOf(page.description).map(plainText).join(' ') });
    } else {
      pages[`${slug}/index.html`] = renderPage({ view: 'not-found', props }, path, root, { title: NOT_FOUND_TITLE, titleOnly: true });
    }
  }

  const { pages: postPages, feed } = loadPosts();
  for (const { path, meta, ...view } of [...loadPaperPages(), ...postPages]) {
    pages[`${path.slice(1)}index.html`] = renderPage(view, path, '../'.repeat(path.split('/').length - 2), meta);
  }

  if (address) {
    const paths = Object.keys(pages).filter((file) => !pages[file].includes('<meta name="robots" content="noindex"/>')).map((file) => `/${file.slice(0, -'index.html'.length)}`);
    pages['sitemap.xml'] = drawSitemap(address, paths, new Map(postPages.map(({ path, meta }) => [path, meta.modified])));
    // Search engines look for it at the top of a domain only
    if (new URL(address).pathname === '/') pages['robots.txt'] = drawRobots(address);
    if (hasFeed) pages['rss.xml'] = drawFeed(address, { title, description, language: defaultLocale }, feed);
  }

  const notFound = renderPage({ view: 'not-found', props: null }, '/404/', base, { title: NOT_FOUND_TITLE, description });
  pages['404.html'] = notFound;
  pages['404/index.html'] = notFound;
  if (customCss !== undefined) pages[CUSTOM_CSS] = customCss;

  return pages;
}
