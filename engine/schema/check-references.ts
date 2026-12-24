import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { leadsSomewhere } from './check-fields.ts';
import { closest } from './closest.ts';
import type { Place, Report } from './issue.ts';

interface MarkdownNode {
  type: string;
  url?: string;
  position?: { start: { line: number } };
  children?: MarkdownNode[];
}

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

  checkImage(value: string, place: Place) {
    if (/^([a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return;
    if (value.startsWith('/')) this.checkAddress(value, place);
    else this.#report('image-slash', { ...place, params: { value, suggestion: this.#similar(`/${value}`) ?? `/${value.replace(/^\.\//, '')}` } });
  }

  /** Links and images in a Markdown text that is shown on the page with the given address, such as "cv" or "" for the home page. */
  checkMarkdown(text: string, page: string, place: Place) {
    if (!text.includes('](') && !text.includes(']:')) return;

    for (const { url, line } of linksIn(unified().use(remarkParse).parse(text) as MarkdownNode)) {
      const where = place.path ? place : { ...place, line };
      if (url.startsWith('/')) this.checkAddress(url, where);
      else if (url === '' || leadsSomewhere(url)) continue;
      else if (url.startsWith('www.')) this.#report('web-address', { ...where, params: { value: url } });
      else {
        const base = `https://site.invalid/${page && `${page}/`}`;
        if (URL.canParse(url, base) && !this.exists(new URL(url, base).pathname)) this.#report('public-missing', { ...where, params: { value: url } });
      }
    }
  }

  #similar(address: string): string | undefined {
    const names = Object.keys(this.#publicFiles ?? {});
    const path = decode(address).replace(/^\/+/, '');
    const base = path.split('/').pop()!.toLowerCase();
    const found =
      names.find((name) => name.toLowerCase() === path.toLowerCase()) ??
      names.find((name) => name.split('/').pop()!.toLowerCase() === base) ??
      closest(path, names);

    return found && `/${found}`;
  }
}
