// Pages that the owner wrote as code, and everything in the code that no rule has dealt with.
import { toString } from 'mdast-util-to-string';
import { readLine } from '../site/lib/markdownReader.ts';
import { isPrismFile } from './baseline.ts';
import { withSigns } from './code.ts';
import { textOfCode } from './code-text.ts';
import { kindOf } from './findings.ts';
import { CONFIG, isTableList, listIn, words, type Migration } from './migration.ts';

const ROUTE = /^(?:src\/)?app\/((?:[^/]+\/)*)page\.(tsx|jsx)$/;
/** Folder for the owner's code. Its files end in .txt, so that no program takes them for a part of the new website. */
export const KEPT = 'old-code';
const MIN_PAGE = 60;

const WITHOUT_EFFECT: RegExp[] = [
  /^src\/types\//, /^src\/lib\/(structuredData|seo)\.ts$/, /JsonLd|StructuredData/, /^(tailwind|postcss)\.config/, /^src\/app\/(robots|sitemap|manifest)\.\w+$/, /\.(woff2?|txt)$/,
];
/** Lines that only connect files or give names to types */
const PLUMBING = /^(import\b|export (type|interface)\b|interface\b|type \w+ =|\/\/|\*|\/\*|'use client'|"use client"|\w+\??:\s*[^=()]+;$|\||<[A-Z]\w*\s*\/>$)/;

type Area = 'papers' | 'photo' | 'menu' | 'home' | 'page' | 'component' | 'code';

function areaOf(path: string): Area {
  if (!isPrismFile(path)) return ROUTE.test(path) ? 'page' : 'component';
  if (/publication|bibtex/i.test(path)) return 'papers';
  if (/home\/Profile/.test(path)) return 'photo';
  if (/Navigation|Footer/.test(path)) return 'menu';
  return /components\/(home|pages)\/|^src\/app\/(\[slug\]\/)?page/.test(path) ? 'home' : 'code';
}

function movePages(site: Migration) {
  const { main, others } = site.languages;

  for (const path of site.changed.keys()) {
    const [, folders] = path.match(ROUTE) ?? [];
    const name = folders?.split('/').filter((part) => part && !/^\(.*\)$/.test(part)).join('/');
    if (!name || name.includes('[') || isPrismFile(path) || Object.hasOwn(site.files, `content/${name}.toml`)) continue;

    const texts = [main, ...others].map((language) => ({ language, ...textOfCode(site.old, path, language) }));
    const [own] = texts;
    if (own.markdown.length < MIN_PAGE) continue;

    const [, heading] = own.markdown.match(/^#{1,2} (.+)$/m) ?? [];
    const title = (heading && toString(readLine(heading))) || words(name.split('/').at(-1)!);
    const file = `${name}.md`;
    for (const { language, markdown } of texts) {
      const folder = language === main ? 'content' : `content_${language}`;
      if (language !== main && markdown === own.markdown) continue;
      // The page shows its title already
      site.files[`${folder}/${file}`] = `${markdown.replace(`# ${heading ?? title}`, '').replace(/^#+$/m, '').trim()}\n`;
    }
    site.change(`content/${name}.toml`, (data) => Object.assign(data, { type: 'text', title, source: file }));
    site.change(CONFIG, (data) => {
      const menu = listIn(data, 'navigation');
      const entry = menu.find(({ href, target }) => target === name || String(href ?? '').replace(/^\/|\/$/g, '') === name);
      if (entry) Object.assign(entry, { type: 'page', target: name, href: `/${name}` });
      else menu.push({ title, type: 'page', target: name, href: `/${name}`, hidden: true });
    });
    const isInMenu = isTableList(site.read(CONFIG)?.navigation) && !(site.read(CONFIG)!.navigation as { target?: string; hidden?: boolean }[]).some(({ target, hidden }) => target === name && hidden);
    site.note(isInMenu ? 'code-page' : 'code-page-hidden', { file: path }, { page: `content/${file}`, address: `/${name}` });
    if (own.missing.length > 0) site.note('code-page-gaps', { file: path }, { page: `content/${file}`, count: own.missing.length, parts: own.missing.slice(0, 3).map((part) => `“${part}”`).join(', ') });
    keep(site, path);
    site.explain(path);
  }
}

function keep(site: Migration, path: string) {
  site.files[`${KEPT}/${path}.txt`] = site.old[path];
}

/** Texts and pictures that visitors saw and that are only in the code. */
function visibleText(site: Migration, path: string): string {
  if (!/\.(tsx|jsx)$/.test(path)) return '';
  const { markdown } = textOfCode(site.old, path, site.languages.main);
  const lines = withSigns(markdown).replace(/!\[[^\]]*\]\(([^)]*)\)/g, '\n$1\n').split('\n').map((line) => line.replace(/^[#>*\s-]+/, '').trim()).filter((line) => /\p{L}{3}/u.test(line));
  const own = lines.filter((line) => site.changed.get(path)!.some(({ text }) => withSigns(text).includes(line.slice(0, 20))));
  return [...new Set(own)].join(' / ');
}

/** Words such as {{PAPER_COUNT}} in the texts, for which the owner's code put in something else. */
function reportPlaceholders(site: Migration) {
  for (const [file, text] of Object.entries(site.files)) {
    if (file.endsWith('.bib') || file.startsWith(`${KEPT}/`)) continue;
    text.split('\n').forEach((line, index) => {
      for (const [whole, name] of line.matchAll(/\{\{\s*([\w.-]+)\s*\}\}/g)) if (site.isInCode(name)) site.note('placeholder', { file, line: index + 1 }, { word: whole });
    });
  }
}

/** Names every changed file that is not dealt with completely, and keeps it for the owner. */
export function reportRest(site: Migration) {
  movePages(site);
  reportPlaceholders(site);
  const silent: string[] = [];
  const replaced: string[] = [];

  for (const path of site.changed.keys()) {
    const hasNoEffect = WITHOUT_EFFECT.some((pattern) => pattern.test(path));
    if (hasNoEffect) site.explain(path);
    const rest = site.unexplained(path).filter(({ text }) => path.endsWith('.css') || !PLUMBING.test(text));
    const named = site.findings.filter(({ file }) => file === path);
    if (rest.length > 0 || named.some(({ code }) => kindOf(code) === 'todo') || (!hasNoEffect && !isPrismFile(path))) keep(site, path);
    if (rest.length === 0) {
      if (named.length === 0) (hasNoEffect || isPrismFile(path) ? silent : replaced).push(path);
      continue;
    }
    const text = visibleText(site, path);
    const place = { file: path, line: rest[0].number };
    site.note(`rest-${areaOf(path)}`, place, { count: rest.length, ...(text && { text: text.length > 90 ? `${text.slice(0, 89)}…` : text }) });
  }
  if (replaced.length > 0) site.note('replaced', {}, { count: replaced.length, files: replaced.join(', ') });
  if (silent.length > 0) site.note('no-effect', {}, { count: silent.length, files: silent.join(', ') });
}
