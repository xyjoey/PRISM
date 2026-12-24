// Turns formatted text from web pages, Word and Google Docs into Markdown when it is pasted.
import { fenceFor, inBrackets } from './writing.ts';

const BLOCKS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'FIGURE', 'FIGCAPTION', 'DL', 'DT', 'DD', 'BODY', 'HTML', 'CENTER', 'ADDRESS', 'ASIDE', 'NAV']);
const SKIPPED = new Set(['SCRIPT', 'STYLE', 'TITLE', 'HEAD', 'META', 'LINK', 'BUTTON', 'INPUT', 'SVG', 'NOSCRIPT', 'TEMPLATE']);

/** Marks where a line has to break, apart from the spaces of the page */
const BREAK = '\ue000';

const styleOf = (element: Element, name: string) => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`, 'i').exec(element.getAttribute('style') ?? '')?.[1].trim().toLowerCase();

/** A formula in LaTeX, as abstracts have it, and not two prices */
const FORMULA = /(\$\$?(?=\S)(?:[^$\n]*[\\^_{}=][^$\n]*|[a-z]\w?)(?<=\S)\$\$?(?!\d))/i;
/** Letters that would mean something in Markdown */
const escape = (text: string) => text.split(FORMULA).map((part, index) => (index % 2 ? part : part.replace(/[\\`*$]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|<(?=[a-z/!])/giu, String.raw`\$&`))).join('');

/** Marks stand right at the words, and the spaces outside. Each line has its own. */
const wrap = (text: string, mark: string) =>
  text.split(BREAK).map((line) => line.replace(/^(\s*)([^]*?)(\s*)$/, (all, before: string, words: string, after: string) => (words ? `${before}${mark}${words}${mark}${after}` : all))).join(BREAK);

interface Marks {
  isBold: boolean;
  isItalic: boolean;
}

/** A style counts more than the name of the element: Google Docs puts everything into one <b> that is not bold. */
function marksOf(element: Element): Marks {
  const [weight, slant] = [styleOf(element, 'font-weight'), styleOf(element, 'font-style')];
  return {
    isBold: weight ? /^(bold|[6-9]00)/.test(weight) : /^(B|STRONG)$/i.test(element.nodeName),
    isItalic: slant ? /italic|oblique/.test(slant) : /^(I|EM|CITE)$/i.test(element.nodeName),
  };
}

function inline(node: Node, marks: Marks = { isBold: false, isItalic: false }): string {
  if (node.nodeType === 3) return escape(node.nodeValue!.replace(/[\s\ue000]+/g, ' '));
  if (node.nodeType !== 1) return '';
  const element = node as Element;
  const name = element.nodeName.toUpperCase();
  if (SKIPPED.has(name)) return '';
  if (name === 'BR') return BREAK;
  if (name === 'IMG') return pictureOf(element);

  // Formulas bring their source along
  const formula = element.matches('.katex, math, mjx-container') ? element.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() : undefined;
  if (formula) return `$${formula}$`;
  // Websites made with PRISM draw a long formula in parts, and the first one has the source
  if (element.matches('.katex-part')) return '';
  if (/^(CODE|KBD|SAMP|TT)$/.test(name)) return element.textContent!.trim() ? `\`${element.textContent!.trim().replace(/\s+/g, ' ')}\`` : '';

  const { isBold, isItalic } = marksOf(element);
  const next = { isBold: marks.isBold || isBold, isItalic: marks.isItalic || isItalic };
  const text = [...element.childNodes].map((child) => inline(child, next)).join('');

  const address = name === 'A' ? element.getAttribute('href') : null;
  const linked = address && /^(https?:|mailto:)/i.test(address) && text.trim() ? (text.trim() === escape(address) ? address : wrap(text, '\ue001').replace(/\ue001([^]*?)\ue001/g, (_, words: string) => `[${words}](${inBrackets(address)})`)) : text;
  const mark = `${isBold && !marks.isBold ? '**' : ''}${isItalic && !marks.isItalic ? '*' : ''}`;
  return mark ? wrap(linked, mark) : linked;
}

function pictureOf(element: Element): string {
  const address = element.getAttribute('src') ?? '';
  return /^https?:/i.test(address) ? `![${escape(element.getAttribute('alt') ?? '').replace(/\s+/g, ' ')}](${inBrackets(address)})` : '';
}

