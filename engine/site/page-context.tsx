import { createContext, useContext } from 'react';
import { SITE_ADDRESS } from '@/lib/siteRoot';
import type { PageLanguage } from '@/types/i18n';

export interface PageContextValue {
  /** Path of the current page inside the site, such as "/publications/". It is the same in all languages. */
  path: string;
  /** Way back to the site root: "./", "../", or an absolute path on the 404 page. */
  root: string;
  language: PageLanguage;
  navigate?: (url: URL) => void;
  prefetch?: (url: URL) => void;
}

export const PageContext = createContext<PageContextValue>({
  path: '/',
  root: './',
  language: { locale: 'en', all: [], pages: [], folders: [], switcher: false, persist: false },
});
export const usePage = () => useContext(PageContext);

const isFile = (pathname: string) => /\.[^/]+\/?$/.test(pathname);

/**
 * Turns a path from the site root ("/publications") into a relative one ("../publications/"),
 * so that the same files work on a domain and in a subfolder. Other URLs are left alone.
 */
export function toRelative(root: string, href: string): string {
  if (!href?.startsWith('/') || href.startsWith('//')) return href;

  const [, pathname, tail] = href.match(/^\/([^?#]*)(.*)$/)!;
  const slash = pathname && !isFile(pathname) && !pathname.endsWith('/') ? '/' : '';

  return root + pathname + slash + tail;
}

/** Whether an address looks like one below a page of the site, such as "blog/hello" of a post. */
export const isBelowPage = (place: string, pages: string[]) => !isFile(place) && pages.some((page) => place.startsWith(`${page}/`));

/**
 * Keeps readers in their language: on a Chinese page, "/cv" becomes "/zh/cv". An address that names a language, such as
 * "/zh/cv", leads there from every page. Files and folders in public/ exist only once.
 */
function inLanguage(address: string, { locale, all, pages, folders }: PageLanguage): string {
  if (all.length === 0 || !/^\/(?!\/)/.test(address)) return address;

  const [, path, first, rest = '', tail] = address.match(/^\/(([^/?#]*)\/?([^?#]*))(.*)$/)!;
  const isPage = (address: string) => {
    const place = address.replace(/\/$/, '');
    return place === '' || pages.includes(place) || (isBelowPage(place, pages) && !folders.includes(place));
  };
  const folderOf = (wanted: string) => all.find((language) => language.locale === wanted)?.folder;

  if (isPage(path)) return `/${folderOf(locale)}${path}${tail}`;
  const folder = folderOf(first.toLowerCase());
  return folder !== undefined && isPage(rest) ? `/${folder}${rest}${tail}` : address;
}

/** Where an address from a content file leads on this page. */
export const toHref = ({ root, language }: PageContextValue, address: string) => toRelative(root, inLanguage(address, language));

/** The same for all addresses in HTML that was made while the pages were drawn. */
export const placeHtml = ({ root, language }: PageContextValue, html: string) =>
  html.replace(SITE_ADDRESS, (_, address) => root + inLanguage(`/${address}`, language).slice(1));

/** Whether an address from a content file is a page of this site, such as "/cv", or a place on this page, such as "#news". */
export const isPagePath = (href: string) => /^(#|\/(?!\/))/.test(href) && !isFile(href.replace(/[?#].*$/, ''));

/** Whether a link leads to a page of this site, and not to a file or another site. */
export function isPageUrl(url: Pick<URL, 'origin' | 'pathname'>, root: string): boolean {
  const siteRoot = new URL(root, window.location.href);

  return url.origin === siteRoot.origin && url.pathname.startsWith(siteRoot.pathname) && url.pathname.endsWith('/') && !isFile(url.pathname);
}
