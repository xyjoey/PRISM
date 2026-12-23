import '@/app/globals.css';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import App, { type PageData } from './App';

interface LoadedPage {
  data: PageData;
  /** <title> and <meta> of the page */
  head: Element[];
}

const DATA_ID = 'prism-data';
const scriptUrl = import.meta.url;

function readData(doc: Document): PageData {
  return JSON.parse(doc.getElementById(DATA_ID)!.textContent!);
}

function headTags(doc: Document): Element[] {
  return [...doc.head.querySelectorAll('title, meta[name]:not([name="viewport"]), meta[property]')];
}

// Pages already seen or loaded ahead, by address
const pages = new Map<string, LoadedPage | Promise<LoadedPage>>();

function loadPage(url: URL): LoadedPage | Promise<LoadedPage> {
  const key = url.origin + url.pathname;
  const known = pages.get(key);
  if (known) return known;

  const loading = (async () => {
    const response = await fetch(key);
    if (!response.ok) throw new Error(`${response.status} ${key}`);

    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const script = doc.querySelector('script[type="module"]')?.getAttribute('src');
    // After an update of the site, this script may not understand the new pages
    if (!import.meta.env.DEV && (!script || new URL(script, response.url).href !== scriptUrl)) throw new Error(`New version: ${key}`);

    const page = { data: readData(doc), head: headTags(doc) };
    pages.set(key, page);
    return page;
  })();

  pages.set(key, loading);
  loading.catch(() => pages.delete(key));
  return loading;
}

const startsInViewport = (element: Element) => {
  const { top } = element.getBoundingClientRect();
  return top >= 0 && top <= document.documentElement.clientHeight;
};

/** Where to scroll after a click on a link. Same rules as the Next.js router, which PRISM 1.x used. */
function scrollToTarget(hash: string, samePage: boolean) {
  const fragment = decodeURIComponent(hash.slice(1));
  const target = fragment === 'top' ? document.body : fragment ? document.getElementById(fragment) : null;
  const page = document.querySelector('main')?.firstElementChild;
  const root = document.documentElement;
  if (!target && !page) return;

  const scroll = () => {
    if (target) return target.scrollIntoView();
    if (startsInViewport(page!)) return;
    root.scrollTop = 0;
    if (!startsInViewport(page!)) page!.scrollIntoView();
  };

  // Scroll smoothly within a page, but start a new page at once
  if (samePage && fragment) return scroll();
  root.style.scrollBehavior = 'auto';
  scroll();
  root.style.scrollBehavior = '';
}

function Site({ first }: { first: PageData }) {
  const [page, setPage] = useState(first);
  const [scroll, setScroll] = useState<{ hash: string; samePage: boolean } | null>(null);
  const address = useRef(window.location.origin + window.location.pathname);
  const latest = useRef(0);

  const show = useCallback(async (url: URL, push: boolean) => {
    const request = ++latest.current;
    const key = url.origin + url.pathname;
    const samePage = key === address.current;

    const apply = (next?: LoadedPage) => {
      if (push) {
        if (url.href === window.location.href) window.history.replaceState(null, '', url);
        else window.history.pushState(null, '', url);
      }
      address.current = key;
      if (next) {
        headTags(document).forEach((tag) => tag.remove());
        document.head.append(...next.head.map((tag) => document.importNode(tag, true)));
        setPage(next.data);
      }
      setScroll(push ? { hash: url.hash, samePage } : null);
    };

    if (samePage) return apply();

    try {
      const loaded = loadPage(url);
      if (loaded instanceof Promise) {
        const next = await loaded;
        if (request === latest.current) apply(next);
      } else if (push) {
        apply(loaded);
      } else {
        // On back and forward the browser restores the scroll position, so the page has to be there already
        flushSync(() => apply(loaded));
      }
    } catch {
      window.location.href = url.href;
    }
  }, []);

  const navigate = useCallback((url: URL) => void show(url, true), [show]);
  const prefetch = useCallback((url: URL) => {
    Promise.resolve(loadPage(url)).catch(() => {});
  }, []);

  useEffect(() => {
    pages.set(address.current, { data: first, head: headTags(document).map((tag) => tag.cloneNode(true) as Element) });

    const onPopState = () => void show(new URL(window.location.href), false);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [first, show]);

  useLayoutEffect(() => {
    if (scroll) scrollToTarget(scroll.hash, scroll.samePage);
  }, [scroll]);

  return <App page={page} navigate={navigate} prefetch={prefetch} />;
}

const data = readData(document);
if (data.view === 'not-found' && data.root.startsWith('/')) {
  // The host shows 404.html at whatever address was asked for
  data.path = `/${window.location.pathname.slice(data.root.length)}`;
}

// Relative links in <head> would point elsewhere once the address changes
document.querySelectorAll<HTMLLinkElement>('head link[rel="icon"]').forEach((link) => {
  link.href = new URL(link.href, window.location.href).href;
});

hydrateRoot(document.getElementById('root')!, <Site first={data} />);
