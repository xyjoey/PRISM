// Tells the signs of Markdown from the words, line by line, so that a text can be drawn with softer signs while it is written.

export type LineKind = 'text' | 'code' | 'math' | 'fence';

export interface Token {
  text: string;
  kind?: 'sign' | 'code' | 'link';
}

export interface Line {
  text: string;
  kind: LineKind;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** The lines of a text. Code and formulas go on over several of them. */
export function readLines(text: string): Line[] {
  let open: { kind: 'code' | 'math'; sign: string } | undefined;
  return text.split('\n').map((line): Line => {
    if (open) {
      const isEnd = open.kind === 'code' ? new RegExp(`^ {0,3}${open.sign[0]}{${open.sign.length},}\\s*$`).test(line) : line.trimEnd().endsWith('$$');
      const { kind } = open;
      if (isEnd) open = undefined;
      return { text: line, kind: isEnd && (kind === 'code' || line.trim() === '$$') ? 'fence' : kind };
    }
    const sign = FENCE.exec(line)?.[1];
    if (sign && !(sign[0] === '`' && line.trim().slice(sign.length).includes('`'))) {
      open = { kind: 'code', sign };
      return { text: line, kind: 'fence' };
    }
    if (/^\s*\$\$/.test(line) && (line.split('$$').length - 1) % 2 === 1) {
      open = { kind: 'math', sign: '$$' };
      return { text: line, kind: line.trim() === '$$' ? 'fence' : 'math' };
    }
    return { text: line, kind: 'text' };
  });
}

/** Whether a place in a text is between the signs of a block of code or of a formula. */
export function isInCode(text: string, at: number): boolean {
  if (!/```|~~~|\$\$/.test(text)) return false;
  return readLines(text)[text.slice(0, at).split('\n').length - 1].kind !== 'text';
}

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
export function readTokens({ text, kind }: Line): Token[] {
  if (kind === 'fence') return [{ text, kind: 'sign' }];
  if (kind !== 'text') return [{ text, kind: 'code' }];

  const tokens: Token[] = [];
  const add = (part: string, as?: Token['kind']) => {
    if (part) tokens.push(as ? { text: part, kind: as } : { text: part });
  };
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
