// Visitor statistics, web fonts and other code that people of 1.x put into layout.tsx, and the address of the site.
import { constantsOf, evaluate, walkElements, withSigns, type Element, type Scope } from './code.ts';
import { setFonts } from './look.ts';
import { CONFIG, isText, tableIn, type Migration } from './migration.ts';

const LAYOUT = 'src/app/layout.tsx';
const NEXT_CONFIG = /^next\.config\.\w+$/;

const HTML_NAMES: Record<string, string> = { crossOrigin: 'crossorigin', charSet: 'charset', httpEquiv: 'http-equiv', referrerPolicy: 'referrerpolicy', className: 'class', fetchPriority: 'fetchpriority' };
/** Things of React and Next.js that mean nothing in HTML */
const NOT_HTML = ['key', 'strategy', 'dangerouslySetInnerHTML', 'suppressHydrationWarning', 'onLoad', 'onError', 'nonce'];

const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const googleTag = (id: string) => `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>
<script>window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${id}');</script>`;

/** The element as HTML, or nothing if a part of it is only known when the code runs. */
function toHtml(element: Element, scope: Scope): string | undefined {
  const text = (name: string) => {
    const value = element.attributes[name] && evaluate(element.attributes[name].code, scope);
    return typeof value === 'string' ? value : undefined;
  };
  if (element.tag === 'GoogleAnalytics' || element.tag === 'GoogleTagManager') {
    const id = text('gaId') ?? text('gtmId');
    return id && googleTag(id);
  }

  const tag = element.tag.toLowerCase();
  const attributes: string[] = [];
  for (const [name, { code }] of Object.entries(element.attributes)) {
    if (NOT_HTML.includes(name)) continue;
    const value = evaluate(code, scope);
    if (value === true || value === '') attributes.push(HTML_NAMES[name] ?? name);
    else if (typeof value === 'string' || typeof value === 'number') attributes.push(`${HTML_NAMES[name] ?? name}="${escape(String(value))}"`);
    else if (value !== false && value !== null) return undefined;
  }
  const isWaiting = attributes.some((attribute) => /^(async|defer)$/.test(attribute));
  if (element.tag === 'Script' && element.attributes.src && !isWaiting) attributes.push('defer');
  const start = `<${[tag, ...attributes].join(' ')}>`;
  if (tag !== 'script') return start;

  const [, inner] = element.attributes.dangerouslySetInnerHTML?.code.match(/__html\s*:\s*([^]+?),?\s*\}\s*$/) ?? [];
  const parts = inner ? [evaluate(inner, scope)] : element.children.map((child) => (typeof child === 'string' ? withSigns(child).trim() : 'code' in child ? evaluate(child.code, scope) : undefined));
  if (!parts.every((part) => typeof part === 'string')) return undefined;
  const code = parts.join('').trim();
  return code || element.attributes.src ? `${start}${code}</script>` : undefined;
}

function addHead(site: Migration, html: string) {
  site.change(CONFIG, (data) => {
    const head = tableIn(data, 'head');
    if (!String(head.html ?? '').includes(html)) head.html = `${isText(head.html) ? `${head.html.trimEnd()}\n` : ''}${html}\n`;
  });
}

