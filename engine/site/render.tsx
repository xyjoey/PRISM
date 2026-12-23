// Content files in, website files out. Runs in Node and in browsers.
import { renderToString } from 'react-dom/server.edge';
import { buildLocaleBootstrapScript, themeBootstrapScript } from '@/lib/bootstrapScripts';
import { getConfig, type SiteConfig } from '@/lib/config';
import { getPageConfig } from '@/lib/content';
import { getPageSlugs, loadHomeData, loadLayoutData, loadSubPageData } from '@/lib/pageData';
import type { BasePageConfig } from '@/types/page';
import App, { type PageData, type PageView } from './App';
import { setFiles } from './files';
import { toRelative } from './page-context';

/** Script and style files of the built engine, as paths from the site root. */
export interface Assets {
  scripts: string[];
  styles: string[];
}

export interface GenerateOptions {
  /** Folder that the site is served from, such as "/my-repo/". Only the 404 page needs it. */
  base?: string;
}

interface PageMeta {
  title: string;
  description?: string;
  noindex?: boolean;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const inlineJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

// Without the final slash, relative links would point one level too high
const addSlashScript = `if(!/\\/$|\\.html?$/.test(location.pathname))history.replaceState(null,'',location.pathname+'/'+location.search+location.hash)`;

function metaTags(config: SiteConfig, meta: PageMeta, openGraphLocale: string): string {
  const { site, author } = config;
  const tags: Array<['name' | 'property', string, string | undefined]> = [
    ['name', 'robots', meta.noindex ? 'noindex' : undefined],
    ['name', 'description', meta.description],
    ['name', 'author', author.name],
    ['name', 'keywords', [author.name, 'PhD', 'Research', author.institution].join(',')],
    ['name', 'creator', author.name],
    ['name', 'publisher', author.name],
    ['property', 'og:title', site.title],
    ['property', 'og:description', site.description],
    ['property', 'og:site_name', `${author.name}'s Academic Website`],
    ['property', 'og:locale', openGraphLocale],
    ['property', 'og:type', 'website'],
    ['name', 'twitter:card', 'summary'],
    ['name', 'twitter:title', site.title],
    ['name', 'twitter:description', site.description],
  ];

  return tags
    .filter(([, , content]) => content)
    .map(([kind, name, content]) => `<meta ${kind}="${name}" content="${escapeHtml(content!)}"/>`)
    .join('');
}

export function generate(files: Record<string, string>, assets: Assets, { base = '/' }: GenerateOptions = {}): Record<string, string> {
  setFiles(files);

  const config = getConfig();
  const layout = loadLayoutData();
  const { defaultLocale } = layout.i18n;
  const pages: Record<string, string> = {};

  const renderPage = (view: PageView, path: string, root: string, meta: PageMeta): string => {
    const page: PageData = { ...view, path, root, layout };
    const url = (file: string) => escapeHtml(toRelative(root, `/${file}`));
    // React puts <link rel="preload"> for images in front of the markup
    const [, preloads, body] = renderToString(<App page={page} />).match(/^((?:<link [^>]*>)*)([\s\S]*)$/)!;
    const absolute = root.startsWith('/');

    return [
      `<!DOCTYPE html><html lang="${escapeHtml(defaultLocale)}" class="scroll-smooth"><head>`,
      '<meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>',
      absolute ? '' : `<script>${addSlashScript}</script>`,
      `<script>${themeBootstrapScript}</script>`,
      `<script>${buildLocaleBootstrapScript(layout.i18n)}</script>`,
      `<title>${escapeHtml(meta.title)}</title>`,
      metaTags(config, meta, defaultLocale === 'zh' ? 'zh_CN' : 'en_US'),
      layout.favicon ? `<link rel="icon" href="${escapeHtml(toRelative(root, layout.favicon))}"/>` : '',
      ...assets.styles.map((file) => `<link rel="stylesheet" href="${url(file)}"/>`),
      preloads,
      ...assets.scripts.map((file) => `<script type="module" src="${url(file)}"></script>`),
      `</head><body class="font-sans antialiased"><div id="root">${body}</div>`,
      `<script id="prism-data" type="application/json">${inlineJson(page)}</script></body></html>`,
    ].join('');
  };

  const { title, description } = config.site;
  pages['index.html'] = renderPage({ view: 'home', props: loadHomeData() }, '/', './', { title, description });

  for (const slug of getPageSlugs()) {
    const props = loadSubPageData(slug);
    const pageConfig = getPageConfig<BasePageConfig>(slug);
    const meta: PageMeta = {
      title: pageConfig?.title ? `${pageConfig.title} | ${title}` : title,
      description: pageConfig?.description ?? description,
      noindex: !props,
    };
    const root = '../'.repeat(slug.split('/').length);

    pages[`${slug}/index.html`] = renderPage(props ? { view: 'page', props } : { view: 'not-found', props: null }, `/${slug}/`, root, meta);
  }

  const notFound = renderPage({ view: 'not-found', props: null }, '/404/', base, {
    title: '404: This page could not be found.',
    description,
    noindex: true,
  });
  pages['404.html'] = notFound;
  pages['404/index.html'] = notFound;

  return pages;
}
