// The page inside the preview. Draws the page data that generate() has put into the HTML with the components of the website.
import './storage';
import '@/styles/globals.css';
import './frame.css';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import App, { type PageData } from '../../site/App';
import { useThemeStore } from '@/lib/stores/themeStore';
import { HINT_MARK } from '../model/hints.ts';
import type { Origin } from '../../site/lib/origin.ts';
import { setFiles, setPosts, SITE, withFiles } from './files';
import { addressAt, blockAt, follow, markTexts, originIn, spanOf, wordAt } from './lines';
import type { ShownText } from '../model/blocks.ts';
import type { FromFrame, ToFrame } from './messages';

const root = createRoot(document.getElementById('root')!);
const send = (message: FromFrame) => window.parent.postMessage(message, '*');

/** The line that is being written, which stays in sight when the page changes */
let written: { name: string; line: number } | null = null;
/** Unknown for a moment after another page has opened */
let texts: ShownText[] | undefined;
/** A click on a text in this moment */
let early: (() => void) | undefined;
/** Another page starts at its top. The same page stays where it is. */
let shownPath = '';
/** Its address, with the folder of its language */
let shownAddress = '/';

function goTo(url: URL) {
  if (url.origin + '/' === SITE) send({ type: 'go', path: url.pathname });
}

/** Styles that the page brings along, such as the colours of its theme. */
function applyHead(doc: Document, css: string) {
  document.head.querySelectorAll('[data-page]').forEach((element) => element.remove());
  for (const element of doc.head.querySelectorAll('style')) {
    const copy = document.importNode(element, true);
    copy.setAttribute('data-page', '');
    document.head.append(copy);
  }
  const own = document.createElement('style');
  own.setAttribute('data-page', '');
  own.textContent = withFiles(css);
  document.head.append(own);
  for (const { name, value } of doc.documentElement.attributes) {
    if (!['class', 'data-theme'].includes(name)) document.documentElement.setAttribute(name, value);
  }
}

function markHints() {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (node.nodeValue!.includes(HINT_MARK)) node.parentElement!.setAttribute('data-hint', '');
  }
}

let opening = 0;
/** For as long as it takes until everything on the page has come in */
function letComeIn() {
  document.documentElement.setAttribute('data-opens', '');
  clearTimeout(opening);
  opening = window.setTimeout(() => document.documentElement.removeAttribute('data-opens'), 2000);
}

function showPage(html: string, css = '') {
  if (html.includes('class=\\"katex')) void import('katex/dist/katex-swap.min.css');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const data = JSON.parse(doc.getElementById('prism-data')!.textContent!) as PageData;
  applyHead(doc, css);
  document.querySelectorAll('[data-hint]').forEach((element) => element.removeAttribute('data-hint'));
  if (shownPath !== data.path) letComeIn();
  flushSync(() => root.render(<App page={{ ...data, root: SITE }} navigate={goTo} />));
  if (shownPath && shownPath !== data.path) {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
  }
  shownPath = data.path;
  const { all, locale } = data.layout.language;
  shownAddress = `/${all.find((language) => language.locale === locale)?.folder ?? ''}${data.path.slice(1)}`;
  markHints();
}

/** What visitors use, such as a button that unfolds an abstract, or a program in the page. It goes on working. */
const CONTROLS = 'button, summary, input, select, textarea, canvas, video, audio';

/** A link to another page of the website, and not to a place on this one or to another website */
function pageLink(element: Element): HTMLAnchorElement | null {
  const link = element.closest('a');
  return link && link.href.startsWith(SITE) && link.pathname.endsWith('/') && !link.getAttribute('href')!.startsWith('#') ? link : null;
}

/** Where a link to another place on the same page leads, such as one in the contents of a post */
function placeLink(element: Element): Element | null {
  const link = element.closest('a');
  const isHere = link && (link.getAttribute('href')!.startsWith('#') || (link.href.startsWith(SITE) && link.pathname === shownAddress));
  if (!isHere || !link.hash) return null;
  return link.hash === '#top' ? document.documentElement : document.getElementById(decodeURIComponent(link.hash.slice(1)));
}

/** What somebody points at and can edit: a paragraph, a field, or else the card or section around it. Links and controls that belong to no field do what they do on the website. */
function editedAt(element: Element): Element | null {
  const field = element.closest('[data-from]');
  const block = blockAt(element);
  const own = block && field?.contains(block) ? block : field;
  const control = element.closest(CONTROLS);
  if (own) return control && own !== control && own.contains(control) ? null : own;
  return control || pageLink(element) || placeLink(element) ? null : element.closest('[data-part]');
}

