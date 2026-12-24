import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { arrangeBlocks } from './arrange.ts';
import { attempt, Refusal, type EditResult } from './result.ts';
import { applyEdits, findFrontMatter, isBlank, lineEnd, lineStart, openText, withNewline, type Range } from './text.ts';

/** One top-level block: whole lines, without the line ending of the last one. */
export interface MarkdownBlock extends Range {
  /** `heading`, `paragraph`, `list`, `code`, `html`, `table`, `definition` and so on. */
  type: string;
  text: string;
}

/** Blocks from `from` up to but not including `to`. */
export interface BlockRange {
  from: number;
  to: number;
}

const parser = unified().use(remarkParse).use(remarkGfm);

function readBlocks(text: string, offset = 0): MarkdownBlock[] {
  let previousEnd = offset;
  return parser.parse(text.slice(offset)).children.map((node) => {
    // The parser counts link definitions right above an underlined heading as part of that heading.
    const isLate = offset + node.position!.start.offset! < previousEnd;
    const first = isLate ? previousEnd + text.slice(previousEnd).search(/\S/) : offset + node.position!.start.offset!;
    const start = lineStart(text, first);
    const last = offset + node.position!.end.offset!;
    const end = last + (/^[^\r\n]*/.exec(text.slice(last))?.[0].length ?? 0);
    previousEnd = end;
    return { type: node.type, start, end, text: text.slice(start, end) };
  });
}

const bodyStart = (text: string) => findFrontMatter(text)?.end ?? 0;

/** The top-level blocks of a page. Between them are only blank lines; front matter is not a block. */
export function splitMarkdown(source: string): MarkdownBlock[] {
  const offset = source.startsWith('\uFEFF') ? 1 : 0;
  // A last line without a line ending can read as another block, so edits and this have to look at the same text
  const { text } = openText(source);
  return readBlocks(text, bodyStart(text)).map(({ type, ...block }) => {
    const [start, end] = [block.start + offset, Math.min(block.end + offset, source.length)];
    return { type, start, end, text: source.slice(start, end) };
  });
}

/** Two lists that become neighbours turn into one list, as they do in any Markdown text. Nothing else may merge. */
function readsAs(found: MarkdownBlock[], wanted: MarkdownBlock[]): boolean {
  let next = 0;
  const allFit = found.every((block) => {
    let rest = block.text;
    do {
      const part = wanted[next];
      if (part?.type !== block.type || !rest.startsWith(part.text)) return false;
      rest = rest.slice(part.text.length).replace(/^\s*[\r\n]/, '');
      next++;
    } while (rest !== '' && block.type === 'list');
    return rest === '';
  });
  return allFit && next === wanted.length;
}

function rearrange(source: string, makeOrder: (count: number) => (number | string)[]): EditResult {
  return attempt(() => {
    const { text, newline, close } = openText(source);
    const blocks = readBlocks(text, bodyStart(text));
    const order = makeOrder(blocks.length).map((item) => (typeof item === 'string' ? withNewline(item, newline) : item));
    const wanted = order.flatMap((item) => (typeof item === 'string' ? readBlocks(item) : [blocks[item]]));
    const ranges = blocks.map(({ start, end }) => ({ start, end: lineEnd(text, end) }));

    // The second try adds a blank line where the file has none and the blocks need one.
    for (const apart of [false, true]) {
      const lastLine = text.slice(lineStart(text, Math.max(text.length - 1, 0)));
      const edit =
        blocks.length > 0
          ? arrangeBlocks(text, ranges, order, { newline, spacing: newline, fixedSpacing: true, apart })
          : { start: text.length, end: text.length, text: order.map((item) => (isBlank(lastLine) ? '' : newline) + item + newline).join('') };
      const result = applyEdits(text, [edit]);
      if (bodyStart(result) === bodyStart(text) && readsAs(readBlocks(result, bodyStart(result)), wanted)) return close(result);
    }
    throw new Refusal('blocks-merge');
  });
}

const trimLines = (text: string) => text.replace(/^([ \t]*[\r\n])+/, '').replace(/[ \t\r\n]+$/, '');

function checkRange(from: number, to: number, count: number): void {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > to || to > count) {
    throw new Refusal('not-found', `block ${from}`);
  }
}

/**
 * Puts new text in place of a block or of a range of blocks. An empty range inserts before that block, and empty text
 * deletes. All other blocks and the space between them stay as they are, byte for byte.
 */
export function editMarkdown(source: string, at: number | BlockRange, newBlock: string): EditResult {
  const { from, to } = typeof at === 'number' ? { from: at, to: at + 1 } : at;
  const text = trimLines(newBlock);
  return rearrange(source, (count) => {
    checkRange(from, to, count);
    const all = Array.from({ length: count }, (_, i): number | string => i);
    return all.toSpliced(from, to - from, ...(text ? [text] : []));
  });
}

/** Moves a block, so that it is the one at position `to` afterwards. */
export function moveMarkdownBlock(source: string, from: number, to: number): EditResult {
  return rearrange(source, (count) => {
    checkRange(from, from + 1, count);
    checkRange(to, to + 1, count);
    const others = Array.from({ length: count }, (_, i) => i).toSpliced(from, 1);
    return others.toSpliced(to, 0, from);
  });
}
