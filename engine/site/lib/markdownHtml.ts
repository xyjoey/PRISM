// Draws Markdown as HTML that needs no script. Components replace SITE_ROOT with the way to the root of the site.
import type { Element, Root as HtmlRoot } from 'hast';
import type { PhrasingContent, Root } from 'mdast';
import type { InlineMath, Math } from 'mdast-util-math';
import rehypeStringify from 'rehype-stringify';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import { toRelative } from '@/page-context';
import { getMessages, type LocaleMessages } from './i18n/messages';
import { drawCode } from './markdownCode';
import { drawFigures, isElement, wordsOf } from './markdownFigures';
import { drawMath, drawWrongMath } from './markdownMath';
import { readLine } from './markdownReader';
import { sizeOf } from './pictures';
import { SITE_ROOT } from './siteRoot';

export interface HtmlOptions {
  messages?: Pick<LocaleMessages, 'common' | 'markdown'>;
  /** The text of a post */
  isPost?: boolean;
  /** Words within a line, where no picture or video can stand by itself */
  isInline?: boolean;
}

const SAFE_LINK = /^(?:https?|ircs?|mailto|tel|xmpp):/i;
const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/i;
const FILE = /\.[^/?#]+(?:[?#]|$)/;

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
  const { width, height, transparent } = sizeOf(src) ?? {};
  image.properties.src = HAS_SCHEME.test(src) && !/^https?:/i.test(src) ? '' : fromRoot(src);
  Object.assign(image.properties, { ...(width && { width, height }), ...(transparent && { className: ['see-through'] }), loading: 'lazy', decoding: 'async' });
}

/** "3.1e-6", "−0.4 ± 0.1", "12 %" */
const NUMBER = /^[-+−±~≈<>≤≥(]*[$€£¥]?\d[\d\s.,:/±×x·^()e⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻+−-]*[%‰]?\)?$/i;
/** Cells with a few words stay on one line, and those with more get some width, so that no column has one word on each line. */
const cellKind = (text: string) => (NUMBER.test(text.trim()) ? 'number' : text.length <= 16 ? 'short' : 'long');

const EAST_ASIAN = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}]';
const EAST_ASIAN_LETTER = new RegExp(EAST_ASIAN, 'gu');
const FEW_CHARACTERS = new RegExp(`^${EAST_ASIAN}{1,12}$`, 'u');

/** Chinese and Japanese characters have no italics. In a post, a few of them get the dots that books use instead. */
function emphasisKind(text: string, isPost: boolean): string[] | undefined {
  if (isPost && FEW_CHARACTERS.test(text)) return ['dotted'];
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return ['number'];
  return (text.match(EAST_ASIAN_LETTER)?.length ?? 0) >= letters / 3 ? ['upright'] : undefined;
}

/** Only characters have a dot, so a mark at the end of them stands behind the emphasis. */
function takeOutMark(node: Element, index: number, parent: HtmlRoot | Element) {
  let last = node.children.at(-1);
  while (last?.type === 'element') last = last.children.at(-1);
  const [, words, mark] = /^(.+)(\p{P})$/u.exec(wordsOf(node)) ?? [];
  if (!mark || !FEW_CHARACTERS.test(words) || last?.type !== 'text') return;
  last.value = last.value.slice(0, -mark.length);
  parent.children.splice(index + 1, 0, { type: 'text', value: mark });
}

const OPENING = /[([“‘«（「『《【]+$/;
const CLOSING = /^[,.;:!?)\]”’»、，。；：！？）」』》】…]+/;

type Raw = Extract<HtmlRoot['children'][number], { type: 'raw' }>;

const raw = (value: string): Raw => ({ type: 'raw', value });
const inOneBox = (...children: Element['children']): Element => ({ type: 'element', tagName: 'span', properties: { className: ['with-formula'] }, children });

/** Around the later parts of a formula. The first one has the text of the whole formula for screen readers. */
const [PART, PART_END] = ['<span class="katex katex-part"><span class="katex-html" aria-hidden="true">', '</span></span>'];

/**
 * Browsers may break a line on both sides of a formula, so what belongs to it is put into one box with it. A long formula
 * can still go on in the next line, so its first and its last part have a box of their own.
 */
