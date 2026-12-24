// Writes a formula in LaTeX that a web page shows as MathML. Signs such as "≤" and "ψ" stay as they are, because KaTeX reads them too.

const VARIANTS: Record<string, string> = { normal: 'mathrm', bold: 'mathbf', 'bold-italic': 'boldsymbol', 'double-struck': 'mathbb', script: 'mathcal', fraktur: 'mathfrak', 'sans-serif': 'mathsf', monospace: 'mathtt' };
const ACCENTS: Record<string, string> = { hat: '^ˆ', tilde: '~˜', bar: '¯ˉ', vec: '\u20d7', dot: '˙', ddot: '¨', check: 'ˇ', breve: '˘', acute: '´ˊ', grave: '`ˋ', mathring: '˚', overline: '‾', overbrace: '⏞', underbrace: '⏟' };
const accentOf = (sign: string) => Object.keys(ACCENTS).find((name) => sign && ACCENTS[name].includes(sign));
const WIDE: Record<string, string> = { hat: 'widehat', tilde: 'widetilde', bar: 'overline' };
const FUNCTIONS = /^(?:arc(?:cos|sin|tan)|arg|cosh?|cot|coth|csc|deg|det|dim|exp|gcd|hom|inf|ker|lg|lim|liminf|limsup|ln|log|max|min|Pr|sec|sinh?|sup|tanh?)$/;
/** Their limits stand above and below */
const LARGE = /^(?:[∑∏∐∫∬∭∮⋀⋁⋂⋃⨀⨁⨂⨄⨆]|\\[a-z]+|\\(?:operatorname|overbrace|underbrace)\{.*\})$/i;
const SIGNS: Record<string, string> = { '\\': '\\backslash', '−': '-', '~': '\\sim', '^': '\\text{\\^{}}', '∥': '\\|' };

