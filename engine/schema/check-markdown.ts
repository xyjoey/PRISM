// Finds what a Markdown text says and visitors do not get, as in posts from other blogs and from chat programs.
import type { Nodes } from 'mdast';
import { visit } from 'unist-util-visit';
import { decode } from '../site/lib/address.ts';
import { idsOfHeadings, type MarkdownTree } from '../site/lib/markdownReader.ts';
import type { Issue } from './issue.ts';

/** Elements that somebody wants to have an effect, and no List<String> */
const HTML = /^<(a|audio|br|button|center|details|div|embed|figure|figcaption|font|h[1-6]|hr|iframe|img|li|object|ol|p|picture|script|small|span|style|sub|summary|sup|svg|table|u|ul|video)\b[^>]*>?/i;
const NOTE = /(?<!\\)\[\^[^\]\s]+\]/g;
/** \(x^2\) and \[ x^2 \]. Without a sign or a single letter in them, somebody only wants to see the brackets. */
const FORMULA = /\\\(\s*([^]+?)\s*\\\)|\\\[\s*([^]+?)\s*\\\]/g;
const isFormula = (text: string) => /[\\^_=+<>{}|]|^\p{L}$/u.test(text);

const shorten = (text: string) => (text.length > 40 ? `${text.slice(0, 40)}…` : text).replace(/\s+/g, ' ');

/** Whether it is worth reading the text for this. */
export const mayHaveMistakes = (text: string) => /<[a-z]|\[\^|\\[([]|\|.*\|/i.test(text);

/** With `anchors`, links to places on the page are checked too. These are the ones outside of the text. */
export function findMistakes({ tree, source }: MarkdownTree, anchors?: string[]): Array<Pick<Issue, 'code' | 'params'> & { node: Nodes }> {
  const found: ReturnType<typeof findMistakes> = [];
  const add = (code: Issue['code'], node: Nodes, params: Issue['params']) => void found.push({ code, node, params });
  const ids = anchors && [...idsOfHeadings(tree).values()];
  const elements = new Set<string>();

  visit(tree, (node: Nodes) => {
    if (node.type === 'html') {
      const [tag, name] = node.value.trim().match(HTML) ?? [];
      // Once is enough for each kind of element
      if (tag && !elements.has(name)) add('html-as-text', node, { text: shorten(tag) });
      elements.add(name);
    } else if (node.type === 'text') {
      const written = node.position ? source.slice(node.position.start.offset, node.position.end.offset) : node.value;
      for (const [value] of written.matchAll(NOTE)) add('note-missing', node, { value });
      for (const [text, inLine, alone] of written.matchAll(FORMULA)) if (isFormula(inLine ?? alone)) add('formula-brackets', node, { text: shorten(text) });
    } else if (node.type === 'table') {
      const columns = node.children[0].children.length;
      for (const row of node.children) if (row.children.length > columns) add('table-cells', row, { count: row.children.length, columns });
    } else if (ids && node.type === 'link' && /^#./.test(node.url)) {
      if (![...ids, ...anchors, 'top'].includes(decode(node.url.slice(1)))) add('anchor-missing', node, { value: node.url });
    }
  });
  return found;
}
