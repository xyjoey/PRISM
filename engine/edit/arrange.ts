import { applyEdits, cutLines, isBlank, type Range, type TextEdit } from './text.ts';

/** The longest run of kept blocks that are still in their old order. Only the others have to move. */
function stayingBlocks(kept: number[]): number[] {
  const longest = (runs: number[][]) => runs.reduce((best, run) => (run.length > best.length ? run : best), []);
  const runs: number[][] = [];
  for (const block of kept) runs.push([...longest(runs.filter((run) => run[run.length - 1] < block)), block]);
  return longest(runs);
}

const trimAbove = (gap: string) => (isBlank(gap) ? '' : gap.replace(/^([ \t]*(\r\n|\n|\r))+/, ''));
const trimBelow = (gap: string) => (isBlank(gap) ? '' : gap.replace(/(\r\n|\n|\r(?!\n))\s+$/, '$1'));

/** One gap out of several. Comments in them are kept. */
function joinGaps(gaps: string[], blankLine: string): string {
  const notes = gaps.filter((gap) => !isBlank(gap));
  if (notes.length > 0) return notes.reduce((all, note) => trimBelow(all) + blankLine + trimAbove(note));
  return gaps.reduce((longest, gap) => (gap.length > longest.length ? gap : longest), '');
}

export interface BlockStyle {
  newline: string;
  /** What starts a comment line. */
  mark?: '#' | '%';
  /** Text between a new block and its neighbour, where the file has no habit of its own. */
  spacing: string;
  /** Use `spacing` whatever the file does. */
  fixedSpacing?: boolean;
  /** Keep a blank line around changed places, even where the file has none. */
  apart?: boolean;
}

/**
 * Puts blocks of whole lines in a new order. In `order` a number keeps that block and a string is a new one. Blocks
 * that can stay do stay, with all text between them. A new block takes the place of a removed one if there is one.
 */
export function arrangeBlocks(text: string, blocks: Range[], order: (number | string)[], style: BlockStyle): TextEdit {
  if (order.length === 0) return cutBlocks(text, blocks);

  const { newline, mark } = style;
  const { start } = blocks[0];
  const { end } = blocks[blocks.length - 1];
  const gaps = ['', ...blocks.slice(1).map((block, i) => text.slice(blocks[i].end, block.start)), ''];
  const spacing = (style.fixedSpacing ? undefined : gaps.slice(1, -1).find(isBlank)) ?? style.spacing;
  const staying = new Set(stayingBlocks(order.filter((item) => typeof item === 'number')));

  let result = '';
  let last = -1;
  let fresh: string[] = [];

  const closed = (block: string) => (/[\r\n]$/.test(block) ? block : block + newline);
  const endsInComment = (before: string) => mark !== undefined && new RegExp(`(^|[\\r\\n])[ \\t]*${mark}(?!:)[^\\r\\n]*(\\r\\n|\\n|\\r)$`).test(before);
  // Without a blank line, a comment below one block would become the comment above the next one.
  const guard = (gap: string) => (result && !gap && (style.apart || endsInComment(result)) ? newline : gap);

  const fillGap = (next: number) => {
    const between = gaps.slice(last + 1, next + 1);
    const removed = between.length - 1;
    if (removed === 0 && fresh.length === 0) {
      result += between[0];
      return;
    }

    fresh.forEach((block, i) => {
      if (result) result = closed(result);
      result += guard(i < removed ? between[i] : result && spacing) + closed(block);
    });

    let rest = joinGaps(between.slice(Math.min(removed, fresh.length)), newline);
    if (last < 0 && fresh.length === 0) rest = trimAbove(rest);
    if (last < 0 && removed === 0) rest = spacing;
    result += next === blocks.length ? trimBelow(rest) : guard(rest);
  };

  for (const item of order) {
    if (typeof item === 'string') {
      fresh.push(item);
    } else if (!staying.has(item)) {
      fresh.push(text.slice(blocks[item].start, blocks[item].end));
    } else {
      fillGap(item);
      result += text.slice(blocks[item].start, blocks[item].end);
      last = item;
      fresh = [];
    }
  }
  fillGap(blocks.length);

  return { start, end, text: result };
}

