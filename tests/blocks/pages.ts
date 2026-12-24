// Draws small sites and gives access to what is on their pages.
import { config, drawSite } from '../publications/site.ts';
import type { FooterData, MenuItem, PageContent, ProfileData } from '../../engine/site/types/blocks.ts';

export { config };

const menuEntry = (slug: string) => `
[[navigation]]
title = "${slug}"
type = "page"
target = "${slug}"
href = "/${slug}"
`;

/** Draws a site that has a page with the given TOML, and returns what is on that page. */
export function drawPage(toml: string, files: Record<string, string> = {}) {
  const { menu = config, ...others } = files;
  const site = drawFiles({ 'content/config.toml': menu + menuEntry('extra'), 'content/extra.toml': toml, ...others });
  return { ...site, main: site.main('extra'), page: (locale = 'en') => site.props('extra', locale) as PageContent };
}

export function drawFiles(files: Record<string, string>) {
  const { pages, warnings } = drawSite(files);
  const file = (page: string, locale = 'en') => pages[[locale === 'en' ? '' : locale, page, 'index.html'].filter(Boolean).join('/')];
  const data = (page: string, locale?: string) => JSON.parse(file(page, locale).match(/<script id="prism-data" type="application\/json">([^<]*)<\/script>/)![1]);
  const between = (page: string, start: string, end: string) => {
    const html = file(page).split('<script id="prism-data"')[0];
    return html.slice(html.indexOf(start), html.indexOf(end));
  };

  return {
    pages,
    warnings,
    props: (page: string, locale?: string) => data(page, locale).props,
    layout: (locale = 'en', page = '') => data(page, locale).layout as { siteTitle: string; menu: MenuItem[]; footer: FooterData },
    profile: (locale = 'en') => data('', locale).props.profile as ProfileData,
    main: (page = '') => between(page, '<main', '</main>'),
    menu: (page = '') => between(page, '<nav', '</nav>'),
    footer: (page = '') => between(page, '<footer', '</footer>'),
  };
}

/** Text of a piece of HTML */
export const textIn = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Addresses of the links in a piece of HTML */
export const linksIn = (html: string) => [...html.matchAll(/<a [^>]*?href="([^"]*)"/g)].map(([, address]) => address);
