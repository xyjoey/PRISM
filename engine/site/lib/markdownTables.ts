// "Table 1: Errors" above or below a table becomes its caption.
import type { PhrasingContent, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { SKIP, visit } from 'unist-util-visit';
import { tagged } from './markdownTags.ts';

/** "Table:" by itself only says what the paragraph is for, as in Pandoc. */
const LABEL = /^(?:Table|Tab\.|Tabelle|Tableau|表格?)\s*(\d+(?:\.\d+)*[a-z]?)?\s*[:：.]\s*/i;

function readCaption(paragraph: RootContent | undefined): RootContent | undefined {
  if (paragraph?.type !== 'paragraph') return undefined;
  const [first, ...others] = paragraph.children;
  const [start, number] = toString(paragraph).match(LABEL) ?? [];
  if (!start) return undefined;
  // "**Table 1.** Errors" has a look of its own
  if (first.type !== 'text' || !first.value.startsWith(start)) return number ? tagged('figcaption', paragraph.children) : undefined;

  const label = start.trimEnd();
  const name: PhrasingContent[] = number ? [{ type: 'strong', children: [{ type: 'text', value: label }] }] : [];
  return tagged('figcaption', [...name, { type: 'text', value: first.value.slice((number ? label : start).length) }, ...others]);
}

export function arrangeCaptions(tree: Root) {
  visit(tree, 'table', (table, index, parent) => {
    const siblings = parent!.children as RootContent[];
    for (const at of [index! - 1, index! + 1]) {
      // Between two tables, it belongs to the one below
      const caption = at > index! && siblings[at + 1]?.type === 'table' ? undefined : readCaption(siblings[at]);
      if (!caption) continue;
      const start = Math.min(at, index!);
      siblings.splice(start, 2, tagged('figure', [caption, table], { className: ['table-figure'] }));
      return [SKIP, start + 1];
    }
  });
}