const tidy = (text: string) => text.replace(/\u00a0/g, ' ').replace(/ *\ue000 */g, BREAK).replace(/ {2,}/g, ' ').replace(/^[ \ue000]+|[ \ue000]+$/g, '');
/** A line of words must not start like a heading or a list. */
const line = (text: string) => tidy(text).split(BREAK).map((part) => part.replace(/^([#>+-]|\d+[.)])(?=\s)/, String.raw`\$&`)).join('  \n');

const indent = (text: string, by: string) => text.replace(/\n(?=[^\n])/g, `\n${by}`);

function list(element: Element): string {
  const start = Number(element.getAttribute('start') ?? 1) || 1;
  const lines: string[] = [];
  for (const child of element.children) {
    const sign = element.nodeName.toUpperCase() === 'OL' ? `${start + lines.length}. ` : '- ';
    if (/^(UL|OL)$/i.test(child.nodeName)) {
      // Google Docs puts inner lists next to their point and not into it
      const by = ' '.repeat(sign.length);
      lines.push(by + indent(list(child), by));
    } else lines.push(sign + indent(blocks(child).join('\n').trim(), ' '.repeat(sign.length)));
  }
  return lines.join('\n');
}

function table(element: Element): string {
  const rows = [...element.querySelectorAll('tr')].map((row) => [...row.children].map((cell) => tidy(inline(cell)).replaceAll(BREAK, ' ').replaceAll('|', String.raw`\|`)));
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width < 2) return rows.flat().join('\n\n');
  const write = (cells: string[]) => `| ${Array.from({ length: width }, (_, index) => cells[index] ?? '').join(' | ')} |`;
  return [write(rows[0]), `|${' --- |'.repeat(width)}`, ...rows.slice(1).map(write)].join('\n');
}

/** Word writes the points of a list as paragraphs with a sign of their own. */
function wordPoint(element: Element): string | undefined {
  const level = /level(\d)/.exec(styleOf(element, 'mso-list') ?? '')?.[1];
  if (!level) return undefined;
  const copy = element.cloneNode(true) as Element;
  const sign = [...copy.querySelectorAll('[style*="mso-list"]')].map((part) => {
    part.remove();
    return part.textContent!.trim();
  })[0] ?? '';
  return `${'   '.repeat(Number(level) - 1)}${/^\d+[.)]/.test(sign) ? sign.replace(/[)]$/, '.') : '-'} ${tidy(inline(copy)).replaceAll(BREAK, ' ')}`;
}

function blocks(parent: Node): string[] {
  const found: string[] = [];
  let words = '';
  let isInList = false;
  const add = (text: string) => {
    isInList = false;
    if (text) found.push(text);
  };
  const flush = () => {
    if (tidy(words)) add(line(words));
    words = '';
  };

  for (const node of parent.childNodes) {
    const name = node.nodeName.toUpperCase();
    const element = node as Element;
    if (node.nodeType !== 1 || SKIPPED.has(name)) {
      words += inline(node);
      continue;
    }
    const isOuter = !BLOCKS.has(name) && [...element.children].some((child) => BLOCKS.has(child.nodeName.toUpperCase()) || /^(H[1-6]|UL|OL|TABLE|PRE|BLOCKQUOTE)$/i.test(child.nodeName)) && !/^(UL|OL|TABLE|PRE|BLOCKQUOTE)$/.test(name);
    const point = name === 'P' ? wordPoint(element) : undefined;
    if (point !== undefined) {
      flush();
      if (isInList) found.push(`${found.pop()}\n${point}`);
      else found.push(point);
      isInList = true;
    } else if (/^H[1-6]$/.test(name)) {
      flush();
      const heading = tidy([...element.childNodes].map((child) => inline(child, { isBold: true, isItalic: false })).join('')).replaceAll(BREAK, ' ');
      if (heading) add(`${'#'.repeat(Number(name[1]))} ${heading}`);
    } else if (name === 'UL' || name === 'OL') {
      flush();
      add(list(element));
    } else if (name === 'BLOCKQUOTE') {
      flush();
      add(blocks(element).join('\n\n').replace(/^/gm, '> ').replace(/^> $/gm, '>'));
    } else if (name === 'PRE') {
      flush();
      const language = /(?:language|lang|highlight-source)-([\w+-]+)/.exec(`${element.className} ${element.firstElementChild?.className ?? ''}`)?.[1] ?? '';
      const code = element.textContent!.replace(/\n$/, '');
      const fence = fenceFor(code);
      add(`${fence}${language}\n${code}\n${fence}`);
    } else if (name === 'TABLE') {
      flush();
      add(table(element));
    } else if (name === 'HR') {
      flush();
      add('---');
    } else if (BLOCKS.has(name) || isOuter || name === 'LI' || name === 'TD') {
      flush();
      blocks(element).forEach(add);
    } else words += inline(element);
  }
  flush();
  return found;
}

const keepsSpaces = (element: Element) => /^pre\b/.test(styleOf(element, 'white-space') ?? '');

/** Editors for code paint the letters, and pages with code may have a table with a row for each line. Both mean plain text. */
function isPaintedCode(body: Element, all: Element[]): boolean {
  if (body.querySelector('h1, h2, h3, a[href], ul, ol, p, [id^="docs-internal-guid"]')) return false;
  const cells = [...body.querySelectorAll('td, th')].filter((cell) => cell.textContent!.trim());
  return cells.length > 0 ? cells.every((cell) => keepsSpaces(cell) || [...cell.children].some(keepsSpaces)) : all.some(keepsSpaces);
}

/** The pasted HTML as Markdown. Nothing if there is no more in it than plain text. */
export function fromHtml(html: string): string | undefined {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const all = [...body.querySelectorAll('*')];
  // Browsers write the style of every letter along, also of plain ones
  const isFormatted = body.querySelector('h1, h2, h3, h4, h5, h6, a[href], ul, ol, blockquote, table, img, pre, code, hr, .katex, math, [style*="mso-list"]') || all.some((element) => Object.values(marksOf(element)).includes(true));
  if (!isFormatted || isPaintedCode(body, all)) return undefined;
  return blocks(body).join('\n\n').replace(/[ \t]+\n(?!\n)/g, (space) => (/^ {2}\n$/.test(space) ? space : '\n')).trim() || undefined;
}
