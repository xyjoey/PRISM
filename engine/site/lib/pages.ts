import type { BasePageConfig, PublicationPageConfig, SectionConfig } from '@/types/page';
import { getConfig } from './config';
import { getPageConfig, getTomlContent } from './content';
import { tablesOf, textOf } from './values';

/** Name of the home page's file */
export const HOME = 'about';

/** The papers of a page or a section that names no other file */
export const DEFAULT_PAPERS = 'publications.bib';

const isOnePage = () => Boolean(getConfig().features.enable_one_page_mode);
const pageEntries = (locale?: string) => getConfig(locale).navigation.filter(({ type }) => type === 'page');
const unique = (names: string[]) => [...new Set(names)];

/** Names of all pages with an address of their own. Pages that the menu hides are among them. */
export const getPageSlugs = () => unique(pageEntries().map(({ target }) => target)).filter((target) => target !== HOME);

/** What a page is called in the browser tab and in links to it, also if it has no heading: its title, or else its name in the menu. */
export const pageName = (slug: string, locale?: string) =>
  textOf(getPageConfig<BasePageConfig>(slug, locale)?.title) ?? textOf(pageEntries(locale).find(({ target }) => target === slug)?.title) ?? slug;

const typeOf = (slug: string) => getTomlContent<BasePageConfig>(`${slug}.toml`, undefined, { optional: true })?.type;

/** Names of the pages that are blogs. They have an address of their own on every site. */
export const getBlogPages = () => getPageSlugs().filter((slug) => typeOf(slug) === 'blog');

/** Names of the pages on the home page. If the menu hides the home page itself, its content is still there. */
export const getHomeSlugs = (locale: string) =>
  isOnePage()
    ? unique(pageEntries(locale).filter(({ target, hidden }) => target === HOME || (!hidden && typeOf(target) !== 'blog')).map(({ target }) => target))
    : [HOME];

/** Address of a page. Sites in one-page mode show the pages of the menu on the home page. */
export function pageAddress(slug: string): string {
  if (slug === HOME) return '/';
  const onHomePage = isOnePage() && typeOf(slug) !== 'blog' && pageEntries().some(({ target, hidden }) => target === slug && !hidden);
  return onHomePage ? `/#${slug}` : `/${slug}`;
}

/** Whether a page has a full list of the papers in a file. */
function listsPapers(slug: string, source: string): boolean {
  const page = getTomlContent<PublicationPageConfig>(`${slug}.toml`, undefined, { optional: true });
  const sections = tablesOf<SectionConfig>(page?.sections).filter(({ type, view }) => type === 'publications' && view === 'full');
  const lists = [...(page?.type === 'publication' ? [page] : []), ...sections];

  return lists.some((list) => (textOf(list.source) ?? DEFAULT_PAPERS) === source);
}

/** Address of the page with all papers of a file. The page "publications" needs no list for it, because some people write theirs as text. */
export function papersAddress(source: string, currentPage: string): string | undefined {
  const pages = getPageSlugs().filter((slug) => slug !== currentPage);
  const slug = pages.find((page) => page === 'publications' && source === DEFAULT_PAPERS) ?? pages.find((page) => listsPapers(page, source));
  return slug && pageAddress(slug);
}
