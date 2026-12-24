// What the buttons and keys of a text do: from a text with its selection to the next one.
import type { Node, Parent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import { visit } from 'unist-util-visit';
import { readLine } from '../../site/lib/markdownReader.ts';
import type { Tagged } from '../../site/lib/markdownTags.ts';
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

type Sign = '**' | '*' | '`' | '$';
/** What Markdown calls the words with each sign, and those in HTML */
const NAMES: Record<Sign, string[]> = { '**': ['strong'], '*': ['emphasis', 'em'], '`': ['inlineCode'], $: ['inlineMath'] };
/** Where visitors would see the signs of Markdown */
const TAGS: Partial<Record<Sign, [string, string]>> = { '**': ['<b>', '</b>'], '*': ['<i>', '</i>'] };

/** A part of a line that belongs together, such as a link, a formula or words with a mark */
interface Part extends Piece {
  name: string;
  /** The words between its signs, which pictures and bare addresses do not have */
  words?: Piece;
}

/** The parts of the line at a place, as the website reads them. Stars in a formula, in code or of an author are no marks. */
function partsIn(text: string, at: number): Part[] {
  const line = text.slice(lineStart(text, at), lineEnd(text, at));
  const { quote, signs } = startOf(line);
  const rest = line.slice(quote.length + signs.length);
  const first = lineStart(text, at) + line.length - rest.trimStart().length;
  const parts: Part[] = [];
  for (const each of readLine(rest)) {
    visit(each as Node, (node) => {
      if (!node.position || node.type === 'text') return;
      const [start, end] = [node.position.start, node.position.end].map(({ offset }) => first + offset!);
      const [sign = ''] = { strong: ['**'], emphasis: ['*'] }[node.type as string] ?? /^(?:`+|\$+|~+|<\w+>)/.exec(text.slice(start, end)) ?? [];
      // A link has its address behind the words
      const last = text[start] === '[' && 'children' in node ? (node as Parent).children.at(-1)?.position?.end.offset : undefined;
      const words = last !== undefined ? { start: start + 1, end: first + last } : sign ? { start: start + sign.length, end: end - sign.length - Number(node.type === 'tagged') } : undefined;
      parts.push({ name: node.type === 'tagged' ? (node as Tagged).data!.hName! : node.type, start, end, words });
    });
  }
  return parts;
}

/** Signs in there are no marks */
const isLiteral = ({ name }: Part) => name.startsWith('inline');
const isIn = (inner: Piece, outer: Piece) => inner.start >= outer.start && inner.end <= outer.end;
const union = (one: Piece, other: Piece): Piece => ({ start: Math.min(one.start, other.start), end: Math.max(one.end, other.end) });
/** What visitors read in a line */
const readIn = (text: string, at: number) => toString(readLine(text.slice(lineStart(text, at), lineEnd(text, at))));

const isAt = (at: number, { start, end }: Piece) => at >= start && at < end;
const isSign = (marks: Part[], at: number) => marks.some((part) => isAt(at, part) && !isAt(at, part.words!));

/** A piece without the signs of marks at its ends */
function withoutSigns({ start, end }: Piece, marks: Part[]): Piece {
  while (start < end && isSign(marks, start)) start++;
  while (end > start && isSign(marks, end - 1)) end--;
  return { start, end };
}

/** The words of a piece without the signs at its ends, and the words around them that have the mark */
function wordsOf(text: string, piece: Piece, mark: Sign) {
  const parts = partsIn(text, piece.start);
  const own = parts.filter(({ name, words }) => words && NAMES[mark].includes(name)) as Array<Required<Part>>;
  const marks = mark in TAGS ? parts.filter(({ name }) => [...NAMES['**'], ...NAMES['*']].includes(name)) : own;
  const words = withoutSigns(piece, marks);
  return { parts, own, marks, words, around: own.find((part) => isIn(words, part.words)) };
}

/** Puts a mark around the words of a line, or takes it away from them. The other marks, and what the line says, stay as they are. */
function setMark(text: string, { parts, own, words, around: outer }: ReturnType<typeof wordsOf>, mark: Sign, isOn: boolean): Writing {
  let whole: Piece = words;
  let all: Piece = outer ?? words;
  if (!isOn && outer) {
    // Half a link or half of other marks cannot lose it alone
    const inside = parts.filter((part) => part !== outer && isIn(part, outer.words) && part.start < words.end && part.end > words.start);
    whole = inside.reduce(union, words);
  } else if (isOn && !outer) {
    // Words with the same mark that touch become one, and half a formula or link cannot have one
    const isPart = (part: Part) => {
      if (isIn(part, whole)) return false;
      if (NAMES[mark].includes(part.name)) return part.start <= whole.end && part.end >= whole.start;
      return part.start < whole.end && part.end > whole.start && (isLiteral(part) || !part.words || !isIn(whole, part.words));
    };
    for (let next = parts.find(isPart); next; next = parts.find(isPart)) whole = union(whole, next);
    all = whole;
  } else return { text, ...words };

  const taken = isOn ? own.filter((part) => isIn(part, whole)) : [];
  const plain = (start: number, end: number) => text.slice(start, end).split('').filter((_, index) => !isSign(taken, start + index)).join('');
  const write = ([open, close]: [string, string]) => {
    let result = text.slice(0, all.start);
    const marked: Piece[] = [];
    const add = (words: string, hasMark: boolean) => {
      const start = result.length + words.length - words.trimStart().length;
      if (hasMark && words.trim()) marked.push({ start: start + open.length, end: start + open.length + words.trim().length });
      result += hasMark ? around(words, open, close) : words;
    };
    if (outer) add(text.slice(outer.words.start, whole.start), true);
    const start = result.length + (isOn ? open.length : 0) + plain(whole.start, words.start).length;
    add(plain(whole.start, whole.end), isOn);
    if (outer) add(text.slice(whole.end, outer.words.end), true);
    return { text: result + text.slice(all.end), start, end: start + plain(words.start, words.end).length, marked };
  };
  const tags = TAGS[mark];
  if (!tags) return write([mark, mark]);

  // Next to some letters, stars are no marks. If nothing helps, the text stays as it is.
  const read = readIn(text, words.start);
  const isRight = (next: ReturnType<typeof write>) => {
    const { own, marks, around: found } = wordsOf(next.text, next, mark);
    // In ***both***, nobody knows which stars are whose
    const [wanted, now] = [next.marked, own.map(({ words }) => words)].map((pieces) => pieces.map((piece) => withoutSigns(piece, marks)));
    return readIn(next.text, next.start) === read && isOn === Boolean(found) && wanted.every((piece) => now.some((other) => isIn(piece, other) && isIn(other, piece)));
  };
  return [write([mark, mark]), write(tags)].find(isRight) ?? { text, ...words };
}

/** Puts marks around the selected words in each line, or takes them away. Without a selection, it writes an example to type over. */
export function toggleMark(writing: Writing, mark: Sign, example: string): Writing {
  const { text, start } = writing;
  const pieces = piecesOf(writing);
  if (pieces.length === 0) {
    // At the end inside of marked words, the button leaves them
    const ended = partsIn(text, start).find(({ name, words }) => NAMES[mark].includes(name) && words?.end === start);
    if (ended) return { text, start: ended.end, end: ended.end };
    const next = put(writing, mark + example + mark);
    return { ...next, start: next.start - mark.length - example.length, end: next.start - mark.length };
  }

  const found = pieces.map((piece) => wordsOf(text, piece, mark)).filter(({ words }) => words.end > words.start);
  if (found.length === 0) return writing;
  const isOn = !found.every(({ around: outer }) => outer);
  const [{ parts, words, around: outer }] = found;
  if (outer && found.length === 1 && text.slice(words.start, words.end) === example && isIn(outer.words, words) && !parts.some((part) => part.words && part !== outer && isIn(part.words, outer))) return put({ text, ...outer }, '');

  // From the last line on, so that the places above stay right
  let result: Writing = { ...writing, end: 0 };
  for (const each of found.toReversed()) {
    const next = setMark(result.text, each, mark, isOn);
    result = { text: next.text, start: next.start, end: result.end ? result.end + next.text.length - result.text.length : next.end };
  }
  return result;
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
