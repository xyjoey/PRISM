// Reads Markdown for the pages and for the check. Node runs it as it is, so it imports nothing from "@/".
import type { Blockquote, Heading, Node, Paragraph, PhrasingContent, Root } from 'mdast';
import { toString } from 'mdast-util-to-string';
import remarkCjkFriendly from 'remark-cjk-friendly';
import remarkCjkStrikethrough from 'remark-cjk-friendly-gfm-strikethrough';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified, type Processor } from 'unified';
import { visit } from 'unist-util-visit';
import { remarkBareLinks } from './markdownLinks.ts';
import { remarkMath } from './markdownMath.ts';
import { pairTags } from './markdownTags.ts';

export interface MarkdownTree {
  tree: Root;
  /** The text that the positions in the tree belong to */
  source: string;
  /** Lines of a node in the text as it was written */
  lineOf: (node: Node) => number;
  lastLineOf: (node: Node) => number;
  /** Lines that start with "$$" but have no second one */
  openFormulas: number[];
}

const LINES = /\r\n|\n|\r/;
/** Signs of quotes and lists in front of a text */
const MARKS = /^(?:[ \t]*(?:>|[-*+](?=[ \t])|\d{1,9}[.)](?=[ \t])))*[ \t]*/;
const COMMENTS = /^(?:\s*<!--[^]*?-->)+[ \t]*/;

// A single ~ is no strikethrough, because it stands between years and pages: 2020~2023
const strikethrough = { singleTilde: false };

/** One text without paragraphs. "2025. A good year" is no list there. */
function remarkOneLine(this: Processor) {
  const blocks = ['blockQuote', 'codeFenced', 'codeIndented', 'definition', 'headingAtx', 'htmlFlow', 'list', 'mathFlow', 'setextUnderline', 'thematicBreak'];
  (this.data().micromarkExtensions ??= []).push({ disable: { null: blocks } });
}

const makeParser = () =>
  unified().use(remarkParse).use(remarkGfm, strikethrough).use(remarkBareLinks)
    .use(remarkCjkFriendly).use(remarkCjkStrikethrough, strikethrough).use(remarkMath);

const textParser = makeParser().freeze();
const lineParser = makeParser().use(remarkOneLine).freeze();
// Finds code and comments before the formulas are in order
const plainParser = unified().use(remarkParse).use(remarkGfm).freeze();

const isEmpty = (line: string) => !line.replace(MARKS, '').trim();

/** Where a line has $$, apart from code and signs written as \$. */
function signsIn(line: string): number[] {
  const words = line.replace(/\\.|(`+)(?!`).*?(?<!`)\1(?!`)/g, (part) => ' '.repeat(part.length));
  return [...words.matchAll(/\$\$/g)].map(({ index }) => index);
}

/** Takes out comments, because Markdown treats the words behind a comment as a part of it. */
function cutComments(text: string): string {
  if (!text.includes('<!--')) return text;

  let result = '';
  let done = 0;
  visit(plainParser.parse(text), 'html', ({ position }) => {
    const start = position!.start.offset!;
    const [comments = ''] = text.slice(start).match(COMMENTS) ?? [];
    result += text.slice(done, start) + comments.replace(/[^\r\n]/g, '');
    done = start + comments.length;
  });
  return result + text.slice(done);
}

/**
 * Puts the $$ around a formula of several lines on lines of their own, where the parser expects them. People also write
 * "$$\begin{aligned}", and a $$ without a second one would turn the rest of the page into a formula.
 */
function arrangeFormulas(text: string): Pick<MarkdownTree, 'source' | 'openFormulas'> & { origins?: number[] } {
  if (!text.includes('$$')) return { source: text, openFormulas: [] };

  const lines = text.split(LINES);
  const codeLines = new Set<number>();
  visit(plainParser.parse(text), 'code', ({ position }) => {
    for (let line = position!.start.line; line <= position!.end.line; line++) codeLines.add(line);
  });
  const result: string[] = [];
  const origins: number[] = [];
  const openFormulas: number[] = [];
  const add = (line: string, index: number) => {
    result.push(line);
    origins.push(index + 1);
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const signs = signsIn(line);
    if (signs.length % 2 === 0 || codeLines.has(index + 1)) {
      add(line, index);
      continue;
    }

    const [marks] = line.match(MARKS)!;
    const before = line.slice(0, signs.at(-1));
    const after = line.slice(before.length + 2);
    // Only a formula that starts on the next line can have empty lines
    const next = lines.findIndex((other, at) => at > index && (signsIn(other).length > 0 || (after.trim() !== '' && isEmpty(other))));
    const last = lines[next] ?? '';
    const [end] = signsIn(last);
    // "$$, where" ends this formula, "$$y = 1" starts another one
    if (end === undefined || (isEmpty(last.slice(0, end)) && /^[^\s.,;:!?)，。；：！？）]/.test(last.slice(end + 2)))) {
      if (before === marks) openFormulas.push(index + 1);
      add(before === marks ? `${marks}\\$\\$${after}` : line, index);
      continue;
    }

    const indent = marks.replace(/[^>\s]/g, ' ');
    if (before !== marks) add(before, index);
    add(`${before === marks ? marks : indent}$$`, index);
    if (after.trim()) add(indent + after, index);
    for (let at = index + 1; at < next; at++) add(lines[at], at);
    // A comma behind the formula stays on its line
    const [, comma, rest] = last.slice(end + 2).match(/^([.,;:，。；：]?)\s*(.*?)\s*$/)!;
    if (comma || !isEmpty(last.slice(0, end))) add(last.slice(0, end) + comma, next);
    add(`${indent}$$`, next);

    if (rest) lines[next] = indent + rest;
    index = rest ? next - 1 : next;
  }
  return { source: result.join('\n'), origins, openFormulas };
}

