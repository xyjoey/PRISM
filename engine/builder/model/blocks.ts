// Where the paragraphs, headings and lists of a text start in its file, in the order in which the page shows them.
import type { Nodes, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { readTree } from '../../site/lib/markdownReader.ts';
import { arrangeCaptions } from '../../site/lib/markdownTables.ts';
import { firstHeading, readPostFile } from '../../site/lib/postFiles.ts';
import { compact } from './compact.ts';

export interface Block {
  /** Counted from 0 */
  line: number;
  /** Letters and digits only, to recognise it on the page */
  text: string;
  /** Lines of the points of a list or the rows of a table */
  parts?: number[];
}

/** The blocks of a text, and the lines of its footnotes by their names */
export interface Lines {
  blocks: Block[];
  notes: Record<string, number>;
}

/** A text that a page shows */
export interface ShownText extends Lines {
  file: string;
}

const isDrawn = ({ type }: RootContent) => type !== 'definition' && type !== 'footnoteDefinition';

/** The title of a table stands above it on the page, also if it is below it in the text. */
function inOrder(tree: Root): RootContent[] {
  const all = [...tree.children];
  arrangeCaptions(tree);
  const kept = new Set(tree.children);
  return tree.children.flatMap((node) => {
    if (all.includes(node)) return [node];
    const at = all.indexOf((node as unknown as Root).children[1]);
    const title = [all[at - 1], all[at + 1]].find((other) => other && !kept.has(other))!;
    kept.add(title);
    return [title, all[at]];
  });
}

export function linesOf(text: string, isPost: boolean): Lines {
  const post = isPost ? readPostFile(text) : undefined;
  if (post && !post.ok) return { blocks: [], notes: {} };
  const body = post ? post.body : text;
  const above = text.slice(0, text.length - body.length).split('\n').length - 1;
  const { tree, lineOf } = readTree(body);

  const heading = post && firstHeading(body);
  // The page shows this heading as the title of the post
  const isTitle = heading && [undefined, '', heading.text].includes(post.settings.title as string | undefined);
  const lineIn = (node: Nodes) => lineOf(node) - 1 + above;
  const blocks = inOrder(tree).filter(isDrawn).slice(isTitle ? 1 : 0).map((node) => {
    const parts: number[] = [];
    visit(node, (inner) => {
      if (inner.type === 'listItem' || inner.type === 'tableRow') parts.push(lineIn(inner));
    });
    return { line: lineIn(node), text: compact(toString(node, { includeImageAlt: false })), ...(parts.length > 0 && { parts }) };
  });
  const notes: Record<string, number> = {};
  visit(tree, 'footnoteDefinition', (node) => {
    notes[node.identifier] ??= lineIn(node);
  });
  return { blocks, notes };
}
