// What the buttons and keys of a text do: from a text with its selection to the next one.
import { isInCode, readLines } from './highlight.ts';

/** A text with its cursor, or with a selection from `start` to `end`. */
export interface Writing {
  text: string;
  start: number;
  end: number;
}

/** Signs at the start of a line that make it a heading, a point of a list or a quote */
const BLOCK = /^([ \t]*)(#{1,6}[ \t]+|[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|\d{1,9}[.)][ \t]+|>[ \t]?)/;
const POINT = /^([ \t]*)([-*+]|(\d{1,9})([.)]))([ \t]+)(\[[ xX]\][ \t]+)?/;
const QUOTE = /^(?:[ \t]*>[ \t]?)+/;
const ADDRESS = /^(?:https?:\/\/|mailto:)\S+$/i;
/** The start of an address, which may still wait for its rest */
const SCHEME = /^\s*(?:https?:\/\/|mailto:)/i;

export const isAddress = (text: string) => ADDRESS.test(text.trim());

/** An address between the brackets of a link, which a space or a single bracket would end */
export const inBrackets = (address: string) => {
  const signs = /^(?:[^()]|\([^()]*\))*$/.test(address) ? /\s/g : /[()\s]/g;
  return address.trim().replace(signs, (sign) => `%${sign.charCodeAt(0).toString(16).padStart(2, '0')}`);
};

const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (text: string, at: number) => (text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at));
const put = ({ text, start, end }: Writing, words: string): Writing => ({ text: text.slice(0, start) + words + text.slice(end), start: start + words.length, end: start + words.length });

export const insertText = put;

interface Piece {
  start: number;
  end: number;
}

/** The parts of a selection that can have marks around them: one in each line, without the signs and spaces at its ends. */
function piecesOf({ text, start, end }: Writing): Piece[] {
  const pieces: Piece[] = [];
  for (let from = start; from <= end; from = lineEnd(text, from) + 1) {
    const first = lineStart(text, from);
    const [signs = ''] = BLOCK.exec(text.slice(first, lineEnd(text, from))) ?? [];
    const a = Math.max(from, first + signs.length);
    const b = Math.min(end, lineEnd(text, from));
    const words = text.slice(a, b);
    if (words.trim()) pieces.push({ start: a + words.length - words.trimStart().length, end: b - (words.length - words.trimEnd().length) });
  }
  return pieces;
}

const runBefore = (text: string, at: number, sign: string) => {
  let count = 0;
  while (at - count > 0 && text[at - count - 1] === sign) count++;
  return count;
};
const runAfter = (text: string, at: number, sign: string) => {
  let count = 0;
  while (text[at + count] === sign) count++;
  return count;
};

/** The piece without the signs in it, and how many of them it has on both sides */
function signsOf(text: string, { start, end }: Piece, sign: string): Piece & { count: number } {
  const [inFront, behind] = [runAfter(text.slice(0, end), start, sign), runBefore(text.slice(start), end - start, sign)];
  const isAll = inFront >= end - start;
  const inner = isAll ? { start, end } : { start: start + inFront, end: end - behind };
  return { ...inner, count: Math.min(3, runBefore(text, inner.start, sign), runAfter(text, inner.end, sign)) };
}

/** One star is italic, two are bold and three are both. */
const holds = (count: number, mark: string) => (mark === '**' ? count >= 2 : mark === '*' ? count % 2 === 1 : count > 0);