function moveElements(site: Migration, path: string, language: string) {
  const text = site.old[path];
  const scope = constantsOf(text, language);
  const lineAt = (position: number) => text.slice(0, position).split('\n').length;

  for (const element of walkElements(text)) {
    const isScript = /^(script|GoogleAnalytics|GoogleTagManager)$/i.test(element.tag);
    if (!isScript && !(path === LAYOUT && /^(meta|link)$/.test(element.tag))) continue;
    const [first, last] = [lineAt(element.start), lineAt(element.end)];
    const isInside = ({ number }: { number: number }) => number >= first && number <= last;
    const line = site.changed.get(path)!.find(isInside)?.number;
    // The icon of the site is a setting
    if (line === undefined || /icon/.test(element.attributes.rel?.code ?? '')) continue;
    // PRISM 1 chose light or dark and the language here, for which PRISM 2 has code of its own
    const code = text.slice(element.start, element.end);
    if (/(theme|locale)-storage/.test(code) && /data-(theme|locale)/.test(code)) {
      site.explain(path, isInside);
      continue;
    }

    const html = toHtml(element, scope);
    if (html) {
      const name = html.match(/(?:src|href)="(?:https?:)?\/\/([^/"]+)/)?.[1] ?? html.match(/(?:name|id)="([^"]+)"/)?.[1] ?? html.match(/https?:\/\/([\w.-]+)/)?.[1] ?? `<${element.tag.toLowerCase()}>`;
      addHead(site, html);
      site.note('head', { file: path, line }, { name });
    } else if (/ld\+json/.test(element.attributes.type?.code ?? '')) site.note('json-ld', { file: path, line });
    else site.note('head-code', { file: path, line }, { tag: element.tag });
    site.explain(path, isInside);
  }
  if (/@vercel\/(analytics|speed-insights)/.test(text)) {
    site.note('vercel', { file: path, line: site.lineOf(path, /@vercel\//) });
    site.explain(path, ({ text: own }) => /@vercel\/|<(Analytics|SpeedInsights)/.test(own));
  }
}

function moveWebFonts(site: Migration) {
  const text = site.changedText(LAYOUT) ?? '';
  const [, names] = text.match(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/) ?? [];
  if (!names) return;
  const line = site.lineOf(LAYOUT, /next\/font\/google/);
  const stacks: { heading?: string; body?: string } = {};
  const families = names.split(',').map((name) => name.trim().split(/\s+as\s+/)).filter(([name]) => name);
  for (const [name, other = name] of families) {
    const own = `'${name.replaceAll('_', ' ')}'`;
    const [, options = ''] = text.match(new RegExp(`=\\s*${other}\\(([^]*?)\\)`)) ?? [];
    const isHeading = /serif|heading|display|title/i.test(options) || /display|serif(?!_text)/i.test(name);
    if (isHeading) stacks.heading ??= `${own}, serif`;
    else if (!/mono/i.test(name + options)) stacks.body ??= `${own}, sans-serif`;
  }
  const query = families.map(([name]) => `family=${name.replaceAll('_', '+')}:wght@400;600;700`).join('&');
  addHead(site, `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${query}&display=swap">`);
  setFonts(site, stacks, { file: LAYOUT, line });
  site.explain(LAYOUT, ({ text: own }) => /next\/font|subsets:|variable:|display:|weight:|\.variable|\.className/.test(own));
}

/** The address of the site and names that search engines ask for. */
function moveAddress(site: Migration) {
  const layout = site.changedText(LAYOUT);
  const config = site.read(CONFIG);
  const codes = [layout?.match(/verification:\s*\{[^}]*?google:\s*['"`]([\w-]{20,})['"`]/)?.[1], findVerification(config)].filter(isText);
  for (const code of codes.slice(0, 1)) {
    addHead(site, `<meta name="google-site-verification" content="${code}">`);
    site.note('verification', { file: LAYOUT, line: site.lineOf(LAYOUT, /verification/) });
  }
  if (layout !== undefined) {
    // PRISM 2 writes titles, pictures for shared links and details for search engines by itself
    const rows = layout.split('\n');
    rows.forEach((row, index) => {
      if (!/generateMetadata|const metadata\b|json_?ld\w*\s*=|structuredData\s*=|function getFavicon|storage\b.*=.*localStorage/i.test(row)) return;
      const [indent] = row.match(/^\s*/)!;
      const last = rows.findIndex((other, position) => position > index && other.startsWith(`${indent}}`));
      site.explain(LAYOUT, ({ number }) => number > index && number <= last + 1);
    });
    site.explain(LAYOUT, ({ text }) => /metadataBase|siteUrl|favicon|theme-storage|buildDate|last_?updated/i.test(text));
  }

  const domain = [site.old['public/CNAME'], site.old.CNAME, site.old['docs/CNAME']].find(isText)?.trim().split(/\s/)[0];
  const nextConfig = Object.keys(site.old).find((path) => NEXT_CONFIG.test(path));
  const base = basePathOf(site);
  if (nextConfig && base) site.note('base-path', { file: nextConfig, line: site.lineOf(nextConfig, /basePath/) }, { base });
  if (domain && !Object.hasOwn(site.publicFiles, 'CNAME')) site.publicFiles.CNAME = new TextEncoder().encode(`${domain}\n`);

  const own = (config?.site as Record<string, unknown> | undefined)?.url;
  const [, written] = layout?.match(/(?:new URL\(|siteUrl\s*=[^'"`]*|url:\s*)['"`](https?:\/\/[^'"`$]+)['"`]/) ?? [];
  const address = domain ? `https://${domain}` : written && !/jialeliu\.com|localhost|example\.com/.test(written) ? written : undefined;
  if (isText(own) || !address) return;
  site.change(CONFIG, (data) => Object.assign(tableIn(data, 'site'), { url: address }));
  site.note('site-address', domain ? {} : { file: LAYOUT, line: site.lineOf(LAYOUT, /https?:\/\//) }, { address });
}

function findVerification(data: unknown): string | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  for (const [key, value] of Object.entries(data)) {
    if (/google.*verification|^verification$/i.test(key) && isText(value) && /^[\w-]{20,}$/.test(value)) return value;
    const inner = findVerification(value);
    if (inner) return inner;
  }
  return undefined;
}

/** The folder on the server for which 1.x was built, such as "/my-repo". */
export function basePathOf(site: Migration): string | undefined {
  const path = Object.keys(site.old).find((name) => NEXT_CONFIG.test(name));
  const text = path ? site.old[path] : '';
  const [, base] = text.match(/basePath\s*(?::|=)[^'"`\n]*['"`](\/[\w./-]+)['"`]/) ?? text.match(/(?:base|repo)\w*\s*=[^'"`\n]*['"`](\/?[\w.-]+)['"`]/i) ?? [];
  return base && base !== '/' ? `/${base.replace(/^\/|\/$/g, '')}` : undefined;
}

export function moveHead(site: Migration) {
  const { main } = site.languages;
  for (const path of site.changed.keys()) if (/\.(tsx|jsx)$/.test(path) && /<script|<Script|<link|<meta|GoogleAnalytics|@vercel\//.test(site.old[path])) moveElements(site, path, main);
  moveWebFonts(site);
  moveAddress(site);
  for (const path of site.changed.keys()) if (NEXT_CONFIG.test(path)) site.explain(path);
}