const childrenOf = (node: Node) => [...node.childNodes].filter((child) => child.nodeType === 1) as Element[];
const escape = (text: string) => text.replace(/[%#&$_{}]/g, String.raw`\$&`);
const write = (text: string) => escape(text.replace(/[\\−~^∥]/g, (sign) => SIGNS[sign])).replace(/(.)\u0338/gu, String.raw`\not $1`);
/** Signs that nobody sees, such as the one between a function and what it is applied to */
const visible = (text: string | null) => (text ?? '').replace(/[\u200b\u2061-\u2064\s]/g, '');

/** A command needs a space before the next letter, and letters of the same kind stand together. */
const join = (parts: string[]) =>
  parts.filter(Boolean).reduce((all, part) => (/\\[a-z]+$/i.test(all) && /^[a-z]/i.test(part) ? `${all} ${part}` : all + part), '')
    .replace(/\\(math[a-z]+)\{[a-z\d]+\}(?:\\\1\{[a-z\d]+\})+/gi, (run, name: string) => `\\${name}{${run.replace(/\\[a-z]+\{|\}/gi, '')}}`);
const inBraces = (latex: string) => (/^[^\\]$/u.test(latex) ? latex : `{${latex}}`);
const asBase = (latex: string) => (/^(?:[^\\]?|\d+|\\\||\\[a-z]+(?:\{[^{}]*\})?)$/iu.test(latex) ? latex : `{${latex}}`);

function word(element: Element): string {
  const text = visible(element.textContent);
  const isWord = /^[a-z]{2,}$/i.test(text);
  if (isWord && FUNCTIONS.test(text)) return `\\${text}`;
  if (isWord && element.nextSibling?.textContent === '\u2061') return `\\operatorname{${text}}`;
  // As a letter it is the line of an absolute value, and as an operator it means "such that"
  if (text === '∣' && element.nodeName.toLowerCase() === 'mi') return '|';
  const variant = VARIANTS[element.getAttribute('mathvariant') ?? ''] ?? (isWord ? 'mathrm' : undefined);
  return variant && (variant === 'mathrm' ? /[a-z]/i : /[\p{L}\d]/u).test(text) ? `\\${variant}{${write(text)}}` : write(text);
}

function space(width: number): string {
  return width >= 2 ? '\\qquad ' : width >= 1 ? '\\quad ' : width > 0.25 ? '\\;' : width > 0.2 ? '\\:' : width > 0 ? '\\,' : '';
}

function words(element: Element): string {
  const text = element.textContent!.replaceAll('\\', '\\textbackslash ');
  // KaTeX writes narrow spaces as such letters
  const narrow = { '\u200a': 0.05, '\u2009': 0.17, '\u2009\u200a': 0.22, '\u2005\u200a': 0.28 }[text];
  return narrow ? space(narrow) : visible(text) ? `\\text{${escape(text.replace(/\s+/g, ' '))}}` : /\u2063/.test(text) ? '' : '\\ ';
}

function row(element: Element): string {
  const parts = childrenOf(element);
  // Those with a size of their own do not grow with what stands between them
  const isFence = (part: Element) => part.nodeName.toLowerCase() === 'mo' && !part.getAttribute('minsize') && (part.getAttribute('fence') === 'true' || /^(OPEN|CLOSE)$/.test(part.getAttribute('data-mjx-texclass') ?? ''));
  const [left, right] = [parts[0], parts.at(-1)].map((part) => (part && parts.length > 1 && isFence(part) ? word(part).replace('∣', '|') : ''));
  const inside = parts.slice(left ? 1 : 0, parts.length > 1 && isFence(parts.at(-1)!) ? -1 : undefined);
  if (left === '\\{' && !right && inside.length === 1 && inside[0].nodeName.toLowerCase() === 'mtable') return table(inside[0], 'cases');
  const inner = join(inside.map(toLatex));
  return left || right ? `\\left${left || '.'}${/^[a-z]/i.test(inner) ? ' ' : ''}${inner}\\right${right || '.'}` : inner;
}

function withLimits(base: Element, below?: Element, above?: Element): string {
  const latex = toLatex(base);
  if (LARGE.test(latex)) return latex + (below ? `_${inBraces(toLatex(below))}` : '') + (above ? `^${inBraces(toLatex(above))}` : '');
  const put = (what: string, limit: Element | undefined, name: string) => {
    if (!limit) return what;
    const accent = accentOf(visible(limit.textContent));
    if (!accent) return `\\${name}{${toLatex(limit)}}{${what}}`;
    const isBelow = name === 'underset' && accent === 'overline';
    return `\\${isBelow ? 'underline' : limit.getAttribute('stretchy') === 'true' ? (WIDE[accent] ?? accent) : accent}{${what}}`;
  };
  return put(put(latex, above, 'overset'), below, 'underset');
}

function table(element: Element, kind?: string): string {
  const rows = childrenOf(element).map((line) => childrenOf(line).map(toLatex));
  // An equation with a number stands in the middle of an invisible table
  if (element.getAttribute('width') === '100%') return rows.map((cells) => cells[1] ?? '').join('');
  const name = kind ?? (/right/.test(element.getAttribute('columnalign') ?? '') ? 'aligned' : 'matrix');
  return `\\begin{${name}}${rows.map((cells) => cells.join(' & ')).join(' \\\\ ')}\\end{${name}}`;
}

/** An element of MathML and everything in it as LaTeX */
export function toLatex(element: Element): string {
  const name = element.nodeName.toLowerCase();
  // KaTeX leaves the invisible sign behind a function next to it, where only a base and its limits belong
  const parts = childrenOf(element).filter((part) => part.nodeName.toLowerCase() !== 'mo' || visible(part.textContent));
  const [first, second, third] = parts;
  switch (name) {
    case 'semantics': return first ? toLatex(first) : '';
    case 'annotation': case 'annotation-xml': return '';
    case 'mi': case 'mn': case 'mo': return parts.length > 0 ? join(parts.map(toLatex)) : word(element);
    case 'mtext': case 'ms': return words(element);
    case 'mspace': return space(parseFloat(element.getAttribute('width') ?? ''));
    case 'msqrt': return `\\sqrt{${join(parts.map(toLatex))}}`;
    case 'mphantom': return `\\phantom{${join(parts.map(toLatex))}}`;
    case 'mtable': return table(element);
    case 'math': case 'mrow': case 'mstyle': case 'mpadded': case 'mtd': return row(element);
  }
  if (!second) return join(parts.map(toLatex));
  switch (name) {
    case 'mfrac': return /^0(?!\.\d*[1-9])/.test(element.getAttribute('linethickness') ?? '') ? `{${toLatex(first)} \\atop ${toLatex(second)}}` : `\\frac{${toLatex(first)}}{${toLatex(second)}}`;
    case 'mroot': return `\\sqrt[${toLatex(second)}]{${toLatex(first)}}`;
    case 'msub': return `${asBase(toLatex(first))}_${inBraces(toLatex(second))}`;
    case 'msup': return asBase(toLatex(first)) + (/^′+$/.test(visible(second.textContent)) ? "'".repeat(visible(second.textContent).length) : `^${inBraces(toLatex(second))}`);
    case 'msubsup': return `${asBase(toLatex(first))}_${inBraces(toLatex(second))}${third ? `^${inBraces(toLatex(third))}` : ''}`;
    case 'munder': return withLimits(first, second);
    case 'mover': return withLimits(first, undefined, second);
    case 'munderover': return withLimits(first, second, third);
    default: return join(parts.map(toLatex));
  }
}