const EAST_ASIAN = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\u3000-\\u303f\\uff01-\\uff60]';
const LINE_BREAK = new RegExp(`(?<=${EAST_ASIAN}[“”‘’…—]*)[ \\t]*[\\r\\n]+[ \\t]*(?=[“”‘’…—]*${EAST_ASIAN})`, 'gu');

/** Where the title of a box such as "[!TIP] 标题" ends, which its line break says. */
const endOfTitle = ({ children: [first] }: Blockquote) =>
  first?.type === 'paragraph' && toString(first).startsWith('[!') ? first.children.find((node) => node.type === 'break' || (node.type === 'text' && /[\r\n]/.test(node.value))) : undefined;

/** Browsers draw a line break as a space, which does not belong between Chinese or Japanese letters and marks. */
function joinLines(tree: Root) {
  const titles = new Set<Node | undefined>();
  visit(tree, (node, index, parent) => {
    if (node.type === 'blockquote') titles.add(endOfTitle(node));
    if (node.type !== 'text' || !/[\r\n]/.test(node.value)) return;
    const wordsAt = (place: number) => toString((parent as Paragraph).children[place], { includeImageAlt: false });
    const title = titles.has(node) ? node.value.match(/^.*[\r\n]+/)![0] : '';
    const [before, after] = [title ? '' : wordsAt(index! - 1).slice(-1), wordsAt(index! + 1).slice(0, 1)];
    const joined = (before + node.value.slice(title.length) + after).replace(LINE_BREAK, '');
    node.value = title + joined.slice(before.length, joined.length - after.length);
  });
}

export function readTree(text: string): MarkdownTree {
  const { source, origins, openFormulas } = arrangeFormulas(cutComments(text));
  const lineAt = ({ line } = { line: 1 }) => (origins ? origins[line - 1] : line);

  const tree = textParser.runSync(textParser.parse(source)) as Root;
  pairTags(tree, readWords);
  joinLines(tree);
  return { tree, source, lineOf: ({ position }) => lineAt(position?.start), lastLineOf: ({ position }) => lineAt(position?.end), openFormulas };
}

/** "Über uns" is at #über-uns, and a second heading with the same text at #über-uns-1. */
export function idsOfHeadings(tree: Root): Map<Heading, string> {
  // Names that the page itself uses
  const used = new Map([['root', 1], ['prism-data', 1]]);
  const ids = new Map<Heading, string>();

  visit(tree, 'heading', (node) => {
    const text = toString(node, { includeImageAlt: false });
    const id = text.toLowerCase().trim().replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '').replace(/\s/g, '-') || 'section';
    const count = used.get(id) ?? 0;
    used.set(id, count + 1);
    ids.set(node, count ? `${id}-${count}` : id);
  });
  return ids;
}

/** Words from the middle of a text. Only their line is known there. */
function readWords(text: string, line: number): PhrasingContent[] {
  const words = readLine(text);
  const above = line - 1 + text.slice(0, text.search(/\S/)).split('\n').length - 1;
  for (const word of words) {
    visit(word, (node: Node) => {
      if (!node.position) return;
      const [start, end] = [node.position.start, node.position.end].map((point) => ({ line: above + point.line, column: 1 }));
      node.position = { start, end };
    });
  }
  return words;
}

/** The words of a text that goes on one line, such as an entry of a list. */
export function readLine(text: string): PhrasingContent[] {
  const tree = lineParser.runSync(lineParser.parse(text.trim())) as Root;
  pairTags(tree, readLine);
  joinLines(tree);

  return tree.children.flatMap((node, index): PhrasingContent[] => {
    if (node.type !== 'paragraph') return [];
    return index ? [{ type: 'text', value: ' ' }, ...node.children] : node.children;
  });
}
