// The few HTML elements that people take along from GitHub or their notes. All other HTML shows up as text.
import type { Html, Nodes, Parent, PhrasingContent, RootContent } from 'mdast';

/** Something that Markdown has no sign for. The name of its HTML element is in data.hName. */
export interface Tagged extends Parent {
  type: 'tagged';
  // An element around whole paragraphs only stands where they can stand
  children: PhrasingContent[];
}

declare module 'mdast' {
  interface PhrasingContentMap {
    tagged: Tagged;
  }
  interface RootContentMap {
    tagged: Tagged;
  }
}

export const tagged = (hName: string, children: RootContent[], hProperties: Record<string, string | boolean | string[]> = {}): Tagged => ({ type: 'tagged', data: { hName, hProperties }, children: children as PhrasingContent[] });

/** Only the bare elements count, so nothing in them can run or load something. */
const IN_TEXT = /(<\/?(?:sub|sup|kbd|mark|b|strong|i|em|s|del)>)/i;
const AROUND_TEXT = /(<(?:details(?:\s+open(?:="")?)?|summary)\s*>|<\/(?:details|summary)>)/i;
const BREAK = /^<br\s*\/?>$/i;
/** Lines behind a <br> are a paragraph for their author, but HTML for the parser. */
const STARTS_WITH_BREAK = /^\s*<br\s*\/?>/i;
/** The names that Markdown gives them */
const SAME: Record<string, string> = { b: 'strong', i: 'em', s: 'del' };

type Position = NonNullable<Html['position']>;

interface OpenElement {
  name: string;
  tag: string;
  children: RootContent[];
  start?: Position['start'];
}

/** Reads Markdown from the middle of a text, where it starts at the given line. */
type ReadWords = (text: string, line: number) => PhrasingContent[];

const nameOf = (tag: string) => tag.match(/\w+/)![0].toLowerCase();
const text = (value: string): RootContent => ({ type: 'text', value });

/** Text between tags in a block of HTML, which Markdown leaves as it is */
function wordsIn(value: string, parent: string, line: number, readWords: ReadWords): RootContent[] {
  if (!value.trim()) return [];
  const words = readWords(value, line);
  return parent === 'summary' ? words : [{ type: 'paragraph', children: words }];
}

/** Makes elements of the tags among the children of each node. A tag without its partner stays as text, so that every element ends. */
export function pairTags(node: Nodes, readWords: ReadWords) {
  if (!('children' in node)) return;
  for (const child of node.children) pairTags(child, readWords);
  if (!node.children.some(({ type }) => type === 'html')) return;

  const isInText = ['paragraph', 'heading', 'tableCell', 'emphasis', 'strong', 'delete', 'link', 'linkReference'].includes(node.type);
  const open: OpenElement[] = [{ name: '', tag: '', children: [] }];
  const add = (...children: RootContent[]) => open.at(-1)!.children.push(...children);
  const giveUp = () => {
    const { tag, children } = open.pop()!;
    add(text(tag), ...children);
  };

  const addTag = (tag: string, position?: Position) => {
    const name = nameOf(tag);
    if (!tag.startsWith('</')) {
      if (name === 'summary' && open.at(-1)!.name !== 'details') return add(text(tag));
      return void open.push({ name, tag, children: [], start: position?.start });
    }
    const at = open.findLastIndex((element) => element.name === name);
    if (at < 0) return add(text(tag));
    while (open.length > at + 1) giveUp();
    const { tag: first, children, start } = open.pop()!;
    const element = tagged(SAME[name] ?? name, children, /\sopen/i.test(first) ? { open: true } : {});
    add({ ...element, position: start && position && { start, end: position.end } });
  };

  for (const child of node.children as RootContent[]) {
    const { value, position } = child as Html;
    const pattern = isInText ? IN_TEXT : AROUND_TEXT;
    if (child.type !== 'html') add(child);
    else if (isInText && BREAK.test(value)) add({ type: 'break' });
    else if (!pattern.test(value) && (isInText || !STARTS_WITH_BREAK.test(value))) add(child);
    else {
      let line = position?.start.line ?? 1;
      for (const [index, piece] of value.split(pattern).entries()) {
        if (index % 2) addTag(piece, position);
        else if (piece) add(...wordsIn(piece, open.at(-1)!.name, line, readWords));
        line += piece.split('\n').length - 1;
      }
    }
  }
  while (open.length > 1) giveUp();
  (node.children as RootContent[]) = open[0].children;
}
