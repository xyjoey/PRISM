// Turns Markdown into HTML while pages are generated, so that visitors download no parser.
import type { Paragraph, PhrasingContent, Root } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import type { Heading, MarkdownHtml } from '@/types/markdown';
import { formulaText } from './formulaText';
import type { LocaleMessages } from './i18n/messages';
import { arrangeCallouts } from './markdownCallouts';
import { toHtml, toInlineHtml } from './markdownHtml';
import { readLine, readTree } from './markdownReader';
import { arrangeCaptions } from './markdownTables';
import { picturesVersion } from './pictures';
import { SITE_ROOT } from './siteRoot';
import { loadMessages } from './text';

export interface MarkdownOptions {
  /** Language of the text */
  locale?: string;
  /** Gives headings an address of their own. Only for pages that show one text, because an address has to be unique. */
  anchors?: boolean;
  /** The text of a post, below its title */
  isPost?: boolean;
}

/** Words and formulas for places that are links themselves, such as cards. */
export interface Excerpt extends MarkdownHtml {
  /** For places that show no HTML, such as search results */
  text: string;
}

export interface MarkdownText extends MarkdownHtml {
  headings: Array<Heading & Excerpt>;
  /** First paragraph, shortened */
  summary: Excerpt;
  /** Minutes that it takes to read the text */
  minutes: number;
}

const CJK = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}';
const CJK_LETTER = new RegExp(`[${CJK}]`, 'gu');

/** "Über uns" is at #über-uns, and a second heading with the same text at #über-uns-1. */
function makeIds() {
  // Names that the page itself uses
  const used = new Map([['root', 1], ['prism-data', 1]]);

  return (text: string) => {
    const id = text.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-') || 'section';
    const count = used.get(id) ?? 0;
    used.set(id, count + 1);
    return count ? `${id}-${count}` : id;
  };
}

/** The nodes without links, pictures and footnotes, up to a number of letters. */
function pickWords(nodes: PhrasingContent[], limit: { letters: number; isOver: boolean }): PhrasingContent[] {
  return nodes.flatMap((node): PhrasingContent[] => {
    if (node.type === 'break') return [{ type: 'text', value: ' ' }];
    if (limit.letters <= 0) limit.isOver = true;
    if (limit.isOver) return [];

    if (node.type === 'text') {
      const value = node.value.replace(/\s+/g, ' ');
      limit.isOver = value.length > limit.letters;
      const words = limit.isOver ? value.slice(0, limit.letters).replace(/[\s,，、;；:：]+\S{0,12}$/, '') : value;
      limit.letters -= value.length;
      return [{ type: 'text', value: words }];
    }
    if ('children' in node) {
      const children = pickWords(node.children, limit);
      return node.type === 'link' || node.type === 'linkReference' ? children : [{ ...node, children } as PhrasingContent];
    }
    // Shown as it is written, like all HTML in a text
    if (node.type === 'html' && !node.value.startsWith('<!--')) return [{ type: 'text', value: node.value }];
    if (node.type !== 'inlineCode' && node.type !== 'inlineMath') return [];
    limit.letters -= node.value.length;
    return [{ ...node, position: undefined }];
  });
}

/** The words as text. A formula that nobody can read without its shape becomes "…". */
const toText = (nodes: PhrasingContent[]): string =>
  nodes.map((node) => ('children' in node ? toText(node.children) : node.type === 'inlineMath' ? formulaText(node.value) ?? '…' : 'value' in node ? node.value : '')).join('');

function makeExcerpt(nodes: PhrasingContent[], letters = Infinity): Excerpt {
  const limit = { letters, isOver: false };
  const words = pickWords(nodes, limit);
  if (limit.isOver) words.push({ type: 'text', value: '…' });

  return { html: toInlineHtml(words), text: toText(words).trim() };
}

/** The address of a video, for example */
const isBareLink = (node: PhrasingContent) => node.type === 'link' && node.url.endsWith(toString(node));
const hasWords = ({ children }: Paragraph) => children.some((node) => node.type !== 'inlineMath' && !isBareLink(node) && toString(node, { includeImageAlt: false }).trim());

function summarize(tree: Root): Excerpt {
  const paragraph = tree.children.find((node): node is Paragraph => node.type === 'paragraph' && hasWords(node));
  const text = toString(paragraph);
  // A Chinese character says about as much as two or three letters
  return makeExcerpt(paragraph?.children ?? [], (text.match(CJK_LETTER)?.length ?? 0) > text.length / 3 ? 90 : 200);
}

/** Reading time, 0 for a text without words. */
function minutesFor(text: string): number {
  const characters = text.match(CJK_LETTER)?.length ?? 0;
  const words = text.replace(CJK_LETTER, ' ').match(/[\p{L}\p{N}]+/gu)?.length ?? 0;

  return words + characters && Math.max(1, Math.round(words / 220 + characters / 400));
}

/** The title of the page is the only heading of the first level. */
function lowerHeadings(tree: Root) {
  let hasTitle = false;
  visit(tree, 'heading', ({ depth }) => void (hasTitle ||= depth === 1));
  if (hasTitle) visit(tree, 'heading', (node) => void (node.depth = Math.min(node.depth + 1, 6) as typeof node.depth));
}

function draw(text: string, { anchors, isPost }: MarkdownOptions, messages: LocaleMessages): MarkdownText {
  const { tree, source } = readTree(text);
  arrangeCallouts(tree, messages.markdown.callouts);
  if (isPost) {
    lowerHeadings(tree);
    arrangeCaptions(tree);
  }
  const plainText = toString(tree, { includeImageAlt: false });
  const summary = summarize(tree);

  const headings: MarkdownText['headings'] = [];
  const makeId = makeIds();
  if (anchors) {
    visit(tree, 'heading', (node) => {
      const id = makeId(toString(node, { includeImageAlt: false }));
      headings.push({ id, ...makeExcerpt(node.children), level: node.depth });
      node.data = { ...node.data, hProperties: { id } };
    });
  }

  return { html: toHtml(tree, source, { messages, isPost }), headings, summary, minutes: minutesFor(plainText) };
}

/** Files of the site are addressed through a character that no text needs. */
const clean = (text: string) => text.replaceAll(SITE_ROOT, '');

const drawn = new Map<string, MarkdownText>();

/** The text as HTML, and what a page about it wants to know. */
export function readMarkdown(text: string, options: MarkdownOptions = {}): MarkdownText {
  const messages = loadMessages(options.locale);
  const { common, markdown } = messages;
  const key = JSON.stringify([options.anchors, options.isPost, common, markdown, picturesVersion(), text]);
  const known = drawn.get(key);
  if (known) return known;

  // The preview draws every page again after each change
  if (drawn.size > 2000) drawn.clear();
  const result = draw(clean(text), options, messages);
  drawn.set(key, result);
  return result;
}

/** The text as HTML, for <Markdown>. */
export function renderMarkdown(text: string, options?: MarkdownOptions): MarkdownHtml {
  return { html: readMarkdown(text, options).html };
}

/** A text without paragraphs, lists and headings, for <Markdown inline>. */
export function renderInline(text: string): MarkdownHtml {
  const source = clean(text);
  return { html: toInlineHtml(readLine(source), source) };
}

/** The same without links, for cards that are links themselves. */
export const readExcerpt = (text: string): Excerpt => makeExcerpt(readLine(clean(text)));

/** Each line by itself, for places such as the lines below a name. */
export const renderLines = (text: string): MarkdownHtml[] => text.trim().split('\n').map(renderInline);

/** Markdown without its signs, on one line. For places that can only show text, such as search results. */
export const plainText = (text: string): string => readExcerpt(text).text;
