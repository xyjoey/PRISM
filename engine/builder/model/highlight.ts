// Tells the signs of Markdown from the words, line by line, so that a text can be drawn with softer signs while it is written.

export type LineKind = 'text' | 'code' | 'math' | 'fence';

export interface Token {
  text: string;
  kind?: 'sign' | 'code' | 'link';
}

/** Code or a formula that goes on over several lines */
interface Block {
  kind: 'code' | 'math';
  sign: string;
  /** How many quotes or boxes it is in */
  depth: number;
  /** Where the words of the point around it start */
  width: number;
}

export interface Line {
  text: string;
  kind: LineKind;
  /** In code and formulas: the signs of the quote or box around them */
  quote?: string;
  block?: Block;
}

export const QUOTE = /^(?:[ \t]*>[ \t]?)+/;
const FENCE = /^(`{3,}|~{3,})(.*)$/;
const LIST_SIGN = /^(?:[-*+]|\d{1,9}[.)])(?:[ \t]+|$)/;

const widthOf = (space: string) => space.replaceAll('\t', '    ').length;
const indentOf = (words: string) => widthOf(/^[ \t]*/.exec(words)![0]);

/** What a line has inside of the quotes and the point around a block, or nothing if it is not in there any more. */
function insideOf({ kind, depth, width }: Block, line: string): { quote: string; words: string } | undefined {
  const [quote] = new RegExp(`^(?:[ \\t]*>[ \\t]?){0,${depth}}`).exec(line)!;
  const words = line.slice(quote.length);
  const isInPoint = kind === 'math' || !words.trim() || indentOf(words) >= width;
  return quote.split('>').length - 1 === depth && isInPoint ? { quote, words } : undefined;
}

const isEndOf = ({ kind, sign, width }: Block, words: string) =>
  kind === 'math' ? words.trimEnd().endsWith('$$') : isSignOf(sign, words) && indentOf(words) - width < 4;

/** Whether the words are nothing but the sign that ends some code. */
export const isSignOf = (sign: string, words: string) => new RegExp(`^${sign[0]}{${sign.length},}$`).test(words.trim());

/** The lines of a text. Code and formulas go on over several of them, also in a list, a quote or a box. */
export function readLines(text: string): Line[] {
  let open: Block | undefined;
  let depth = 0;
  /** Where the words of the points around a line start */
  let points: number[] = [];

  return text.split('\n').map((line): Line => {
    const inside = open && insideOf(open, line);
    if (open && inside) {
      const block = open;
      const { quote, words } = inside;
      const isEnd = isEndOf(block, words);
      if (isEnd) open = undefined;
      return { text: line, kind: isEnd && (block.kind === 'code' || words.trim() === '$$') ? 'fence' : block.kind, quote, block };
    }

    const [quote = ''] = QUOTE.exec(line) ?? [];
    const inQuotes = quote.split('>').length - 1;
    let words = line.slice(quote.length);
    let column = indentOf(words);
    points = inQuotes === depth ? points.filter((width) => width <= column || !words.trim()) : [];
    depth = inQuotes;
    words = words.trim();
    const width = () => points.at(-1) ?? 0;
    for (let [sign] = LIST_SIGN.exec(words) ?? []; sign && column - width() < 4; [sign] = LIST_SIGN.exec(words) ?? []) {
      column += widthOf(sign);
      points.push(column);
      words = words.slice(sign.length);
    }

    const [, sign, rest] = FENCE.exec(words) ?? [];
    if (sign && column - width() < 4 && !(sign[0] === '`' && rest.includes('`'))) open = { kind: 'code', sign, depth, width: width() };
    else open = words.startsWith('$$') && words.split('$$').length % 2 === 0 ? { kind: 'math', sign: '$$', depth, width: width() } : undefined;
    return open ? { text: line, kind: sign || words === '$$' ? 'fence' : 'math', quote, block: open } : { text: line, kind: 'text' };
  });
}

/** The line with a place in a text */
export const lineAt = (text: string, at: number): Line => readLines(text)[text.slice(0, at).split('\n').length - 1];

/** Whether a place in a text is between the signs of a block of code or of a formula. */
export const isInCode = (text: string, at: number): boolean => /```|~~~|\$\$/.test(text) && lineAt(text, at).kind !== 'text';

const START = /^(\s*(?:>\s?)*(?:#{1,6}(?=\s)|[-*+](?=\s)(?:\s+\[[ xX]\](?=\s))?|\d{1,9}[.)](?=\s)|(?:-{3,}|\*{3,}|_{3,})\s*$)?)/;
const INLINE = new RegExp([
  String.raw`(?<escape>\\[^\w\s])`,
  '(?<ticks>`+)(?<code>[^`](?:.*?[^`])?)\\k<ticks>(?!`)',
  String.raw`(?<dollars>\$\$?)(?<math>[^\s$](?:[^$]*[^\s$])?)\k<dollars>(?!\d)`,
  String.raw`(?<note>\[\^[^\]\s]+\]:?)`,
  String.raw`(?<=\])(?<address>\([^()\s]*(?:\([^()\s]*\)[^()\s]*)*(?:\s+"[^"]*")?\))`,
  String.raw`(?<url>https?:\/\/[^\s<>)\u3000-\u303f\uff00-\uffef]+)`,
  String.raw`(?<sign>\*+|~~|!?\[(?=[^\]]*\]\()|\](?=\()|<\/?[a-z][^<>]*>)`,
].join('|'), 'gi');

/** The parts of a line. Together they are the line, letter by letter. */
export function readTokens({ text, kind, quote = '' }: Line): Token[] {
  const tokens: Token[] = [];
  const add = (part: string, as?: Token['kind']) => {
    if (part) tokens.push(as ? { text: part, kind: as } : { text: part });
  };
  if (kind !== 'text') {
    add(quote, 'sign');
    add(text.slice(quote.length), kind === 'fence' ? 'sign' : 'code');
    return tokens;
  }

  const [start] = START.exec(text)!;
  add(start, start.trim() ? 'sign' : undefined);
  const isTable = /^\s*\|/.test(text);
  let done = start.length;
  const addWords = (words: string) => (isTable ? words.split(/(\|)/).forEach((part) => add(part, part === '|' ? 'sign' : undefined)) : add(words));

  for (const { index, 0: all, groups } of text.matchAll(INLINE)) {
    if (index < done) continue;
    addWords(text.slice(done, index));
    const { escape, ticks, code, dollars, math, url } = groups!;
    if (escape) {
      add(all[0], 'sign');
      add(all.slice(1));
    } else if (code !== undefined || math !== undefined) {
      add(ticks ?? dollars, 'sign');
      add(code ?? math, 'code');
      add(ticks ?? dollars, 'sign');
    } else add(all, url ? 'link' : 'sign');
    done = index + all.length;
  }
  addWords(text.slice(done));
  return tokens;
}

export const isHeading = ({ text, kind }: Line) => kind === 'text' && /^ {0,3}#{1,6}\s+\S/.test(text);
