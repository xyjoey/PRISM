import type { Nodes, PhrasingContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { decode, toAddress, toLinkAddress } from '../site/lib/address.ts';
import { drawMath } from '../site/lib/markdownMath.ts';
import { readTree } from '../site/lib/markdownReader.ts';
import { toSlug } from '../site/lib/postFiles.ts';
import { findMistakes, mayHaveMistakes } from './check-markdown.ts';
import { closest } from './closest.ts';
import type { Place, Report } from './issue.ts';

/** Full web addresses, mail links, and places on this site, but no scripts and no files of the author's computer. */
const leadsSomewhere = (value: string) => /^(?!(javascript|vbscript|data|file):|https?:(?!\/\/[^\s/?#]))([a-z][a-z\d+-]+:|\/|#)/i.test(value);

/** Tells the name of a file from the ../ before it and the #page=2 behind it. */
function splitName(value: string) {
  const [, name, tail] = value.match(/^(?:\.\.?\/)*([^?#]*)([^]*)$/)!;
  return { name, tail };
}
const shorten = (text: string) => (text.length > 40 ? `${text.trim().slice(0, 40)}…` : text.trim()).replace(/\s+/g, ' ');

/** Markdown makes no link of "[CV](/My CV.pdf)", because an address ends at a space. */
const WITH_SPACES = /\]\(((?:\/|https?:)[^()\s]*(?: +[^()\s]+)+)\)/g;
const wordsOf = (nodes: PhrasingContent[]) => nodes.map((node) => (node.type === 'inlineCode' ? '' : toString(node))).join('');

/** An address on this site without the slashes around it and what follows ? or #. */
const pathOf = (address: string) => decode(address.replace(/[?#].*$/, '')).replace(/^\/+|\/+$/g, '');

/** Looks up links and images among the files in public/ and the pages of the site. */
export class References {
  #publicFiles?: Record<string, number>;
  #pages: Set<string>;
  #drafts: Set<string>;
  #report: Report;

  constructor(publicFiles: Record<string, number> | undefined, pages: Set<string>, drafts: Set<string>, report: Report) {
    this.#publicFiles = publicFiles;
    this.#pages = pages;
    this.#drafts = drafts;
    this.#report = report;
  }

  /** Whether an address on this site, such as /cv.pdf or /cv, leads to a file or a page. */
  exists(address: string): boolean {
    if (!this.#publicFiles) return true;

    const path = pathOf(address);
    return path === '' || this.#pages.has(path) || Object.hasOwn(this.#publicFiles, path) || Object.hasOwn(this.#publicFiles, `${path}/index.html`);
  }

  /** An address that starts with a slash. */
  checkAddress(address: string, place: Place) {
    if (address.startsWith('//') || this.exists(address)) return;
    if (this.#drafts.has(pathOf(address))) return this.#report('link-draft', { ...place, params: { value: address } });

    const suggestion = this.#similar(address);
    this.#report(suggestion ? 'public-similar' : 'public-missing', { ...place, params: { value: address, ...(suggestion && { suggestion }) } });
  }

  /** A link in a settings file, which also works without https://, as in github.com/me. */
  checkLink(value: string, place: Place) {
    const address = toLinkAddress(value);
    if (address?.startsWith('/')) this.checkAddress(address, place);
    // Only the page itself knows where "../cv.pdf" starts
    else if (!address && /^\.\.?\//.test(value.trim())) this.#askForSlash(value.trim(), place);
    else if (!address || /^https?:\/*$/i.test(address)) this.#report('web-address', { ...place, params: { value } });
  }

  /** A profile field takes an address or a plain name, so only what was clearly meant as an address counts. */
  checkContact(value: string, place: Place) {
    const address = toLinkAddress(value);
    if (address?.startsWith('/')) this.checkAddress(address, place);
    else if (!address && /^[a-z]+:|\\/i.test(value.trim())) this.#report('web-address', { ...place, params: { value } });
  }

  checkImage(value: string, place: Place) {
    if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return;
    if (value.startsWith('/')) this.checkAddress(value, place);
    else this.#askForSlash(value, place);
  }

  /**
   * Links, images, formulas and more in a Markdown text that is shown on the page with the given address, such as "cv" or ""
   * for the home page. Where headings have an address, `anchors` are the other places on the page.
   */
  checkMarkdown(text: string, page: string, place: Place, anchors?: string[]) {
    if (!/\]\(|\]:|\$|\.(?:mp4|webm)/i.test(text) && !mayHaveMistakes(text)) return;

    const markdown = readTree(text);
    const { tree, source, lineOf, openFormulas } = markdown;
    for (const { node, code, params } of findMistakes(markdown, anchors)) this.#report(code, { ...place, ...(!place.path && { line: lineOf(node) }), params });
    for (const line of openFormulas) this.#report('formula-open', { ...place, ...(!place.path && { line }) });
    visit(tree, (node: Nodes) => {
      const where = place.path ? place : { ...place, line: lineOf(node) };
      if ('url' in node) this.#checkMarkdownLink(node.url, page, where);
      else if ((node.type === 'math' || node.type === 'inlineMath') && drawMath(node.value, true) === undefined) {
        this.#report('formula-mistake', { ...where, params: { text: shorten(node.value) } });
      }
      if (node.type !== 'paragraph' && node.type !== 'heading' && node.type !== 'tableCell') return;
      for (const [, value] of wordsOf(node.children).matchAll(WITH_SPACES)) {
        const start = node.position?.start.offset ?? 0;
        const above = source.slice(start, Math.max(source.indexOf(value, start), start)).split('\n').length - 1;
        this.#report('link-space', { ...where, ...(where.line && { line: where.line + above }), params: { value, suggestion: value.replaceAll(' ', '%20') } });
      }
    });
  }

  /** The page that was made from a file such as "hello.md". */
  #pageOf(url: string): string | undefined {
    const [, file, tail = ''] = url.match(/^([^?#]+)\.md([?#].*)?$/i) ?? [];
    const name = file && toSlug(decode(file).replace(/\/index$/, '').split('/').pop()!);
    const page = name && [...this.#pages].find((address) => `/${address}`.endsWith(`/${name}`));
    return page && `/${page}${tail}`;
  }

  #checkMarkdownLink(url: string, page: string, place: Place) {
    const madeFrom = leadsSomewhere(url) && !url.startsWith('/') ? undefined : this.#pageOf(url);
    if (madeFrom && !this.exists(url)) return this.#report('link-file', { ...place, params: { value: url, suggestion: madeFrom } });
    if (url.startsWith('/')) return this.checkAddress(url, place);
    if (url === '' || leadsSomewhere(url)) return;
    if (url.includes(':') || toAddress(url, 'files')?.startsWith('https:')) return this.#report('web-address', { ...place, params: { value: url } });

    const base = `https://site.invalid/${page && `${page}/`}`;
    if (!URL.canParse(url, base) || this.exists(new URL(url, base).pathname)) return;
    // Many people write a path as it is in public/, or put the file next to the text
    const fromRoot = `/${url.replace(/^(?:\.{0,2}\/)+/, '')}`;
    this.#report(this.exists(fromRoot) ? 'public-similar' : 'public-path', { ...place, params: { value: url, suggestion: fromRoot } });
  }

  #askForSlash(value: string, place: Place) {
    const { name, tail } = splitName(value);
    this.#report('no-slash', { ...place, params: { value, suggestion: (this.#similar(name) ?? `/${name}`) + tail } });
  }

  #similar(address: string): string | undefined {
    const names = Object.keys(this.#publicFiles ?? {});
    const path = decode(address).replace(/^\/+/, '');
    const base = path.split('/').pop()!.toLowerCase();
    const found =
      names.find((name) => name.toLowerCase() === path.toLowerCase()) ??
      names.find((name) => name.split('/').pop()!.toLowerCase() === base) ??
      closest(path, names);

    // These signs mean something else in an address
    return found && `/${found.replace(/[%?#]/g, encodeURIComponent)}`;
  }
}