function holdFormula(node: Raw, index: number, parent: HtmlRoot | Element) {
  if (!node.value.startsWith('<span class="katex">')) return;
  const [before, after] = [parent.children[index - 1], parent.children[index + 1]];
  const opening = before?.type === 'text' ? before.value.match(OPENING)?.[0] ?? '' : '';
  const closing = after?.type === 'text' ? after.value.match(CLOSING)?.[0] ?? '' : '';
  if (!opening && !closing) return;

  if (before?.type === 'text') before.value = before.value.slice(0, before.value.length - opening.length);
  if (after?.type === 'text') after.value = after.value.slice(closing.length);
  const [start, ...parts] = node.value.split(/(?=<span class="katex-base">)/);
  const [first, last] = [parts.shift(), parts.pop()];
  const pieces = last === undefined
    ? [inOneBox({ type: 'text', value: opening }, node, { type: 'text', value: closing })]
    : [
      inOneBox({ type: 'text', value: opening }, raw(start + first + PART_END)),
      ...(parts.length > 0 ? [raw(PART + parts.join('') + PART_END)] : []),
      inOneBox(raw(PART + last), { type: 'text', value: closing }),
    ];
  parent.children.splice(index, 1, ...pieces);
  return index + pieces.length;
}

const DASH = /^\s*(?:—|–|--|―)/;

function finishHtml(tree: HtmlRoot, { messages = getMessages('en'), isPost = false, isInline = false }: HtmlOptions) {
  const drawLine = (text: string) => raw(toInlineHtml(readLine(text), text, isPost));

  visit(tree, 'raw', (node, index, parent) => holdFormula(node, index!, parent as HtmlRoot | Element));
  visit(tree, 'element', (node, index, parent) => {
    const { tagName, properties, children } = node;

    if (tagName === 'a') finishLink(node);
    else if (tagName === 'img') finishImage(node);
    else if (tagName === 'video') properties.src = fromRoot(String(properties.src));
    else if (/^h[1-6]$/.test(tagName) && properties.id && properties.id !== 'footnote-label') {
      children.push({ type: 'element', tagName: 'a', properties: { className: ['heading-link'], href: `#${properties.id}`, ariaHidden: 'true', tabIndex: -1 }, children: [] });
    } else if (tagName === 'pre' && isElement(children[0], 'code')) {
      parent!.children[index!] = drawCode(node, children[0], messages.common.copyToClipboard);
      return [SKIP, index! + 1];
    } else if (tagName === 'table' && !(parent?.type === 'element' && parent.properties.className?.toString() === 'table-box')) {
      // Wide tables scroll in a box of their own
      parent!.children[index!] = { type: 'element', tagName: 'div', properties: { className: ['table-box'], tabIndex: 0 }, children: [node] };
      return index!;
    } else if (tagName === 'td') properties.className = [cellKind(wordsOf(node))];
    else if (tagName === 'th' && cellKind(wordsOf(node)) === 'long') properties.className = ['long'];
    else if (tagName === 'em') {
      if (isPost) takeOutMark(node, index!, parent as HtmlRoot | Element);
      properties.className = emphasisKind(wordsOf(node), isPost);
    }
    else if (tagName === 'blockquote') {
      const last = children.findLast((child) => child.type === 'element');
      if (last?.tagName === 'p' && last !== children.find((child) => child.type === 'element') && DASH.test(wordsOf(last))) last.properties.className = ['quote-source'];
    } else if (tagName === 'p' && !isInline) {
      const figure = drawFigures(node, { isPost, messages: messages.markdown, drawLine });
      if (figure) {
        parent!.children[index!] = figure;
        return [SKIP, index!];
      }
    }
  });
}

/** Tells apart the footnotes of several texts on one page. */
const shortHash = (text: string) => [...text].reduce((hash, letter) => (Math.imul(hash, 31) + letter.codePointAt(0)!) >>> 0, 7).toString(36);

/** Draws a tree that lib/markdownReader.ts made from the source. */
export function toHtml(tree: Root, source: string, options: HtmlOptions = {}): string {
  const messages = (options.messages ?? getMessages('en')).markdown;
  const drawFormula = (_: unknown, node: Math | InlineMath) => {
    const isBlock = node.type === 'math' || (node.position?.start.offset !== undefined && source.startsWith('$$', node.position.start.offset));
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
    .use(() => (html: HtmlRoot) => finishHtml(html, options))
    // Only for formulas. All other HTML has become text above.
    .use(rehypeStringify, { allowDangerousHtml: true });

  return renderer.stringify(renderer.runSync(tree) as HtmlRoot);
}

/** Words without a paragraph around them. */
export const toInlineHtml = (children: PhrasingContent[], source = '', isPost = false): string =>
  toHtml({ type: 'root', children: [{ type: 'paragraph', children }] }, source, { isInline: true, isPost }).replace(/^<p>|<\/p>$/g, '');
