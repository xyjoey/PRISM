import type { BibTeXInlineNode } from '@/types/publication';
import { htmlToLatex } from './bibtexHtml.ts';
import { accents, dropped, mathRelations, mathSymbols, symbols, wrappers } from './latexTables.ts';
import { parseMath } from './latexMath.ts';

export const commandTypes: Record<string, Exclude<BibTeXInlineNode['type'], 'text'>> = {
  emph: 'em',
  textit: 'em',
  textsl: 'em',
  textbf: 'strong',
  textsc: 'smallCaps',
  textsuperscript: 'sup',
  textsubscript: 'sub',
};

const quotes: Record<string, [string, string]> = { enquote: ['“', '”'], mkbibquote: ['“', '”'] };

const FORMULA = /(\$\$?)(?!\s)((?:\\[^]|[^\\$])+?)(?<!\s)\1|\\\(([^]+?)\\\)/y;

/** Prices such as "$5 or $10" are no formulas. */
const isPrice = (formula: string, next = '') => /\d/.test(next) && !/[\\^_]/.test(formula);

export interface ParsedBibTeXInline {
  plainText: string;
  nodes: BibTeXInlineNode[];
  /** Formulas that are too hard for a line of text. They stay as they are written. */
  hardFormulas: string[];
}

export function pushText(nodes: BibTeXInlineNode[], text: string) {
  if (!text) return;

  const last = nodes.at(-1);
  if (last?.type === 'text') last.text += text;
  else nodes.push({ type: 'text', text });
}

export function pushNodes(nodes: BibTeXInlineNode[], more: BibTeXInlineNode[]) {
  for (const node of more) {
    if (node.type === 'text') pushText(nodes, node.text);
    else nodes.push(node);
  }
}

/** Reads LaTeX text into the parts that a page can show. */
class InlineParser {
  #text: string;
  #at = 0;
  #hasQuote = false;
  readonly hardFormulas: string[] = [];

  constructor(text: string) {
    this.#text = text;
  }

  #match(pattern: RegExp): RegExpExecArray | null {
    pattern.lastIndex = this.#at;
    const match = pattern.exec(this.#text);
    if (match) this.#at = pattern.lastIndex;
    return match;
  }