function cutBlocks(text: string, blocks: Range[]): TextEdit {
  const cuts = blocks.map((block) => cutLines(text, block));
  const start = Math.min(...cuts.map((cut) => cut.start));
  const end = Math.max(...cuts.map((cut) => cut.end));
  const inside = cuts.map((cut) => ({ start: cut.start - start, end: cut.end - start, text: '' }));
  return { start, end, text: applyEdits(text.slice(start, end), inside) };
}

export interface InlineItem {
  /** The old item that this one comes from, or -1. */
  from: number;
  text: string;
}

export interface InlineStyle {
  newline: string;
  /** What starts a comment. */
  mark: '#' | '%';
}

interface Cell {
  /** Space and comments before the item. */
  lead: string;
  /** Up to and including the comma, or empty if there is none. */
  comma: string;
  /** A comment behind it on the same line. */
  note: string;
}

export function skipSpace(text: string, at: number, mark: string): number {
  let next = at;
  while (next < text.length) {
    if (text[next] === mark) while (next < text.length && text[next] !== '\n' && text[next] !== '\r') next++;
    else if (/\s/.test(text[next])) next++;
    else break;
  }
  return next;
}

function readCells(text: string, area: Range, items: Range[], mark: string): { cells: Cell[]; rest: string } {
  let at = area.start;
  const cells = items.map((item) => {
    const lead = text.slice(at, item.start);
    const next = skipSpace(text, item.end, mark);
    at = text[next] === ',' ? next + 1 : item.end;
    const comma = text.slice(item.end, at);

    let noteEnd = at;
    while (text[noteEnd] === ' ' || text[noteEnd] === '\t') noteEnd++;
    if (text[noteEnd] === mark) while (noteEnd < area.end && text[noteEnd] !== '\n' && text[noteEnd] !== '\r') noteEnd++;
    else noteEnd = at;
    const note = text.slice(at, noteEnd);
    at = noteEnd;
    return { lead, comma, note };
  });
  return { cells, rest: text.slice(at, area.end) };
}

/**
 * Puts the comma-separated items between two brackets in a new order and returns the new text between the brackets.
 * A moved item takes along the comments before it and the comment behind it. Comments before a removed item stay.
 */
export function arrangeInline(text: string, area: Range, items: Range[], order: InlineItem[], style: InlineStyle): string {
  const { newline, mark } = style;
  const { cells, rest } = readCells(text, area, items, mark);
  const kept = new Set(order.map((item) => item.from));
  const isBroken = (lead: string) => /[\r\n]/.test(lead);

  const broken = cells.map((cell) => cell.lead).filter(isBroken).pop();
  const between = broken === undefined ? (cells[1]?.lead ?? ' ') : newline + (/[ \t]*$/.exec(broken)?.[0] ?? '');
  const first = cells[0] && !isBroken(cells[0].lead) ? cells[0].lead : broken === undefined ? '' : between;
  const endsWithComma = cells.length > 0 && cells[cells.length - 1].comma !== '';

  let orphans = '';
  const addOrphans = (rest: string) => (orphans && !/^[ \t]*[\r\n]/.test(rest) ? orphans + newline + rest : orphans + rest);
  cells.forEach((cell, i) => {
    if (!kept.has(i)) {
      if (cell.lead.includes(mark)) orphans += cell.lead.trimEnd();
    } else {
      cell.lead = addOrphans(cell.lead);
      orphans = '';
    }
  });

  let result = '';
  let inComment = false;
  const add = (piece: string) => {
    result += inComment && !/^[\r\n]/.test(piece) ? newline + piece : piece;
  };

  order.forEach((item, i) => {
    const cell: Cell | undefined = cells[item.from];
    const isLast = i === order.length - 1;
    const ownLead = cell && (isBroken(cell.lead) || (item.from > 0 && i > 0));
    add(ownLead ? cell.lead : i === 0 ? first : between);
    result += item.text;

    const comma = cell?.comma || ',';
    const beforeComma = comma.slice(0, -1).trimEnd();
    result += isLast && !endsWithComma ? beforeComma : comma;
    result += cell?.note ?? '';
    inComment = Boolean(cell?.note) || (isLast && !endsWithComma && beforeComma.includes(mark));
  });

  add(addOrphans(rest));
  return result;
}
