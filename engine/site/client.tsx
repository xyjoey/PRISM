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
  /** Whether it was on display since the last reload */
  shown?: boolean;
  /** Whether its owner embedded something with scripts, such as a map. They only run as intended if the browser loads the page. */
  hasScripts: boolean;
}

const scriptUrl = import.meta.url;

function readData(doc: Document): PageData {
  return JSON.parse(doc.querySelector('script#prism-data')!.textContent!);
}

function headTags(doc: Document): Element[] {
  return [...doc.head.querySelectorAll('title, meta[name]:not([name="viewport"]), meta[property], link[rel="icon"]:not([type]), link[rel="canonical"], link[rel="alternate"]')];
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

  return { ...right, shown: true, data: { ...right.data, path: `/${withoutSlashes(place.slice(folder.length))}` } };
}

const hasScripts = (doc: Document) => doc.querySelector('#root script') !== null;

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

/** Resolves once the next frame is drawn. Hidden tabs draw none, so they only wait for a moment. */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
    setTimeout(resolve, 100);
  });

const startsInViewport = (element: Element) => {
  const { top } = element.getBoundingClientRect();
  return top >= 0 && top <= document.documentElement.clientHeight;
};

/** Where to scroll after a click on a link. Same rules as the Next.js router, which PRISM 1.x used. */
function scrollToTarget(hash: string, samePage: boolean, found: boolean) {
  const fragment = decodeURIComponent(hash.slice(1));
  // The position stays if there is only "page not found" to see
  const page = found ? document.querySelector('main')?.firstElementChild : null;
  const place = fragment === 'top' ? document.body : document.getElementById(fragment) ?? document.getElementsByName(fragment)[0];
  const target = (fragment && place) || page;
  if (!target) return;

  const root = document.documentElement;
  const scroll = () => {
    if (fragment) return target.scrollIntoView();
    if (startsInViewport(target)) return;
    root.scrollTop = 0;
    if (!startsInViewport(target)) target.scrollIntoView();
  };

  // Scroll smoothly within a page, but start a new page at once
  if (samePage && fragment) return scroll();
  root.style.scrollBehavior = 'auto';
  scroll();
  root.style.scrollBehavior = '';
}

/** Texts are longer or shorter in another language. The section that visitors look at should not move because of that. */
function keepPlace(change: () => void) {
  const topOf = (element: Element) => element.getBoundingClientRect().top;
  const above = [...document.querySelectorAll('main [id]')].map((element) => ({ id: element.id, top: topOf(element) })).filter(({ top }) => top < window.innerHeight / 2);
  change();
  const place = above.findLast(({ id }) => document.getElementById(id));
  if (place) window.scrollBy({ top: topOf(document.getElementById(place.id)!) - place.top, behavior: 'instant' });
}

function Site({ first }: { first: PageData }) {
  const [page, setPage] = useState(first);
  const [scroll, setScroll] = useState<{ hash: string; samePage: boolean } | null>(null);
  const address = useRef(window.location.origin + window.location.pathname);
  const latest = useRef(0);

  const show = useCallback(async (url: URL, push: boolean) => {
    const request = ++latest.current;
    const needsBrowser = (next: LoadedPage) => next.hasScripts && url.origin + url.pathname !== address.current;
    const leaveTo = (place: string) => {
      if (push) window.location.href = place;
      else window.location.reload();
    };

    const apply = (next: LoadedPage) => {
      const key = url.origin + url.pathname;
      const samePage = key === address.current;
      // Visitors who change the language stay where they are on the page
      const isTranslation = !samePage && (pages.get(address.current) as LoadedPage).data.path === next.data.path;

      if (push) {
        if (url.href === window.location.href) window.history.replaceState(null, '', url);
        else window.history.pushState(null, '', url);
      }
      address.current = key;
      const draw = () => {
        if (!samePage) replaceHead(next);
        flushSync(() => {
          setPage(next.data);
          setScroll(push && !isTranslation ? { hash: url.hash, samePage } : null);
        });
      };
      if (push && isTranslation) keepPlace(draw);
      else draw();
      next.shown = true;
      // A page can keep things in its address, such as a search
      if (samePage || isTranslation) window.dispatchEvent(new Event('prism:address'));
    };

    try {
      const loaded = loadPage(url);
      // On back and forward the browser restores the scroll position, so a page seen before has to be there at once
      if (!push && 'shown' in loaded && !needsBrowser(loaded)) return apply(loaded);

      const next = await loaded;
      if (needsBrowser(next)) return request === latest.current && leaveTo(url.href);
      // After a click, the phone menu moves the focus as it closes, which would stop smooth scrolling. On the way back,
      // the browser restores the position in the next frame at the latest.
      await (push ? nextFrame() : nextTask());
      if (request === latest.current) apply(next);
    } catch {
      if (request !== latest.current) return;
      // The browser shows what is there, such as a file or the 404 page
      leaveTo(url.origin + url.pathname.replace(/\/$/, '') + url.search + url.hash);
    }
  }, []);

  const navigate = useCallback((url: URL) => void show(url, true), [show]);
  const prefetch = useCallback((url: URL) => {
    Promise.resolve(loadPage(url)).catch(() => {});
  }, []);

  useAnnouncer(page);

  useEffect(() => {
    const start = { data: first, head: headTags(document).map((tag) => tag.cloneNode(true) as Element), shown: true, hasScripts: hasScripts(document) };
    pages.set(address.current, start);
    if (isUnknownAddress(first)) {
      findPlace(start).then((found) => {
        // The visitor may have left already
        if (latest.current > 0) return;
        pages.set(address.current, found);
        replaceHead(found);
        setPage(found.data);
      }, () => {});
    }

    const onPopState = () => void show(new URL(window.location.href), false);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [first, show]);

  useLayoutEffect(() => {
    if (scroll) scrollToTarget(scroll.hash, scroll.samePage, page.view !== 'not-found');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroll]);

  return <App page={page} navigate={navigate} prefetch={prefetch} />;
}

resolveLinks(document, window.location.href);

hydrateRoot(document.getElementById('root')!, <Site first={readData(document)} />);
