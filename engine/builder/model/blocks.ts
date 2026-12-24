// Where the paragraphs, headings and lists of a text start in its file, in the order in which the page shows them.
import type { RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { readTree } from '../../site/lib/markdownReader.ts';
import { firstHeading, readPostFile } from '../../site/lib/postFiles.ts';
import { compact } from './targets.ts';

export interface Block {
  /** Counted from 0 */
  line: number;
  /** Letters and digits only, to recognise it on the page */
  text: string;
  /** Lines of the points of a list or the rows of a table */
  parts?: number[];
}

/** A text that a page shows, with its blocks */
export interface ShownText {
  file: string;
  blocks: Block[];
}

const isDrawn = ({ type }: RootContent) => type !== 'definition' && type !== 'footnoteDefinition';

export function blocksOf(text: string, isPost: boolean): Block[] {
  const post = isPost ? readPostFile(text) : undefined;
  if (post && !post.ok) return [];
  const body = post ? post.body : text;
  const above = text.slice(0, text.length - body.length).split('\n').length - 1;
  const { tree, lineOf } = readTree(body);

  const heading = post && firstHeading(body);
  // The page shows this heading as the title of the post
  const isTitle = heading && [undefined, '', heading.text].includes(post.settings.title as string | undefined);
  return tree.children.filter(isDrawn).slice(isTitle ? 1 : 0).map((node) => {
    const parts: number[] = [];
    visit(node, (inner) => {
      if (inner.type === 'listItem' || inner.type === 'tableRow') parts.push(lineOf(inner) - 1 + above);
    });
    return { line: lineOf(node) - 1 + above, text: compact(toString(node, { includeImageAlt: false })), ...(parts.length > 0 && { parts }) };
  });
}
