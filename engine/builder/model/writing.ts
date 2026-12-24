// What the buttons and keys of a text do: from a text with its selection to the next one.
import { isInCode, isSignOf, lineAt, QUOTE, readLines, type Line } from './highlight.ts';

/** A text with its cursor, or with a selection from `start` to `end`. */
export interface Writing {
  text: string;
  start: number;
  end: number;
}

/** Signs at the start of a line that make it a heading, a point of a list or a quote */
const BLOCK = /^([ \t]*)(#{1,6}[ \t]+|[-*+][ \t]+(?:\[[ xX]\][ \t]+)?|\d{1,9}[.)][ \t]+|>[ \t]?)/;
const POINT = /^([ \t]*)([-*+]|(\d{1,9})([.)]))([ \t]+)(\[[ xX]\][ \t]+)?/;
const ADDRESS = /^(?:https?:\/\/|mailto:)\S+$/i;
/** The start of an address, which may still wait for its rest */
const SCHEME = /^\s*(?:https?:\/\/|mailto:)/i;

export const isAddress = (text: string) => ADDRESS.test(text.trim());

/** An address between the brackets of a link, which a space or a single bracket would end */
export const inBrackets = (address: string) => {
  const signs = /^(?:[^()]|\([^()]*\))*$/.test(address) ? /\s/g : /[()\s]/g;
  return address.trim().replace(signs, (sign) => `%${sign.charCodeAt(0).toString(16).padStart(2, '0')}`);
};

/** Signs stand right at the words, and the spaces outside. */
export const around = (text: string, start: string, end = start) =>
  text.replace(/^(\s*)([^]*?)(\s*)$/, (all, before: string, words: string, after: string) => (words ? before + start + words + end + after : all));

const lineStart = (text: string, at: number) => text.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (text: string, at: number) => (text.indexOf('\n', at) < 0 ? text.length : text.indexOf('\n', at));
/** The signs of the quote or box that a line is in */
const quoteAt = (text: string, at: number) => QUOTE.exec(text.slice(lineStart(text, at), lineEnd(text, at)))?.[0] ?? '';
const put = ({ text, start, end }: Writing, words: string): Writing => ({ text: text.slice(0, start) + words + text.slice(end), start: start + words.length, end: start + words.length });

/** How a line starts, and what a further line needs to stay in the same quote or point */
function startOf(line: string) {
  const [quote = ''] = QUOTE.exec(line) ?? [];
  const [signs = ''] = BLOCK.exec(line.slice(quote.length)) ?? [];
  const [space] = /^[ \t]*/.exec(line.slice(quote.length))!;
  const point = pointIn(signs);
  return { quote, space, signs, words: line.slice(quote.length + signs.length).trim(), indent: space + ' '.repeat(point ? point.width - point.indent : 0) };
}

interface Piece {
  start: number;
  end: number;
}

