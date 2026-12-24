// The page inside the preview. Draws the page data that generate() has put into the HTML with the components of the website.
import './storage';
import '@/styles/globals.css';
import './frame.css';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import App, { type PageData } from '../../site/App';
import { useLocaleStore } from '@/lib/stores/localeStore';
import { useThemeStore } from '@/lib/stores/themeStore';
import { HINT_MARK } from '../model/hints.ts';
import { compact, findTarget, type Spot, type Target } from '../model/targets.ts';
import { setFiles, SITE, withFiles } from './files';
import type { FromFrame, ToFrame } from './messages';

const root = createRoot(document.getElementById('root')!);
const send = (message: FromFrame) => window.parent.postMessage(message, '*');

let targets: Target[] = [];
/** Another page starts at its top. The same page stays where it is. */
let shownPath = '';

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
    if (!['lang', 'class', 'data-locale', 'data-theme'].includes(name)) document.documentElement.setAttribute(name, value);
  }
}

function markHints() {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = texts.nextNode(); node; node = texts.nextNode()) {
    if (node.nodeValue!.includes(HINT_MARK)) node.parentElement!.setAttribute('data-hint', '');
  }
}

function showPage(html: string, css = '') {
  if (html.includes('class=\\"katex')) void import('katex/dist/katex-swap.min.css');
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const data = JSON.parse(doc.getElementById('prism-data')!.textContent!) as PageData;
  applyHead(doc, css);
  document.querySelectorAll('[data-hint]').forEach((element) => element.removeAttribute('data-hint'));
  flushSync(() => root.render(<App page={{ ...data, root: SITE }} navigate={goTo} />));
  if (shownPath && shownPath !== data.path) {
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
  }
  shownPath = data.path;
  markHints();
}

function spotsAround(element: Element): Spot[] {
  const spots: Spot[] = [];
  for (let at: Element | null = element; at && at !== document.body && spots.length < 14; at = at.parentElement) {
    const address = at.getAttribute('data-site-address') ?? at.getAttribute('src') ?? at.getAttribute('href');
    spots.push({ text: compact(at.textContent ?? ''), ...(address && { address: compact(address.replace(SITE, '/')) }) });
  }
  return spots;
}

const targetAt = (element: Element) => findTarget(targets, spotsAround(element), Boolean(element.closest('nav, header')));

let marked: Element | null = null;
function mark(element: Element | null) {
  if (element === marked) return;
  marked?.removeAttribute('data-pointed');
  element?.setAttribute('data-pointed', '');
  marked = element;
}

document.addEventListener('pointerover', ({ target }) => {
  const element = target as Element;
  const spots = spotsAround(element);
  const found = targetAt(element);
  // The innermost element that shows the whole piece
  const own = found && spots.findIndex(({ text, address }) => text.includes(found.text) || address?.includes(found.text));
  let marks: Element | null = own === undefined || own < 0 ? null : element;
  for (let i = 0; marks && i < own!; i++) marks = marks.parentElement;
  mark(marks);
});
document.documentElement.addEventListener('pointerleave', () => mark(null));

document.addEventListener('click', (event) => {
  const element = event.target as Element;
  const found = targetAt(element);
  if (found) send({ type: 'pick', target: found });
  const link = element.closest('a');
  // Only the pages of the website open here
  if (link && !(link.href.startsWith(SITE) && link.pathname.endsWith('/'))) event.preventDefault();
}, true);
document.addEventListener('submit', (event) => event.preventDefault(), true);

function reveal(target: Target) {
  if (target.text.length < 2) return;
  const elements = [...document.querySelectorAll('main *, nav *, footer *')].filter((element) => compact(element.textContent ?? '').includes(target.text) || element.getAttribute('data-site-address')?.includes(target.text));
  // Children come after their parents, so the last match is the closest one
  const smallest = elements.findLast((element) => !elements.some((other) => other !== element && element.contains(other))) ?? elements.at(-1);
  const box = smallest?.getBoundingClientRect();
  if (box && (box.bottom < 80 || box.top > window.innerHeight - 40)) smallest!.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

window.addEventListener('message', ({ data, source }: MessageEvent<ToFrame>) => {
  if (source !== window.parent) return;
  if (data.type === 'files') setFiles(data.files);
  if (data.type === 'reveal') reveal(data.target);
  if (data.type === 'page') {
    targets = data.targets;
    showPage(data.html, data.css);
  }
  if (data.type === 'look') {
    useThemeStore.getState().setTheme(data.theme);
    document.documentElement.setAttribute('data-locale', data.locale);
    localStorage.setItem('locale-storage', data.locale);
    if (useLocaleStore.getState().isReady) useLocaleStore.getState().setLocale(data.locale);
  }
});

useLocaleStore.subscribe((now, before) => now.isReady && before.isReady && now.locale !== before.locale && send({ type: 'locale', locale: now.locale }));
useThemeStore.subscribe((now, before) => now.theme !== before.theme && (now.theme === 'light' || now.theme === 'dark') && send({ type: 'theme', theme: now.theme }));

send({ type: 'ready' });
