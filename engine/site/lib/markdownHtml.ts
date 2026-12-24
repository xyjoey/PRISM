// Draws Markdown as HTML that needs no script. Components replace SITE_ROOT with the way to the root of the site.
import type { Element, ElementContent, Root as HtmlRoot } from 'hast';
import type { Root } from 'mdast';
import type { InlineMath, Math } from 'mdast-util-math';
import rehypeStringify from 'rehype-stringify';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { toRelative } from '@/page-context';
import { getMessages } from './i18n/messages';
import { highlight } from './markdownCode';
import { drawMath, drawWrongMath } from './markdownMath';
import { SITE_ROOT } from './siteRoot';

const SAFE_LINK = /^(?:https?|ircs?|mailto|tel|xmpp):/i;
const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/i;
const FILE = /\.[^/?#]+(?:[?#]|$)/;

const isElement = (node: ElementContent | undefined, name: string): node is Element => node?.type === 'element' && node.tagName === name;
const isSpace = (node: ElementContent) => node.type === 'text' && !node.value.trim();

/** Marks an address that depends on the page. Tables are visited twice, so it can be marked already. */
export const fromRoot = (address: string) =>
  /^(?:[/?#\uE000]|$)/.test(address) || HAS_SCHEME.test(address) ? toRelative(SITE_ROOT, address) : `${SITE_ROOT}./${address}`;

/** Pages of this site open in the same tab, files and other sites in a new one. */
function finishLink(link: Element) {
  const href = String(link.properties.href ?? '');
  if (href.startsWith('#')) return;
  if (HAS_SCHEME.test(href) && !SAFE_LINK.test(href)) {
    link.properties.href = '';
    return;
  }

  const isWebsite = /^(?:https?:)?\/\//i.test(href);
  if (isWebsite || (!HAS_SCHEME.test(href) && FILE.test(href))) Object.assign(link.properties, { target: '_blank', rel: 'noopener noreferrer' });
  link.properties.href = fromRoot(href);
}

function finishImage(image: Element) {
  const src = String(image.properties.src ?? '');
  image.properties.src = HAS_SCHEME.test(src) && !/^https?:/i.test(src) ? '' : fromRoot(src);
  Object.assign(image.properties, { loading: 'lazy', decoding: 'async' });
}

/** A picture with a title, in a paragraph of its own, shows the title as its caption. */
function withCaptions(paragraph: Element): Element[] | undefined {
  const images = paragraph.children.filter((node) => !isSpace(node));
  if (!images.length || !images.every((node) => isElement(node, 'img')) || !images.some((image) => image.properties.title)) return undefined;

  return images.map((image) => {
    const { title, ...properties } = image.properties;
    const caption: Element[] = title ? [{ type: 'element', tagName: 'figcaption', properties: {}, children: [{ type: 'text', value: String(title) }] }] : [];
    return { type: 'element', tagName: 'figure', properties: {}, children: [{ ...image, properties }, ...caption] };
  });
}

function colourCode(code: Element) {
  const [name] = [code.properties.className ?? []].flat();
  const language = String(name ?? '').replace(/^language-/, '');
  const [source] = code.children;
  const coloured = language && source?.type === 'text' && highlight(source.value, language);
  if (coloured) code.children = coloured;
}

function finishHtml(tree: HtmlRoot) {
  visit(tree, 'element', (node, index, parent) => {
    const { tagName, properties, children } = node;

    if (tagName === 'a') finishLink(node);
    else if (tagName === 'img') finishImage(node);
    else if (/^h[1-6]$/.test(tagName) && properties.id && properties.id !== 'footnote-label') {
      children.push({ type: 'element', tagName: 'a', properties: { className: ['heading-link'], href: `#${properties.id}`, ariaHidden: 'true', tabIndex: -1 }, children: [] });
    } else if (tagName === 'pre' && isElement(children[0], 'code')) {
      colourCode(children[0]);
      // Keyboards can scroll what they can reach
      properties.tabIndex = 0;
    } else if (tagName === 'table' && !(parent?.type === 'element' && parent.tagName === 'div')) {
      // Wide tables scroll in a box of their own
      parent!.children[index!] = { type: 'element', tagName: 'div', properties: { className: ['table-box'], tabIndex: 0 }, children: [node] };
      return index!;
    } else if (tagName === 'p') {
      const figures = withCaptions(node);
      if (figures) {
        parent!.children.splice(index!, 1, ...figures);
        return index!;
      }
    }
  });
}

/** Tells apart the footnotes of several texts on one page. */
const shortHash = (text: string) => [...text].reduce((hash, letter) => (Math.imul(hash, 31) + letter.codePointAt(0)!) >>> 0, 7).toString(36);

/** Draws a tree that lib/markdownReader.ts made from the source. */
export function toHtml(tree: Root, source: string, locale = 'en'): string {
  const messages = getMessages(locale).markdown;
  const drawFormula = (_: unknown, node: Math | InlineMath) => {
    const isBlock = node.type === 'math' || (node.position !== undefined && source.startsWith('$$', node.position.start.offset));
    return { type: 'raw' as const, value: drawMath(node.value, isBlock) ?? drawWrongMath(node.value, isBlock) };
  };
  const renderer = unified()
    .use(remarkRehype, {
      clobberPrefix: `note-${shortHash(source)}-`,
      footnoteLabel: messages.footnotes,
      footnoteLabelProperties: { className: ['sr-only'] },
      footnoteBackLabel: messages.backToText,
      handlers: {
        math: drawFormula,
        inlineMath: drawFormula,
        // HTML in a text shows up as it is written, comments do not
        html: (_: unknown, node: { value: string }) => (/^\s*<!--[^]*-->\s*$/.test(node.value) ? undefined : { type: 'text' as const, value: node.value }),
      },
    })
    .use(() => finishHtml)
    // Only for formulas. All other HTML has become text above.
    .use(rehypeStringify, { allowDangerousHtml: true });

  return renderer.stringify(renderer.runSync(tree) as HtmlRoot);
}
