import type { BibTeXInlineNode } from '@/types/publication';
import { doubleStruck, mathFunctions, mathRelations, mathSymbols } from './latexTables.ts';

type Look = 'plain' | 'em' | 'strong';

const looks = (plain: string, em: string, strong: string): Record<string, Look> =>
  Object.fromEntries(Object.entries({ plain, em, strong }).flatMap(([look, names]) => names.split(' ').map((name) => [name, look as Look])));

/** Commands for the group behind them */
const FONTS = looks('mathrm text textrm textnormal textup mathsf textsf mathtt texttt mathcal mathscr operatorname mbox', 'mathit textit emph', 'mathbf textbf boldsymbol bm');
/** Commands for the rest of the group that they stand in */
const SWITCHES = looks('rm sf tt cal', 'it', 'bf');
const HATS: Record<string, string> = { hat: '\u0302', widehat: '\u0302', tilde: '\u0303', widetilde: '\u0303', bar: '\u0304', overline: '\u0304', vec: '\u20d7', dot: '\u0307' };
const SPACES: Record<string, string> = { ',': ' ', ';': ' ', ':': ' ', ' ': ' ', '!': '', quad: ' ', left: '', right: '', big: '', Big: '', displaystyle: '' };

class Unknown extends Error {}

/** A line above several letters is made of one for each of them. */
const withHat = (letters: string, name: string) =>
  (name === 'overline' || name === 'bar') && [...letters].length > 1 ? letters.replace(/\S/gu, '$&\u0305') : (letters + HATS[name]).normalize('NFC');

const textOf = (nodes: BibTeXInlineNode[]): string => nodes.map((node) => (node.type === 'text' ? node.text : textOf(node.children))).join('');
/** Without the spaces at both ends */
function trimmed(nodes: BibTeXInlineNode[]): BibTeXInlineNode[] {
  const [first] = nodes;
  const last = nodes.at(-1);
  if (first?.type === 'text') first.text = first.text.trimStart();
  if (last?.type === 'text') last.text = last.text.trimEnd();
  return nodes;
}

/** Letters of a formula are in italics, unless a command says something else. */
function withLook(nodes: BibTeXInlineNode[], look: Look): BibTeXInlineNode[] {
  const upright = (node: BibTeXInlineNode): BibTeXInlineNode[] =>
    node.type === 'text' ? [node] : node.type === 'sup' || node.type === 'sub' ? [{ ...node, children: node.children.flatMap(upright) }] : node.children.flatMap(upright);
  const content = nodes.flatMap(upright);
  return look === 'plain' ? content : [{ type: look, children: content }];
}

// Next to a function such as "\log", letters and numbers need a space, and brackets behind it do not: "2 sin x", "log(n)"
const endsWithWord = (token = '') => /[\p{L}\d)\]}]$/u.test(mathSymbols[token.slice(1).trim()] ?? token.trim());
const startsWithWord = (token = '') => /^([\p{L}\d{]|\\(?!left|right|big)[A-Za-z])/iu.test(token);

/** Puts brackets around a part of a fraction or root, unless it is as clear without them. */
const inBrackets = (nodes: BibTeXInlineNode[], clear = /^([\d.]+|\p{L}+|.)$/u): BibTeXInlineNode[] =>
  clear.test(textOf(nodes).trim()) ? nodes : [{ type: 'text', text: '(' }, ...nodes, { type: 'text', text: ')' }];

/**
 * Turns a short formula, as in the titles of papers, into text with raised and lowered parts: "$O(n^2)$", "$\beta$-VAE".
 * Anything else, such as a matrix, gives undefined and is better shown as it was written.
 */
export function parseMath(source: string): BibTeXInlineNode[] | undefined {
  const tokens = source.match(/\\(?:left|right)\s*\.|\\[A-Za-z]+\s*|\\[^]|\s+|[^]/gu) ?? [];
  let at = 0;

  const group = (): BibTeXInlineNode[] => {
    while (/^\s+$/.test(tokens[at] ?? '')) at += 1;
    if (tokens[at] === undefined || tokens[at] === '}') throw new Unknown();
    if (tokens[at] !== '{') return token(tokens[at++]);
    at += 1;
    const nodes = until('}');
    at += 1;
    return nodes;
  };

  const token = (written: string): BibTeXInlineNode[] => {
    const text = (value: string): BibTeXInlineNode[] => [{ type: 'text', text: value }];

    if (written === '^' || written === '_') return [{ type: written === '^' ? 'sup' : 'sub', children: trimmed(group()) }];
    if (written === "'") return text('′');
    if (written === '-') return text('−');
    if (/^\p{L}$/u.test(written)) return [{ type: 'em', children: text(written) }];
    if (/^\s+$|^~$/.test(written)) return text(' ');
    if (/^[&{}]$/.test(written)) throw new Unknown();
    if (!written.startsWith('\\')) return text(written);

    const name = written.slice(1).trim() || ' ';
    if (/^(left|right)\s*\.$/.test(name)) return [];
    // The space behind a command only ends its name, but it looks better in front of a sign: "\nu = 1"
    if (Object.hasOwn(mathSymbols, name)) return text(mathSymbols[name] + (/\s$/.test(written) && /^[=<>+-]/.test(tokens[at] ?? '') ? ' ' : ''));
    if (Object.hasOwn(mathRelations, name)) return text(` ${mathRelations[name]} `);
    if (Object.hasOwn(SPACES, name)) return text(SPACES[name]);
    if (mathFunctions.has(name)) return text((endsWithWord(tokens[at - 2]) ? ' ' : '') + name + (/\s$/.test(written) || startsWithWord(tokens[at]) ? ' ' : ''));
    if (Object.hasOwn(HATS, name)) return text(withHat(textOf(group()), name));
    if (Object.hasOwn(FONTS, name)) return withLook(group(), FONTS[name]);
    if (name === 'ensuremath') return group();
    if (name === 'mathbb') return text([...textOf(group())].map((letter) => doubleStruck[letter] ?? letter).join(''));
    if (name === 'sqrt') return [{ type: 'text', text: '√' }, ...inBrackets(group())];
    if (name === 'frac' || name === 'tfrac' || name === 'dfrac') return [...inBrackets(group(), /^[\p{L}\d.]+$/u), { type: 'text', text: '/' }, ...inBrackets(group())];
    throw new Unknown();
  };

  const until = (end?: string): BibTeXInlineNode[] => {
    const nodes: BibTeXInlineNode[] = [];
    while (tokens[at] !== end) {
      if (at >= tokens.length) throw new Unknown();
      const name = tokens[at].slice(1).trim();
      const isSwitch = tokens[at].startsWith('\\') && Object.hasOwn(SWITCHES, name);
      if (isSwitch) at += 1;
      for (const node of isSwitch ? withLook(until(end), SWITCHES[name]) : tokens[at] === '{' ? group() : token(tokens[at++])) {
        const last = nodes.at(-1);
        // One space between two signs is enough
        if (node.type === 'text' && last?.type === 'text') last.text = `${last.text}${node.text}`.replace(/ {2,}/g, ' ');
        else nodes.push(node);
      }
    }
    return nodes;
  };

  try {
    return trimmed(until());
  } catch (error) {
    if (error instanceof Unknown) return undefined;
    throw error;
  }
}