/** The parts of a selection that can have marks around them: one in each line, without the signs and spaces at its ends. */
function piecesOf({ text, start, end }: Writing): Piece[] {
  const pieces: Piece[] = [];
  for (let from = start; from <= end; from = lineEnd(text, from) + 1) {
    const first = lineStart(text, from);
    const { quote, signs } = startOf(text.slice(first, lineEnd(text, from)));
    const a = Math.max(from, first + quote.length + signs.length);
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

/** The words in the line of a place that have exactly this mark */
function markedIn(text: string, at: number, mark: string): Piece[] {
  if (mark[0] !== '*') return [];
  const from = lineStart(text, at);
  const sign = mark.replaceAll('*', String.raw`\*`);
  const found = text.slice(from, lineEnd(text, at)).matchAll(new RegExp(String.raw`(?<!\*)${sign}(?![\s*])(.*?[^\s*])${sign}(?!\*)`, 'g'));
  return [...found].map(({ index, 1: words }) => ({ start: from + index + mark.length, end: from + index + mark.length + words.length }));
}

/** Puts marks around the selected words in each line, or takes them away. Without a selection, it writes an example to type over. */
export function toggleMark(writing: Writing, mark: '**' | '*' | '`' | '$', example: string): Writing {
  const { text, start } = writing;
  const sign = mark[0];
  const pieces = piecesOf(writing);

  if (pieces.length === 0) {
    const from = lineStart(text, start);
    // At the end inside of marked words, the button leaves them
    const runs = [...text.slice(from, lineEnd(text, start)).matchAll(sign === '`' ? /(`)([^`]+)`/g : sign === '$' ? /(\$)([^$]+)\$/g : /(\*{1,3})(?![\s*])(.*?[^\s*])\1/g)];
    const run = runs.find(({ index, 0: all, 1: signs }) => holds(signs.length, mark) && start > from + index + signs.length && start === from + index + all.length - signs.length);
    if (run) return { text, start: start + run[1].length, end: start + run[1].length };
    const next = put(writing, mark + example + mark);
    return { ...next, start: next.start - mark.length - example.length, end: next.start - mark.length };
  }

  const size = mark.length;
  const found = pieces.map((piece) => {
    const signs = signsOf(text, piece, sign);
    const marked = signs.count ? [] : markedIn(text, piece.start, mark);
    return { ...signs, marked, outer: marked.find((words) => words.start <= signs.start && words.end >= signs.end) };
  });
  const isOn = found.every(({ count, outer }) => outer || holds(count, mark));
  if (isOn && found.length === 1 && text.slice(found[0].start, found[0].end) === example && found[0].count === size) {
    return put({ text, start: found[0].start - size, end: found[0].end + size }, '');
  }

  let result = '';
  let done = 0;
  const ends: Piece[] = [];
  for (const { start: a, end: b, count, marked, outer } of found) {
    const signs = sign.repeat(holds(count, mark) === isOn ? Math.max(0, count + (isOn ? -size : size)) : count);
    let [from, to, before, words, after] = [a - count, b + count, signs, text.slice(a, b), signs];
    if (isOn && outer) {
      [from, to] = [outer.start - size, outer.end + size];
      [before, after] = [around(text.slice(outer.start, a), mark), around(text.slice(b, outer.end), mark)];
    } else if (!isOn) {
      // Words with the same mark that touch become one, because visitors would see the signs between them
      const touching = marked.filter((other) => other.end + size >= a && other.start - size <= b);
      const isSign = (at: number) => touching.some(({ start, end }) => (at >= start - size && at < start) || (at >= end && at < end + size));
      const plain = (start: number, end: number) => text.slice(start, end).split('').filter((_, index) => !isSign(start + index)).join('');
      [from, to] = [Math.min(from, ...touching.map(({ start }) => start - size)), Math.max(to, ...touching.map(({ end }) => end + size))];
      [before, words, after] = [before + plain(from, a - count), plain(a, b), plain(b + count, to) + after];
    }
    result += text.slice(done, from) + before;
    ends.push({ start: result.length, end: result.length + words.length });
    result += words + after;
    done = to;
  }
  return { text: result + text.slice(done), start: ends[0].start, end: ends.at(-1)!.end };
}

const kindOf = (mark: string) => (/^\d/.test(mark) ? 'number' : mark.trim());

/**
 * Makes headings, points of a list or quotes out of the selected lines, or plain lines again. A heading and a point take the
 * place of each other. A quote or box goes around both, so its lines stay in it, and its head stays as it is.
 */
export function toggleBlock(writing: Writing, mark: string): Writing {
  const { text, start, end } = writing;
  const from = lineStart(text, start);
  // A selection that ends at the start of a line does not mean this line
  const to = lineEnd(text, end > start && text[end - 1] === '\n' ? end - 1 : end);
  const isQuote = mark === '> ';
  const read = (line: string) => {
    const [quote = ''] = isQuote ? [] : (QUOTE.exec(line) ?? []);
    const words = line.slice(quote.length);
    const [signs = '', indent = '', sign = ''] = (isQuote ? /^([ \t]*)(>[ \t]?)/ : BLOCK).exec(words) ?? [];
    return { line, quote, words, signs, indent, isHead: quote !== '' && /^\[!/.test(words), hasMark: kindOf(sign) === kindOf(mark) };
  };
  const lines = text.slice(from, to).split('\n').map(read);
  const isMeant = ({ words, isHead }: (typeof lines)[number]) => !isHead && (lines.length === 1 || words.trim() !== '');
  if (!lines.some(isMeant)) return writing;
  const isOn = lines.filter(isMeant).every(({ hasMark }) => hasMark);
  const isList = /^[-\d]/.test(mark);

  let number = 0;
  const next = lines.map((each, index) => {
    const { line, quote, words, signs, indent, hasMark } = each;
    // An empty line would end the quote
    if (!isMeant(each)) return isQuote && !isOn && index > lines.findIndex(isMeant) && index < lines.findLastIndex(isMeant) ? '>' : line;
    if (isQuote && !isOn) return hasMark ? line : mark + line;
    const own = kindOf(mark) === 'number' ? `${++number}. ` : mark;
    return quote + (isList || isOn ? indent : '') + (isOn ? '' : own) + words.slice(signs.length);
  });

  // Right below a paragraph, a list would become part of it, and so would a paragraph right below a list
  const above = read(text.slice(0, Math.max(0, from - 1)).split('\n').at(-1)!);
  const below = read(to < text.length ? text.slice(to + 1, lineEnd(text, to + 1)) : '');
  const runsInto = ({ words, isHead, hasMark }: typeof above) => words.trim() !== '' && !isHead && hasMark === isOn;
  const gap = ({ quote }: typeof above, own: string) => (quote.trim() === own.trim() ? quote.trimEnd() : '');
  const before = from > 0 && runsInto(above) ? `${gap(above, lines[0].quote)}\n` : '';
  const after = runsInto(below) ? `\n${gap(below, lines.at(-1)!.quote)}` : '';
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

/**
 * Signs that end code go below those that start it. Below indented code they would stand further to the right, and be code themselves.
 * `typed` is the key that is about to complete them.
 */
export function endCode({ text, start, end }: Writing, typed = ''): Writing | undefined {
  const { kind, quote = '', block } = lineAt(text, start);
  const from = lineStart(text, start) + quote.length;
  const words = text.slice(from, start) + typed + text.slice(end, lineEnd(text, end));
  if (kind !== 'code' || start < from || !isSignOf(block!.sign, words)) return undefined;
  return put({ text, start: from, end: lineEnd(text, end) }, ' '.repeat(block!.width) + words.trim());
}

/** Enter in a list or quote starts the next point, and in an empty one it ends the list. Code keeps its indent. Nothing if Enter does what it always does. */
export function continueBlock(writing: Writing): Writing | undefined {
  const { text, start, end } = writing;
  const from = lineStart(text, start);
  if (isInCode(text, start)) {
    const { quote = '', block } = lineAt(text, start);
    if (start < from + quote.length) return undefined;
    const ended = endCode(writing);
    const [space] = ended ? [''] : /^[ \t]*/.exec(text.slice(from + quote.length, start))!;
    const next = quote + space.padEnd(block!.width);
    return ended || next ? put(ended ?? writing, `\n${next}`) : undefined;
  }
  if (start !== end) return undefined;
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

/** Lines of a list on another level, with their numbers. Nothing if one of them is no point. */
function movePoints(above: string[], lines: string[], isDeeper: boolean): string[] | undefined {
  if (!lines.every((line) => pointIn(line))) return undefined;
  const first = pointIn(lines[0])!;
  const points = above.slice(above.findLastIndex((line) => line.trim() && !/^\s/.test(line) && !pointIn(line)) + 1).map(pointIn).filter((point) => point !== undefined);
  const target = isDeeper
    ? points.findLast(({ indent }) => indent <= first.indent)?.width
    : points.findLast(({ indent }) => indent < first.indent)?.indent ?? 0;
  const step = target === undefined || (isDeeper && target <= first.indent) ? 0 : target - first.indent;
  if (step === 0) return lines;

  const written: Point[] = [...points];
  return lines.map((line) => {
    const point = pointIn(line)!;
    const indent = Math.max(0, point.indent + step);
    // Numbers go on from the point before on the same level
    const before = written.slice(written.findLastIndex((other) => other.indent < indent) + 1).findLast((other) => other.indent === indent);
    const number = point.number === undefined ? undefined : (before?.number ?? 0) + 1;
    written.push({ ...point, indent, width: point.width + step, ...(number && { number }) });
    const words = line.slice(point.indent);
    return ' '.repeat(indent) + (number ? words.replace(/^\d+/, String(number)) : words);
  });
}

/** Lines of code further to the right or left. The signs around the code stay where they are. */
const moveCode = (lines: Line[], isDeeper: boolean) =>
  lines.map(({ text, kind, quote = '', block }) => {
    if (kind !== 'code' && kind !== 'math') return text;
    const from = quote.length + block!.width;
    const [front, words] = [text.slice(0, from), text.slice(from)];
    if (isDeeper) return words.trim() || lines.length === 1 ? `${front.padEnd(from)}    ${words}` : text;
    return front + words.replace(/^(?:\t| {1,4})/, '');
  });

/** Tab makes a point of a list part of the one above, and Shift+Tab takes it out again. Both move lines of code, too. Nothing elsewhere. */
export function changeIndent({ text, start, end }: Writing, isDeeper: boolean): Writing | undefined {
  const from = lineStart(text, start);
  const to = lineEnd(text, end > start && text[end - 1] === '\n' ? end - 1 : end);
  const above = text.slice(0, from).split('\n').slice(0, -1);
  const lines = text.slice(from, to).split('\n');
  const next = isInCode(text, start) ? moveCode(readLines(text).slice(above.length, above.length + lines.length), isDeeper) : movePoints(above, lines, isDeeper);
  if (!next) return undefined;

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
  return put(writing, around(words, '[', `](${inBrackets(address)})`));
}

/** Puts a block in the place of a part of a text, and the cursor behind it or on the part of it from `select`. In a quote, all of its lines get the sign of the quote. */
function putBlock(text: string, { start, end }: Piece, block: string, select?: [number, number], quote = ''): Writing {
  const gap = `\n${quote.trimEnd()}\n`;
  const [above, rest] = [text.slice(0, start).trimEnd(), text.slice(end).replace(/^\s*\n|^\s+$/, '')];
  const before = above ? above + gap : '';
  const written = quote + block.replaceAll('\n', `\n${quote}`);
  const isCut = end > lineStart(text, end) && end < lineEnd(text, end);
  const below = !quote || QUOTE.test(rest) ? rest : isCut ? quote + rest : `${quote}\n\n${rest}`;
  const [from, to] = (select ?? []).map((at) => before.length + at + quote.length * block.slice(0, at).split('\n').length);
  const behind = before.length + written.length + gap.length + (quote ? quoteAt(below, 0).length : 0);
  return { text: before + written + gap + below, start: from ?? behind, end: to ?? behind };
}

const DASHES = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;

/** The end of the table that has a row at this place. A table goes from the line above its dashes to the next empty line. */
function tableEnd(text: string, at: number): number | undefined {
  const row = text.slice(0, at).split('\n').length - 1;
  const lines = text.split('\n').map((line) => line.replace(QUOTE, ''));
  const first = lines.slice(0, row).findLastIndex((line) => !line.trim()) + 1;
  const behind = lines.findIndex((line, index) => index >= row && !line.trim());
  const dashes = lines.slice(first, behind < 0 ? undefined : behind).findIndex((line) => line.includes('|') && DASHES.test(line)) + first;
  if (dashes <= first || row < dashes - 1 || isInCode(text, at)) return undefined;
  return behind < 0 ? text.length : text.split('\n').slice(0, behind).join('\n').length;
}

/** The end of the code, formula or table around a place */
function blockEnd(text: string, at: number): number | undefined {
  if (!isInCode(text, at)) return tableEnd(text, at);
  const row = text.slice(0, at).split('\n').length;
  const behind = readLines(text).findIndex(({ kind }, index) => index >= row && kind === 'text');
  return behind < 0 ? text.length : text.split('\n').slice(0, behind).join('\n').length;
}

/** Puts something into a paragraph of its own. It never cuts a sentence, a selection, a table or code in two, but goes behind it. In a quote or box it stays in there, unless it is a box itself. */
export function insertBlock({ text, end }: Writing, block: string, select?: [number, number]): Writing {
  const at = blockEnd(text, end) ?? end;
  let from = lineStart(text, at);
  let to = lineEnd(text, at);
  const quote = quoteAt(text, at);
  const words = Math.max(at, from + quote.length);
  if (at !== end || text.slice(from + quote.length, words).trim()) from = to;
  else if (text.slice(words, to).trim()) to = from;
  return putBlock(text, { start: from, end: to }, block, select, QUOTE.test(block) ? '' : quote);
}

/** A sign for the start and the end of code that is not in the code itself */
export const fenceFor = (code: string) => '`'.repeat(Math.max(3, ...[...code.matchAll(/`+/g)].map(([ticks]) => ticks.length + 1)));

/** Makes code or a formula out of the selected words, or writes an example to type over. */
export function addSource(writing: Writing, kind: 'code' | 'formula', example: string): Writing {
  const { text, start, end } = writing;
  const quote = isInCode(text, start) ? '' : quoteAt(text, start);
  const from = lineStart(text, start) + quote.length;
  const [signs = ''] = BLOCK.exec(text.slice(from, lineEnd(text, start))) ?? [];
  const unquoted = quote ? text.slice(start, end).split('\n').map((line) => line.replace(QUOTE, '')).join('\n') : text.slice(start, end);
  // Words that are code or a formula inside of their line already leave their signs behind
  const selected = isInCode(text, start) ? '' : unquoted.replace(/^\s*\n|\s+$/g, '').replace(/^(`+|\$+)([^`$]+)\1$/, '$2');
  const words = selected || example;
  const fence = kind === 'code' ? fenceFor(words) : '$$';
  const head = `${fence}${kind === 'code' && !selected ? 'python' : ''}\n`;
  const block = `${head}${words}\n${fence}`;
  if (!selected) return insertBlock(writing, block, [head.length, head.length + words.length]);
  const rest = text[end - 1] === '\n' ? 0 : /^ */.exec(text.slice(end))![0].length;
  return putBlock(text, { start: start <= from + signs.length ? lineStart(text, start) : start, end: end + rest }, block, [head.length + words.length, head.length + words.length], quote);
}

/** Makes a formula: in the line, if there are other words in it, or by itself. */
export function addFormula(writing: Writing, example: string): Writing {
  const { text, start, end } = writing;
  const { signs, quote } = startOf(text.slice(lineStart(text, start), lineEnd(text, start)));
  const others = text.slice(lineStart(text, start) + quote.length + signs.length, start) + text.slice(end, lineEnd(text, end));
  return others.trim() && !isInCode(text, start) && !text.slice(start, end).includes('\n') ? toggleMark(writing, '$', example) : addSource(writing, 'formula', example);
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

const isBlock = (line: string) => BLOCK.test(line) || /^\s*(?:\||```|\$\$)/.test(line);

/** Writes a text at the cursor. In a cell of a table it becomes one line. In a quote, a box or a list, all of its lines stay in there. A list takes the place of a point that is still empty, and so does any block with a heading. */
export function insertText(writing: Writing, pasted: string): Writing {
  const { text, start, end } = writing;
  if (isInCode(text, start)) {
    const { quote = '', block } = lineAt(text, start);
    const [, ...others] = pasted.split('\n');
    const isWhole = others.every((line) => line.startsWith(quote.trimEnd()));
    return put(writing, quote && isWhole ? pasted : pasted.replaceAll('\n', `\n${quote}${' '.repeat(block!.width)}`));
  }
  if (tableEnd(text, start) !== undefined) return put(writing, pasted.trim().replace(/\s*\n\s*/g, ' '));
  const from = lineStart(text, start);
  const { quote, space, signs, words, indent } = startOf(text.slice(from, start));
  // Lines that were copied together with their signs have them already. One quote or list among them is no proof.
  const others = pasted.trimEnd().split('\n').slice(1);
  const isQuoted = quote !== '' && others.every((line) => QUOTE.test(line));
  const isList = others.some((line) => POINT.test(line)) && others.every((line) => POINT.test(line) || /^[ \t]/.test(line));
  const [first, ...rest] = (isQuoted ? pasted.replace(QUOTE, '') : pasted).split('\n');
  const isWaiting = signs !== '' && !words && (POINT.test(signs) ? POINT.test(first) : isBlock(first));
  const before = isQuoted && others.length > 0 ? '' : quote + (isWaiting ? space : isList ? '' : indent);
  const lines = rest.map((line, index) => (line.trim() || index === rest.length - 1 ? before + line : before.trimEnd()));
  return put({ text, start: isWaiting ? from + quote.length + space.length : start, end }, [first, ...lines].join('\n'));
}

/** Writes a formatted text at the cursor. A list, a heading or a table does not start or end in the middle of a line. */
export function insertFormatted(writing: Writing, markdown: string): Writing {
  const { text, start, end } = writing;
  const pasted = markdown.trim();
  const [first, last] = [pasted.split('\n')[0], pasted.split('\n').at(-1)!];
  if (tableEnd(text, start) !== undefined) return isBlock(first) && first !== last ? insertBlock(writing, pasted) : insertText(writing, pasted);
  const { quote, space, signs, words, indent } = startOf(text.slice(lineStart(text, start), start));
  const gap = `\n${quote.trimEnd()}\n${quote}${indent}`;
  const apart = POINT.test(signs) && POINT.test(first) ? `\n${quote}${space}- ` : gap;
  const next = insertText(words && isBlock(first) ? put({ text, start: text.slice(0, start).trimEnd().length, end }, apart) : writing, pasted);
  const after = next.text.slice(next.end);
  return isBlock(last) && /^[ \t]*\S/.test(after) ? { ...next, text: next.text.slice(0, next.end) + gap + after.trimStart() } : next;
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
  const [all, space, alt, address, caption = ''] = /^([ \t>]*)!\[((?:\\.|[^\]\\])*)\]\([ \t]*(<[^>]*>|[^\s)]+)(?:[ \t]+"((?:\\.|[^"\\])*)")?[ \t]*\)[ \t]*$/.exec(line) ?? [];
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
