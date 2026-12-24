import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { toAddress, toLinkAddress } from '../site/lib/address.ts';
import { closest } from './closest.ts';
import type { Place, Report } from './issue.ts';

interface MarkdownNode {
  type: string;
  url?: string;
  position?: { start: { line: number } };
  children?: MarkdownNode[];
}

/** Full web addresses, mail links, and places on this site, but no scripts and no files of the author's computer. */
const leadsSomewhere = (value: string) => /^(?!(javascript|vbscript|data|file):|https?:(?!\/\/[^\s/?#]))([a-z][a-z\d+-]+:|\/|#)/i.test(value);

function* linksIn(node: MarkdownNode): Generator<{ url: string; line: number }> {
  if (node.url !== undefined) yield { url: node.url, line: node.position?.start.line ?? 1 };
  for (const child of node.children ?? []) yield* linksIn(child);
}

function decode(address: string): string {
  try {
    return decodeURIComponent(address);
  } catch {
    return address;
  }
}

/** Tells the name of a file from the ../ before it and the #page=2 behind it. */
function splitName(value: string) {
  const [, name, tail] = value.match(/^(?:\.\.?\/)*([^?#]*)([^]*)$/)!;
  return { name, tail };
}

/** Looks up links and images among the files in public/ and the pages of the site. */
export class References {
  #publicFiles?: Record<string, number>;
  #pages: Set<string>;
  #report: Report;

  constructor(publicFiles: Record<string, number> | undefined, pages: Set<string>, report: Report) {
    this.#publicFiles = publicFiles;
    this.#pages = pages;
    this.#report = report;
  }

  /** Whether an address on this site, such as /cv.pdf or /cv, leads to a file or a page. */
  exists(address: string): boolean {
    if (!this.#publicFiles) return true;

    const path = decode(address.replace(/[?#].*$/, '')).replace(/^\/+|\/+$/g, '');
    return path === '' || this.#pages.has(path) || Object.hasOwn(this.#publicFiles, path) || Object.hasOwn(this.#publicFiles, `${path}/index.html`);
  }

  /** An address that starts with a slash. */
  checkAddress(address: string, place: Place) {
    if (address.startsWith('//') || this.exists(address)) return;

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

  /** Links and images in a Markdown text that is shown on the page with the given address, such as "cv" or "" for the home page. */
  checkMarkdown(text: string, page: string, place: Place) {
    if (!text.includes('](') && !text.includes(']:')) return;

    for (const { url, line } of linksIn(unified().use(remarkParse).parse(text) as MarkdownNode)) {
      const where = place.path ? place : { ...place, line };
      if (url.startsWith('/')) this.checkAddress(url, where);
      else if (url === '' || leadsSomewhere(url)) continue;
      else if (url.includes(':') || toAddress(url, 'files')?.startsWith('https:')) this.#report('web-address', { ...where, params: { value: url } });
      else {
        const base = `https://site.invalid/${page && `${page}/`}`;
        if (URL.canParse(url, base) && !this.exists(new URL(url, base).pathname)) this.#report('public-missing', { ...where, params: { value: url } });
      }
    }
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
