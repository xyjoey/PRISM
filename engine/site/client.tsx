import '@/styles/globals.css';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import App, { type PageData } from './App';
import { useAnnouncer } from './announcer';

interface LoadedPage {
  data: PageData;
  /** <title>, <meta>, icon and addresses of the page for search engines */
  head: Element[];
  /** Whether its owner embedded something with scripts, such as a map. They only run as intended if the browser loads the page. */
  hasScripts: boolean;
}

const scriptUrl = import.meta.url;

function readData(doc: Document): PageData {
  return JSON.parse(doc.querySelector('script#prism-data')!.textContent!);
}

function headTags(doc: Document): Element[] {
  return [...doc.head.querySelectorAll('title, meta[name]:not([name="viewport"]), meta[property], link[rel="icon"]:not([type]), link[rel="canonical"], link[rel="alternate"], script[type="application/ld+json"]')];
}

const stylesheets = new Map<string, Promise<unknown>>();

function loadStylesheet(href: string): Promise<unknown> {
  if ([...document.styleSheets].some((sheet) => sheet.href === href)) return Promise.resolve();

  return new Promise((resolve) => {
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href, onload: resolve, onerror: resolve }));
  });
}

/** Formulas need styles that other pages do without. The page waits for them, so that it does not jump. */
function loadStyles(doc: Document, address: string) {
  const files = [...doc.head.querySelectorAll('link[rel="stylesheet"]')].map((link) => new URL(link.getAttribute('href')!, address).href);
  for (const href of files) if (!stylesheets.has(href)) stylesheets.set(href, loadStylesheet(href));

  return Promise.all(files.map((href) => stylesheets.get(href)));
}

function replaceHead({ head, data }: LoadedPage) {
  headTags(document).forEach((tag) => tag.remove());
  document.head.append(...head.map((tag) => document.importNode(tag, true)));
  document.documentElement.lang = data.layout.language.locale;
}

/** Links that start with "../" would point elsewhere once the address changes. */
function resolveLinks(doc: Document, address: string) {
  doc.querySelectorAll('head link:is([rel="icon"], [rel="alternate"])[href^="."]').forEach((link) => {
    link.setAttribute('href', new URL(link.getAttribute('href')!, address).href);
  });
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

    resolveLinks(doc, key);
    await loadStyles(doc, key);
    const page = { data: readData(doc), head: headTags(doc), hasScripts: hasScripts(doc) };
    pages.set(key, page);
    return page;
  })();

  // Whoever goes to this page deals with the error
  loading.catch(() => {});
  pages.set(key, loading);
  return loading;
}

/** The host shows 404.html at whatever address was asked for. */
const isUnknownAddress = (page: PageData) => page.view === 'not-found' && page.root.startsWith('/');

/** The 404 page finds out where it is. Below "/zh/", it is the Chinese one that should be there. */
async function findPlace(page: LoadedPage): Promise<LoadedPage> {
  const { root, layout: { language } } = page.data;
  // Somebody can write "//example.com/" behind the address of the site, but links must not lead there
  const withoutSlashes = (path: string) => path.replace(/^\/+/, '');
  const place = withoutSlashes(window.location.pathname.slice(root.length));
  const { locale, folder } = language.all.find(({ folder }) => folder && `${place}/`.startsWith(folder)) ?? { locale: language.locale, folder: '' };
  const right = locale === language.locale ? page : await loadPage(new URL(`${root}${folder}404.html`, window.location.href));

  return { ...right, data: { ...right.data, path: `/${withoutSlashes(place.slice(folder.length))}` } };
}

const hasScripts = (doc: Document) => doc.querySelector('#root script') !== null;

/** Resolves once the next frame is drawn. Hidden tabs draw none, so they only wait for a moment. */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 100);
  });

/** Where to scroll after a click on a link: to a place on the page, or else to its top. */
function scrollToTarget(hash: string, samePage: boolean, found: boolean) {
  const fragment = decodeURIComponent(hash.slice(1));
  const place = fragment === 'top' ? document.body : document.getElementById(fragment) ?? document.getElementsByName(fragment)[0];
  // The position stays if there is only "page not found" to see
  if (!found && !place) return;

  const root = document.documentElement;
  const scroll = () => {
    if (fragment && place) place.scrollIntoView();
    else root.scrollTop = 0;
  };

  // Scroll smoothly within a page, but start a new page at once
  if (samePage && fragment) return scroll();
  root.style.scrollBehavior = 'auto';
  scroll();
  root.style.scrollBehavior = '';
}

const topOf = (element: Element) => element.getBoundingClientRect().top;

/** Where visitors are on a page */
interface Place {
  scrolled: number;
  /** The sections that they have reached, with their distance from the top of the window */
  reached?: Array<{ id: string; top: number }>;
}