/** Puts marks around the selected words in each line, or takes them away. Without a selection, it writes an example to type over. */
export function toggleMark(writing: Writing, mark: '**' | '*' | '`', example: string): Writing {
  const { text, start } = writing;
  const sign = mark[0];
  const pieces = piecesOf(writing);

  if (pieces.length === 0) {
    const from = lineStart(text, start);
    // At the end inside of marked words, the button leaves them
    const runs = [...text.slice(from, lineEnd(text, start)).matchAll(sign === '`' ? /(`)([^`]+)`/g : /(\*{1,3})(?![\s*])(.*?[^\s*])\1/g)];
    const run = runs.find(({ index, 0: all, 1: signs }) => holds(signs.length, mark) && start > from + index + signs.length && start === from + index + all.length - signs.length);
    if (run) return { text, start: start + run[1].length, end: start + run[1].length };
    const next = put(writing, mark + example + mark);
    return { ...next, start: next.start - mark.length - example.length, end: next.start - mark.length };
  }

  const found = pieces.map((piece) => signsOf(text, piece, sign));
  const isOn = found.every(({ count }) => holds(count, mark));
  if (isOn && found.length === 1 && text.slice(found[0].start, found[0].end) === example && found[0].count === mark.length) {
    return put({ text, start: found[0].start - mark.length, end: found[0].end + mark.length }, '');
  }

  let result = '';
  let done = 0;
  const ends: Piece[] = [];
  for (const { start: a, end: b, count } of found) {
    const next = holds(count, mark) === isOn ? Math.max(0, count + (isOn ? -mark.length : mark.length)) : count;
    result += text.slice(done, a - count) + sign.repeat(next);
    const from = result.length;
    result += text.slice(a, b);
    ends.push({ start: from, end: result.length });
    result += sign.repeat(next);
    done = b + count;
  }
  return { text: result + text.slice(done), start: ends[0].start, end: ends.at(-1)!.end };
}

const kindOf = (mark: string) => (/^\d/.test(mark) ? 'number' : mark.trim());

/** Makes headings, points of a list or quotes out of the selected lines, or plain lines again. One kind takes the place of the other. */
export function toggleBlock({ text, start, end }: Writing, mark: string): Writing {
  const from = lineStart(text, start);
  // A selection that ends at the start of a line does not mean this line
  const to = lineEnd(text, end > start && text[end - 1] === '\n' ? end - 1 : end);
  const lines = text.slice(from, to).split('\n');
  const isOnly = lines.length === 1;
  const hasMark = (line: string) => kindOf(BLOCK.exec(line)?.[2] ?? '') === kindOf(mark);
  const meant = lines.filter((line) => isOnly || line.trim());
  const isOn = meant.every(hasMark);
  const isList = /^[-\d]/.test(mark);

  let number = 0;
  const next = lines.map((line) => {
    if (!isOnly && !line.trim()) return line;
    const [signs = '', indent = ''] = BLOCK.exec(line) ?? [];
    const own = kindOf(mark) === 'number' ? `${++number}. ` : mark;
    return (isList || isOn ? indent : '') + (isOn ? '' : own) + line.slice(signs.length);
  });

  // Right below a paragraph, a list would become part of it, and so would a paragraph right below a list
  const above = text.slice(0, Math.max(0, from - 1)).split('\n').at(-1)!;
  const below = to < text.length ? text.slice(to + 1, lineEnd(text, to + 1)) : '';
  const before = !isOn && from > 0 && above.trim() && !hasMark(above) ? '\n' : '';
  const after = !isOn && below.trim() && !hasMark(below) ? '\n' : '';
  const written = next.join('\n');
  const first = from + before.length;
  const result = text.slice(0, from) + before + written + after + text.slice(to);
  if (start !== end) return { text: result, start: first, end: first + written.length };
  const at = Math.max(first, start + before.length + written.length - (to - from));
  return { text: result, start: at, end: at };
}

interface Point {
  indent: number;
  /** Where the words of the point start */
  width: number;
  number?: number;
}

const pointIn = (line: string): Point | undefined => {
  const [all, indent, , number, , , box = ''] = POINT.exec(line) ?? [];
  return all === undefined ? undefined : { indent: indent.length, width: all.length - box.length, ...(number && { number: Number(number) }) };
};

/** Enter in a list or quote starts the next point, and in an empty one it ends the list. Nothing if Enter does what it always does. */
export function continueBlock(writing: Writing): Writing | undefined {
  const { text, start, end } = writing;
  if (start !== end || isInCode(text, start)) return undefined;
  const from = lineStart(text, start);
  const line = text.slice(from, lineEnd(text, start));
  const [quote = ''] = QUOTE.exec(line) ?? [];
  const point = POINT.exec(line.slice(quote.length));
  const signs = quote + (point?.[0] ?? '');
  if (!signs.trim() || start < from + signs.length) return undefined;

  if (!line.slice(signs.length).trim()) {
    const outer = point && point[1].length > 0 ? changeIndent(writing, false) : undefined;
    if (outer && outer.text !== text) return outer;
    // Without an empty line, the next words would still belong to the point or quote above
    const above = text.slice(lineStart(text, from - 1), Math.max(0, from - 1)).replace(QUOTE, '');
    const rest = point ? quote : '';
    return put({ text, start: from, end: from + line.length }, (from > 0 && above.trim() ? `${rest.trimEnd()}\n` : '') + rest);
  }

  const [, indent, sign, number, dot, space, box] = point ?? [];
  const next = point ? `${indent}${number ? `${Number(number) + 1}${dot}` : sign}${space}${box ? '[ ] ' : ''}` : '';
  const behind = start + /^[ \t]*/.exec(text.slice(start))![0].length;
  return put({ text, start, end: behind }, `\n${quote}${next}`);
}

/** Tab makes a point of a list part of the one above, and Shift+Tab takes it out again. Nothing outside of lists. */
export function changeIndent({ text, start, end }: Writing, isDeeper: boolean): Writing | undefined {
  const from = lineStart(text, start);
  const to = lineEnd(text, end);
  const above = text.slice(0, from).split('\n').slice(0, -1);
  const lines = text.slice(from, to).split('\n');
  if (!lines.every((line) => pointIn(line)) || isInCode(text, start)) return undefined;

  const first = pointIn(lines[0])!;
  const points = above.slice(above.findLastIndex((line) => line.trim() && !/^\s/.test(line) && !pointIn(line)) + 1).map(pointIn).filter((point) => point !== undefined);
  const target = isDeeper
    ? points.findLast(({ indent }) => indent <= first.indent)?.width
    : points.findLast(({ indent }) => indent < first.indent)?.indent ?? 0;
  const step = target === undefined || (isDeeper && target <= first.indent) ? 0 : target - first.indent;
  if (step === 0) return { text, start, end };

  const written: Point[] = [...points];
  const next = lines.map((line) => {
    const point = pointIn(line)!;
    const indent = Math.max(0, point.indent + step);
    // Numbers go on from the point before on the same level
    const before = written.slice(written.findLastIndex((other) => other.indent < indent) + 1).findLast((other) => other.indent === indent);
    const number = point.number === undefined ? undefined : (before?.number ?? 0) + 1;
    written.push({ ...point, indent, width: point.width + step, ...(number && { number }) });
    const words = line.slice(point.indent);
    return ' '.repeat(indent) + (number ? words.replace(/^\d+/, String(number)) : words);
  });
  const result = next.join('\n');
  const shift = next[0].length - lines[0].length;
  return { text: text.slice(0, from) + result + text.slice(to), start: Math.max(from, start + shift), end: Math.max(from, end + result.length - (to - from)) };
}

/** Makes a link out of the selected words, or out of a selected address. */
export function addLink(writing: Writing, example: string): Writing {
  const { text, start, end } = writing;
  const selected = text.slice(start, end);
  if (isAddress(selected)) {
    const next = put(writing, `[${example}](${inBrackets(selected)})`);
    return { text: next.text, start: start + 1, end: start + 1 + example.length };
  }
  const words = selected || example;
  const next = put(writing, `[${words}](https://)`);
  return { text: next.text, start: next.start - 'https://)'.length, end: next.start - 1 };
}

/** An address that is pasted on words makes a link out of them. On another address, also on that of a link, it takes its place. */
export function linkTo(writing: Writing, address: string): Writing | undefined {
  const { text, start, end } = writing;
  const words = text.slice(start, end);
  const isInLink = /\]\([^()\s]*$/.test(text.slice(lineStart(text, start), start));
  if (!words.trim() || /\n/.test(words) || isInLink || SCHEME.test(words) || !isAddress(address)) return undefined;
  const [, before, inner, after] = /^(\s*)(.*?)(\s*)$/.exec(words)!;
  return put(writing, `${before}[${inner}](${inBrackets(address)})${after}`);
}

/** Puts a block in the place of a part of a text, and the cursor behind it or on the part of it from `select`. */
function putBlock(text: string, { start, end }: Piece, block: string, select: [number, number] = [block.length + 2, block.length + 2]): Writing {
  const [above, below] = [text.slice(0, start).trimEnd(), text.slice(end).replace(/^\s*\n|^\s+$/, '')];
  const before = above ? `${above}\n\n` : '';
  return { text: `${before}${block}\n\n${below}`, start: before.length + select[0], end: before.length + select[1] };
}

/** Puts something into a paragraph of its own. It never cuts a sentence, a selection or code in two, but goes behind it. */
export function insertBlock({ text, end }: Writing, block: string, select?: [number, number]): Writing {
  let from = lineStart(text, end);
  let to = lineEnd(text, end);
  if (isInCode(text, end)) {
    const lines = readLines(text);
    const behind = lines.findIndex(({ kind }, index) => index >= text.slice(0, end).split('\n').length && kind === 'text');
    from = to = behind < 0 ? text.length : text.split('\n').slice(0, behind).join('\n').length;
  } else if (text.slice(from, end).trim()) from = to;
  else if (text.slice(end, to).trim()) to = from;
  return putBlock(text, { start: from, end: to }, block, select);
}

/** A sign for the start and the end of code that is not in the code itself */
export const fenceFor = (code: string) => '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map(([ticks]) => ticks.length + 1)));

/** Makes code or a formula out of the selected words, or writes an example to type over. */
export function addSource(writing: Writing, kind: 'code' | 'formula', example: string): Writing {
  const { text, start, end } = writing;
  const from = lineStart(text, start);
  const [signs = ''] = BLOCK.exec(text.slice(from, lineEnd(text, start))) ?? [];
  // Words that are code or a formula inside of their line already leave their signs behind
  const selected = isInCode(text, start) ? '' : text.slice(start, end).replace(/^\s*\n|\s+$/g, '').replace(/^(`+|\$+)([^`$]+)\1$/, '$2');
  const words = selected || example;
  const fence = kind === 'code' ? fenceFor(words) : '$$';
  const head = `${fence}${kind === 'code' && !selected ? 'python' : ''}\n`;
  const block = `${head}${words}\n${fence}`;
  if (!selected) return insertBlock(writing, block, [head.length, head.length + words.length]);
  const rest = text[end - 1] === '\n' ? 0 : /^ */.exec(text.slice(end))![0].length;
  return putBlock(text, { start: start === from + signs.length ? from : start, end: end + rest }, block, [head.length + words.length, head.length + words.length]);
}

/** Puts the selected lines into a box, or writes an example to type over. The head is such as "[!NOTE] Title". */
export function addBox(writing: Writing, head: string, example: string): Writing {
  const { text, start, end } = writing;
  const from = lineStart(text, start);
  const to = lineEnd(text, end > start && text[end - 1] === '\n' ? end - 1 : end);
  const words = start === end || isInCode(text, start) || isInCode(text, end) ? '' : text.slice(from, to).trim();
  const block = [head, ...(words || example).split('\n')].map((line) => `> ${line}`.trimEnd()).join('\n');
  return words ? putBlock(text, { start: from, end: to }, block, [block.length, block.length]) : insertBlock(writing, block, [block.length - example.length, block.length]);
}

/** Writes a formatted text at the cursor. A list, a heading or a table does not start or end in the middle of a line. */
export function insertFormatted({ text, start, end }: Writing, markdown: string): Writing {
  const isBlock = (line: string) => BLOCK.test(line) || /^\s*(?:\||```|\$\$)/.test(line);
  const words = markdown.trim();
  const lines = words.split('\n');
  const [before, after] = [text.slice(0, start), text.slice(end)];
  const startsApart = isBlock(lines[0]) && text.slice(lineStart(text, start), start).trim();
  const endsApart = isBlock(lines.at(-1)!) && text.slice(end, lineEnd(text, end)).trim();
  const head = (startsApart ? `${before.trimEnd()}\n\n` : before) + words;
  return { text: head + (endsApart ? `\n\n${after.trimStart()}` : after), start: head.length, end: head.length };
}

/** A sign for a note at the cursor, and the place for its words at the end */
export function addFootnote(writing: Writing, example: string): Writing {
  const number = Math.max(0, ...[...writing.text.matchAll(/\[\^(\d+)\]/g)].map(([, found]) => Number(found))) + 1;
  const { text } = put({ ...writing, start: writing.end }, `[^${number}]`);
  const isBelowNote = /\n\[\^[^\]]+\]:.*$/.test(text.trimEnd());
  const next = `${text.trimEnd()}${isBelowNote ? '\n' : '\n\n'}[^${number}]: ${example}`;
  return { text: `${next}\n`, start: next.length - example.length, end: next.length };
}

export interface PictureLine {
  start: number;
  end: number;
  /** What can be seen, for those who cannot see it */
  alt: string;
  address: string;
  caption: string;
}

/** The picture that stands alone in the line of the cursor. */
export function pictureAt(text: string, at: number): PictureLine | undefined {
  const start = lineStart(text, at);
  const line = text.slice(start, lineEnd(text, at));
  const [all, space, alt, address, caption = ''] = /^([ \t]*)!\[((?:\\.|[^\]\\])*)\]\([ \t]*(<[^>]*>|[^\s)]+)(?:[ \t]+"((?:\\.|[^"\\])*)")?[ \t]*\)[ \t]*$/.exec(line) ?? [];
  if (all === undefined) return undefined;
  const plain = (words: string) => words.replace(/\\(["\]\\[])/g, '$1');
  return { start: start + space.length, end: start + line.length, alt: plain(alt), address: address.replace(/^<|>$/g, ''), caption: plain(caption) };
}

export function writePicture({ alt, address, caption }: Pick<PictureLine, 'alt' | 'address' | 'caption'>): string {
  const flat = (words: string, signs: RegExp) => words.replace(/\s*\n\s*/g, ' ').replace(signs, String.raw`\$&`);
  return `![${flat(alt, /[[\]\\]/g)}](${/\s/.test(address) ? `<${address}>` : address}${caption ? ` "${flat(caption, /["\\]/g)}"` : ''})`;
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;

/** How long a text is. Addresses and signs do not count. */
export function lengthOf(text: string): { words: number; letters: number; minutes: number } {
  const plain = text.replace(/\]\([^)]*\)/g, ']').replace(/https?:\/\/\S+/g, ' ');
  const letters = plain.match(CJK)?.length ?? 0;
  const words = plain.replace(CJK, ' ').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  return { words, letters, minutes: Math.max(1, Math.round(words / 220 + letters / 400)) };
}