let marked: Element | null = null;
function mark(element: Element | null) {
  if (element === marked) return;
  marked?.removeAttribute('data-pointed');
  element?.setAttribute('data-pointed', '');
  marked = element;
}

document.addEventListener('pointerover', ({ target }) => {
  const own = editedAt(target as Element);
  // A frame around everything says nothing
  mark(own?.matches('article, .markdown-article') ? null : own);
});
document.documentElement.addEventListener('pointerleave', () => mark(null));

function pick(element: Element, own: Element, x: number, y: number) {
  const field = own.closest('[data-from]');
  const origin = field && (own === field || own.hasAttribute('data-line')) ? originIn(field) : originIn(own, 'data-part');
  const picture = own.hasAttribute('data-line') && element.closest('img');
  send({ type: 'pick', origin, at: { ...(own.hasAttribute('data-line') && spanOf(own)), ...(picture ? addressAt(own, picture) : field && wordAt(own, x, y)) } });
}

document.addEventListener('click', (event) => {
  const element = event.target as Element;
  const link = pageLink(element);
  const { clientX: x, clientY: y } = event;
  const own = editedAt(element);
  // With this key, links lead to their page also where the text is edited
  const isFollowed = link !== null && (event.metaKey || event.ctrlKey);

  // Other websites do not open here
  if (element.closest('a') && (!link || own || isFollowed)) event.preventDefault();
  if (isFollowed) {
    event.stopPropagation();
    return goTo(new URL(link.href));
  }
  if (!own) {
    const place = placeLink(element);
    if (!place) return;
    event.preventDefault();
    return place.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  // Such as a picture that opens larger
  if (!element.closest(CONTROLS)) event.stopPropagation();
  // The lines of a text come a moment after it
  if (!texts && own.matches('.markdown')) early = () => element.isConnected && pick(element, editedAt(element) ?? own, x, y);
  else pick(element, own, x, y);
}, true);
document.addEventListener('submit', (event) => event.preventDefault(), true);

document.addEventListener('keydown', (event) => {
  if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
  event.preventDefault();
  send({ type: 'search' });
});

/** Every new drawing of a text loses the signs of its lines. */
function connectTexts() {
  markTexts(texts ?? []);
  if (written) follow(written.name, written.line, true);
}

/** Where the page still has to go when it is drawn anew: to something that was not there yet, or that it is on the way to. Safari stops a movement then. */
let aim: { wanted: Origin; until: number } | undefined;

/** Scrolls to what is edited. For a field that the page does not show, to the card or paper around it. */
function reveal(wanted: Origin, behavior: ScrollBehavior = 'smooth') {
  const isStart = (short: Origin, long: Origin) => short.every((part, index) => part === long[index]);
  const parts = [...document.querySelectorAll('[data-from], [data-part]')].map((element) => ({ element, origin: originIn(element, element.hasAttribute('data-from') ? 'data-from' : 'data-part') }));
  const around = parts.filter(({ origin }) => origin.length > 1 && isStart(origin, wanted)).sort((a, b) => b.origin.length - a.origin.length)[0];
  const found = around ?? parts.find(({ origin }) => wanted.length > 1 && isStart(wanted, origin));
  if (!found) aim = { wanted, until: Infinity };
  // Drawing the page again does not give it more time, because people may scroll on by themselves
  else if (behavior === 'smooth') aim = { wanted, until: performance.now() + 600 };
  else if (aim?.until === Infinity) aim = undefined;
  const box = found?.element.getBoundingClientRect();
  if (box && (box.bottom < 80 || box.top > window.innerHeight - 40)) found!.element.scrollIntoView({ behavior, block: 'center' });
}

window.addEventListener('message', ({ data, source }: MessageEvent<ToFrame>) => {
  if (source !== window.parent) return;
  if (data.type === 'files') setFiles(data.files);
  if (data.type === 'posts') setPosts(data.text);
  if (data.type === 'reveal') reveal(data.origin);
  if (data.type === 'follow') {
    written = data.isTyping ? data : null;
    follow(data.name, data.line, data.isTyping);
  }
  if (data.type === 'page') {
    if (written) mark(null);
    showPage(data.html, data.css);
    connectTexts();
    if (aim && performance.now() < aim.until) reveal(aim.wanted, 'instant');
  }
  if (data.type === 'texts') {
    texts = data.texts;
    connectTexts();
    if (texts) early?.();
    early = undefined;
  }
  if (data.type === 'look') useThemeStore.getState().setTheme(data.theme);
});

useThemeStore.subscribe((now, before) => now.theme !== before.theme && (now.theme === 'light' || now.theme === 'dark') && send({ type: 'theme', theme: now.theme }));

send({ type: 'ready' });