/** For the same page in another language. Texts are longer or shorter there, and the section that visitors look at should not move because of that. */
const readPlace = (): Place => ({
  scrolled: window.scrollY,
  reached: [...document.querySelectorAll('main [id]')].map((element) => ({ id: element.id, top: topOf(element) })).filter(({ top }) => top < window.innerHeight / 2),
});

function goToPlace({ scrolled, reached }: Place) {
  window.scrollTo({ top: scrolled, behavior: 'instant' });
  const place = reached?.findLast(({ id }) => document.getElementById(id));
  if (place) window.scrollBy({ top: topOf(document.getElementById(place.id)!) - place.top, behavior: 'instant' });
}

/**
 * On the way back, browsers restore the position before the page is drawn, and cut it to the height of the page that is
 * left. So each entry of the history has it, too. For a page that they load themselves, they do it right.
 */
const keepPlace = () => window.history.replaceState({ ...window.history.state, scrolled: window.scrollY, reached: undefined }, '');

function Site({ first }: { first: PageData }) {
  const [page, setPage] = useState(first);
  const [scroll, setScroll] = useState<{ hash: string; samePage: boolean } | null>(null);
  const address = useRef(window.location.origin + window.location.pathname);
  const latest = useRef(0);

  const show = useCallback(async (url: URL, push: boolean) => {
    const request = ++latest.current;
    const key = url.origin + url.pathname;
    const samePage = key === address.current;

    const apply = (next: LoadedPage) => {
      const needsBrowser = next.hasScripts && !samePage;
      // Visitors who change the language stay where they are on the page
      const translated = !samePage && (pages.get(address.current) as LoadedPage).data.path === next.data.path;

      window.history.scrollRestoration = 'manual';
      if (push) {
        keepPlace();
        if (needsBrowser && !translated) return window.location.assign(url);
        const place = translated ? readPlace() : null;
        if (url.href === window.location.href) window.history.replaceState(place, '');
        else window.history.pushState(place, '', url);
      }
      if (needsBrowser) return window.location.reload();

      address.current = key;
      if (!samePage) replaceHead(next);
      flushSync(() => {
        setPage(next.data);
        setScroll(push && !translated ? { hash: url.hash, samePage } : null);
      });
      // A page can keep things in its address, such as a search
      if (samePage || translated) flushSync(() => window.dispatchEvent(new Event('prism:address')));
      // There is none after a link that the browser follows by itself, as those in a text to a place on the same page
      if (window.history.state) goToPlace(window.history.state);
      keepPlace();
    };

    try {
      const next = await loadPage(url);
      // After a click, the phone menu moves the focus as it closes, which would stop smooth scrolling
      if (push) await nextFrame();
      if (request === latest.current) apply(next);
    } catch {
      if (request !== latest.current) return;
      // The browser shows what is there, such as a file or the 404 page
      if (push) window.location.assign(url.origin + url.pathname.replace(/\/$/, '') + url.search + url.hash);
      else window.location.reload();
    }
  }, []);

  const navigate = useCallback((url: URL) => void show(url, true), [show]);
  const prefetch = useCallback((url: URL) => {
    Promise.resolve(loadPage(url)).catch(() => {});
  }, []);

  useAnnouncer(page);

  useEffect(() => {
    const start = { data: first, head: headTags(document).map((tag) => tag.cloneNode(true) as Element), hasScripts: hasScripts(document) };
    pages.set(address.current, start);
    if (window.history.state) goToPlace(window.history.state);
    keepPlace();
    if (isUnknownAddress(first)) {
      findPlace(start).then((found) => {
        // The visitor may have left already
        if (latest.current > 0) return;
        pages.set(address.current, found);
        replaceHead(found);
        setPage(found.data);
      }, () => {});
    }

    const listeners = new AbortController();
    const { signal } = listeners;
    // On the way back, the address changes before the page does
    const isThere = () => address.current === window.location.origin + window.location.pathname;
    let timer = 0;
    window.addEventListener('popstate', () => void show(new URL(window.location.href), false), { signal });
    window.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => isThere() && keepPlace(), 100);
    }, { signal });
    window.addEventListener('pagehide', () => {
      if (isThere()) window.history.scrollRestoration = 'auto';
    }, { signal });
    return () => listeners.abort();
  }, [first, show]);

  useLayoutEffect(() => {
    if (scroll) scrollToTarget(scroll.hash, scroll.samePage, page.view !== 'not-found');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroll]);

  return <App page={page} navigate={navigate} prefetch={prefetch} />;
}

resolveLinks(document, window.location.href);

hydrateRoot(document.getElementById('root')!, <Site first={readData(document)} />);
