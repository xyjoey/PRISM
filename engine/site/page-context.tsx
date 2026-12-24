import { createContext, useContext } from 'react';

export interface PageContextValue {
  /** Path of the current page inside the site, such as "/publications/". */
  path: string;
  /** Way back to the site root: "./", "../", or an absolute path on the 404 page. */
  root: string;
  navigate?: (url: URL) => void;
  prefetch?: (url: URL) => void;
}

export const PageContext = createContext<PageContextValue>({ path: '/', root: './' });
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

/** Whether an address from a content file is a page of this site, such as "/cv", or a place on this page, such as "#news". */
export const isPagePath = (href: string) => /^(#|\/(?!\/))/.test(href) && !isFile(href.replace(/[?#].*$/, ''));

/** Whether a link leads to a page of this site, and not to a file or another site. */
export function isPageUrl(url: Pick<URL, 'origin' | 'pathname'>, root: string): boolean {
  const siteRoot = new URL(root, window.location.href);

  return url.origin === siteRoot.origin && url.pathname.startsWith(siteRoot.pathname) && url.pathname.endsWith('/') && !isFile(url.pathname);
}
