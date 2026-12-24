import type { BibTeXInlineNode } from '@/types/publication';
import { doubleStruck, mathFunctions, mathRelations, mathSymbols } from './latexTables.ts';

const FONTS = new Set(['mathrm', 'text', 'textrm', 'mathsf', 'mathbf', 'boldsymbol', 'bm', 'mathcal', 'mathscr', 'mathit', 'operatorname', 'mbox']);
const HATS: Record<string, string> = { hat: '\u0302', widehat: '\u0302', tilde: '\u0303', widetilde: '\u0303', bar: '\u0304', overline: '\u0304', vec: '\u20d7', dot: '\u0307' };
const SPACES: Record<string, string> = { ',': ' ', ';': ' ', ':': ' ', ' ': ' ', '!': '', quad: ' ', left: '', right: '', big: '', Big: '', displaystyle: '' };

class Unknown extends Error {}

const textOf = (nodes: BibTeXInlineNode[]): string => nodes.map((node) => (node.type === 'text' ? node.text : textOf(node.children))).join('');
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

    if (written === '^' || written === '_') return [{ type: written === '^' ? 'sup' : 'sub', children: group() }];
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
    if (mathFunctions.has(name)) return text(name + (/\s$/.test(written) ? ' ' : ''));
    if (Object.hasOwn(HATS, name)) return text((textOf(group()) + HATS[name]).normalize('NFC'));
    if (FONTS.has(name)) {
      const content = text(textOf(group()));
      return name === 'mathbf' || name === 'boldsymbol' || name === 'bm' ? [{ type: 'strong', children: content }] : content;
    }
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
      for (const node of tokens[at] === '{' ? group() : token(tokens[at++])) {
        const last = nodes.at(-1);
        // One space between two signs is enough
        if (node.type === 'text' && last?.type === 'text') last.text = `${last.text}${node.text}`.replace(/ {2,}/g, ' ');
        else nodes.push(node);
      }
    }
    return nodes;
  };

  try {
    const nodes = until();
    const [first] = nodes;
    const last = nodes.at(-1);
    if (first?.type === 'text') first.text = first.text.trimStart();
    if (last?.type === 'text') last.text = last.text.trimEnd();
    return nodes;
  } catch (error) {
    if (error instanceof Unknown) return undefined;
    throw error;
  }
}