  /** Reads up to the end, or up to the brace that closes a group. */
  nodes(inGroup = false): BibTeXInlineNode[] {
    const nodes: BibTeXInlineNode[] = [];

    while (this.#at < this.#text.length) {
      const formula = this.#match(FORMULA);
      if (formula) {
        const source = formula[2] ?? formula[3];
        const isMoney = isPrice(source, this.#text[this.#at]);
        const math = isMoney ? undefined : parseMath(source);
        if (math) pushNodes(nodes, math);
        else pushText(nodes, formula[0]);
        if (!math && !isMoney) this.hardFormulas.push(formula[0]);
        continue;
      }

      const char = this.#text[this.#at];
      if (char === '}' && inGroup) {
        this.#at += 1;
        return nodes;
      }
      if (char === '{') {
        this.#at += 1;
        pushNodes(nodes, this.nodes(true));
      } else if (char === '\\') {
        this.#at += 1;
        this.#command(nodes);
      } else {
        const [run] = this.#match(/---?|``|''|`|~|}|[^\\{}$~`'-]+|[^]/y)!;
        if (run === '`') this.#hasQuote = true;
        // A plain "'" stays one, as in "Editors' Choice", unless the text writes `quotes' like TeX
        const typographic: Record<string, string> = { '---': '—', '--': '–', '``': '“', "''": '”', '`': '‘', ...(this.#hasQuote && { "'": '’' }), '~': ' ', '}': '' };
        pushText(nodes, Object.hasOwn(typographic, run) ? typographic[run] : run);
      }
    }
    return nodes;
  }

  /** What a command applies to: a group in braces, another command or one character. */
  #argument(): BibTeXInlineNode[] {
    this.#match(/\s*/y);
    const char = this.#text[this.#at];
    if (char === undefined || char === '}') return [];

    this.#at += 1;
    if (char === '{') return this.nodes(true);
    const nodes: BibTeXInlineNode[] = [];
    if (char === '\\') this.#command(nodes);
    else {
      const [letter] = this.#text.slice(this.#at - 1).match(/^\P{M}\p{M}*/u) ?? [char];
      this.#at += letter.length - 1;
      nodes.push({ type: 'text', text: letter });
    }
    return nodes;
  }

  /** Reads a group in braces as a formula. Leaves it alone if it is none, or not a simple one. */
  #formula(): BibTeXInlineNode[] | undefined {
    let end = this.#at;
    for (let depth = 0; end < this.#text.length; end++) {
      if (this.#text[end] === '\\') end++;
      else if (this.#text[end] === '{') depth++;
      else if (this.#text[end] === '}' && --depth === 0) break;
    }
    const math = parseMath(this.#text.slice(this.#at + 1, end));
    if (math) this.#at = end + 1;
    return math;
  }

  #command(nodes: BibTeXInlineNode[]) {
    const name = this.#match(/[A-Za-z]+\*?|[^]/y)?.[0] ?? '\\';
    const hasGroup = this.#text[this.#at] === '{';
    // The space behind a command only ends its name, as in "\o re"
    const skipSpace = () => /[a-z]$/i.test(name) && this.#match(/\s+/y);

    // Some people write \"quotes\" this way
    if (name === '"' && /^\s|^$/.test(this.#text.slice(this.#at, this.#at + 1))) {
      pushText(nodes, name);
    } else if (Object.hasOwn(accents, name) && (hasGroup || !/^[a-z]$/i.test(name) || /^\s+[^\s\\{}]|^\\/.test(this.#text.slice(this.#at)))) {
      const letters = flattenBibTeXInlineNodes(this.#argument());
      pushText(nodes, withAccent(letters, name));
    } else if (Object.hasOwn(commandTypes, name)) {
      nodes.push({ type: commandTypes[name], children: this.#argument() });
    } else if (Object.hasOwn(symbols, name)) {
      pushText(nodes, symbols[name]);
      if (hasGroup) this.#match(/\{\}/y);
      else skipSpace();
    } else if (Object.hasOwn(quotes, name)) {
      pushNodes(nodes, [{ type: 'text', text: quotes[name][0] }, ...this.#argument(), { type: 'text', text: quotes[name][1] }]);
    } else if (dropped.has(name)) {
      this.#match(/\*?(\[[^\]]*\])*/y);
      if (this.#text[this.#at] === '{') this.#argument();
    } else if (name === 'href') {
      this.#argument();
      pushNodes(nodes, this.#argument());
    } else if (Object.hasOwn(mathSymbols, name) || Object.hasOwn(mathRelations, name)) {
      pushText(nodes, mathSymbols[name] ?? mathRelations[name]);
      this.#match(/\{\}/y);
    } else if (name === 'ensuremath' && hasGroup) {
      pushNodes(nodes, this.#formula() ?? []);
    } else if (wrappers.has(name) || hasGroup) {
      if (!hasGroup) skipSpace();
    } else {
      pushText(nodes, name);
    }
  }
}

function withAccent(letters: string, name: string): string {
  // Accents replace the dot of an i
  const plain = letters.replace(/^ı/, 'i').replace(/^ȷ/, 'j');
  const [first = ''] = plain;
  const accented = (first + accents[name]).normalize('NFC');
  if (name === '"' && [...accented].length > 1) return name + letters;
  return first ? accented + plain.slice(first.length) : '';
}

const tableOf = (letters: string, signs: string): Record<string, string> => Object.fromEntries([...letters].map((letter, index) => [letter, [...signs][index]]));
const RAISED = tableOf('0123456789+−=(), ni', '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾, ⁿⁱ');
const LOWERED = tableOf('0123456789+−=(), aeoxijknmt', '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎, ₐₑₒₓᵢⱼₖₙₘₜ');

/** The same as text: "x²", "10⁻⁶", "n^(−1/2)". */
export function flattenBibTeXInlineNodes(nodes: BibTeXInlineNode[]): string {
  return nodes.map((node) => {
    if (node.type === 'text') return node.text;

    const text = flattenBibTeXInlineNodes(node.children);
    if (node.type !== 'sup' && node.type !== 'sub') return text;

    const isRaised = node.type === 'sup';
    const signs = [...text].map((letter) => (isRaised ? RAISED : LOWERED)[letter]);
    // Letters in italics are those of a formula, as in "$x^n$", and not of a word, as in "5\textsuperscript{th}"
    const isFormula = node.children.some(({ type }) => type === 'em') || /\p{Script=Greek}/u.test(text);
    if (signs.every(Boolean) && (isFormula || !/\p{L}/u.test(text))) return signs.join('');
    if (!isFormula && !(isRaised && /[/+−]/.test(text))) return text;
    return (isRaised ? '^' : '_') + ([...text].length === 1 || (!isRaised && /^\p{L}+$/u.test(text)) ? text : `(${text})`);
  }).join('');
}

export function parseBibTeXInline(value = ''): ParsedBibTeXInline {
  const parser = new InlineParser(htmlToLatex(value));
  const nodes = parser.nodes();

  return { plainText: flattenBibTeXInlineNodes(nodes).replace(/\s+/g, ' ').trim(), nodes, hardFormulas: parser.hardFormulas };
}
