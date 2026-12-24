// Reads the parts of TSX that say something to visitors: texts, lists of data and elements. It never runs code.
// What it does not understand is UNKNOWN, and callers name it in the report.
import { toString } from 'mdast-util-to-string';
import { readLine } from '../site/lib/markdownReader.ts';

export interface Element {
  tag: string;
  attributes: Record<string, Code>;
  children: (string | Code | Element)[];
  /** Positions of its own words, one for each line that has some */
  words: number[];
  start: number;
  end: number;
}

/** A piece of code that is read when its value is wanted. */
export interface Code {
  code: string;
  /** Position in the file that the element was read from */
  start: number;
}

export const UNKNOWN = Symbol('unknown');

/** An element together with the names that its code can use. */
export class View {
  readonly element: Element;
  readonly scope: Scope;

  constructor(element: Element, scope: Scope) {
    this.element = element;
    this.scope = scope;
  }
}

export type Value = string | number | boolean | null | undefined | typeof UNKNOWN | View | Value[] | { [key: string]: Value };
export type Scope = Record<string, Value>;

class Unreadable extends Error {}

/** JSX and Markdown write some signs as codes, such as &apos; and &amp;. Texts in TOML files show them as they are. */
export const withSigns = (text: string) => text.replace(/&#?\w+;/g, (code) => toString(readLine(code)));

/** Elements that show something without words */
const PICTURE = /^((motion\.)?img|Image|iframe|video|audio|object|embed)$/;
export const isPicture = ({ tag }: Element) => PICTURE.test(tag);

const isSpace = (char: string) => /\s/.test(char);
const CLOSING: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

function skipBlank(text: string, at: number): number {
  for (;;) {
    if (at < text.length && isSpace(text[at])) at++;
    else if (text.startsWith('//', at)) at = (text.indexOf('\n', at) + 1) || text.length;
    else if (text.startsWith('/*', at)) at = (text.indexOf('*/', at) + 2) || text.length;
    else return at;
  }
}

function stringEnd(text: string, at: number): number {
  const quote = text[at];
  for (let index = at + 1; index < text.length; index++) {
    if (text[index] === '\\') index++;
    else if (text[index] === quote) return index + 1;
    else if (quote === '`' && text.startsWith('${', index)) index = codeEnd(text, index + 2, '}') - 1;
    else if (quote !== '`' && text[index] === '\n') break;
  }
  throw new Unreadable();
}

/** Whether a "<" opens an element and is not a comparison or a type. */
function opensElement(text: string, at: number): boolean {
  if (text[at] !== '<' || !/[A-Za-z>]/.test(text[at + 1] ?? '')) return false;
  const before = text.slice(Math.max(at - 200, 0), at).trimEnd();
  return before === '' || /[({[,=?:&|;>]$|\breturn$/.test(before);
}

/** Where the bracket closes that was opened before `at`. The position is after the closing sign. */
function codeEnd(text: string, at: number, closing: string): number {
  for (let index = at; index < text.length; ) {
    const char = text[index];
    if (char === closing) return index + 1;
    const next = skipBlank(text, index);
    if (next !== index) index = next;
    else if (/["'`]/.test(char)) index = stringEnd(text, index);
    else if (CLOSING[char]) index = codeEnd(text, index + 1, CLOSING[char]);
    else if (opensElement(text, index)) index = readElement(text, index).end;
    else index++;
  }
  throw new Unreadable();
}

function readElement(text: string, start: number): Element {
  const [, tag] = /^<([A-Za-z][\w.:-]*)?/.exec(text.slice(start, start + 100))!;
  const element: Element = { tag: tag ?? '', attributes: {}, children: [], words: [], start, end: start };
  let at = start + 1 + (tag?.length ?? 0);

  for (;;) {
    at = skipBlank(text, at);
    if (text.startsWith('/>', at)) return { ...element, end: at + 2 };
    if (text[at] === '>') break;
    if (text[at] === '{') {
      at = codeEnd(text, at + 1, '}');
      continue;
    }
    const [name] = /^[\w:-]+/.exec(text.slice(at, at + 100)) ?? [];
    if (!name) throw new Unreadable();
    at = skipBlank(text, at + name.length);
    if (text[at] !== '=') {
      element.attributes[name] = { code: 'true', start: at };
      continue;
    }
    at = skipBlank(text, at + 1);
    const from = at;
    if (text[at] === '{') {
      at = codeEnd(text, at + 1, '}');
      element.attributes[name] = { code: text.slice(from + 1, at - 1), start: from + 1 };
    } else {
      at = text.indexOf(text[from], from + 1) + 1;
      if (!/["']/.test(text[from]) || at === 0) throw new Unreadable();
      element.attributes[name] = { code: JSON.stringify(withSigns(text.slice(from + 1, at - 1))), start: from };
    }
  }

  for (at++; at < text.length; ) {
    if (text.startsWith('</', at)) return { ...element, end: text.indexOf('>', at) + 1 };
    if (text[at] === '<') {
      const child = readElement(text, at);
      element.children.push(child);
      at = child.end;
    } else if (text[at] === '{') {
      const end = codeEnd(text, at + 1, '}');
      element.children.push({ code: text.slice(at + 1, end - 1), start: at + 1 });
      at = end;
    } else {
      const [words] = /^[^<{]+/.exec(text.slice(at))!;
      element.children.push(words);
      for (const { index } of words.matchAll(/\p{L}.*/gu)) element.words.push(at + index);
      at += words.length;
    }
  }
  throw new Unreadable();
}

/** All elements in a part of a file that are in no other element. */
export function elementsOf(text: string, from = 0, to = text.length): Element[] {
  const found: Element[] = [];
  for (let at = text.indexOf('<', from); at >= 0 && at < to; at = text.indexOf('<', at)) {
    try {
      const element = opensElement(text, at) ? readElement(text, at) : undefined;
      if (element) found.push(element);
      at = element?.end ?? at + 1;
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
      at++;
    }
  }
  return found;
}

/** All elements of a file, also those in other elements and in code such as `isOpen && <p>…</p>`. */
export function* walkElements(text: string, elements: Element['children'] = elementsOf(text)): Generator<Element> {
  for (const element of elements) {
    if (typeof element === 'string') continue;
    if ('code' in element) {
      yield* walkElements(text, elementsOf(text, element.start, element.start + element.code.length));
      continue;
    }
    yield element;
    yield* walkElements(text, element.children);
  }
}

/** Positions of everything that visitors see in the elements of a file: words, pictures and videos. */
export function shownIn(text: string): number[] {
  const inCode = (child: Element['children'][number]) => {
    const value = typeof child === 'object' && 'code' in child && evaluate(child.code);
    return typeof value === 'string' && /\p{L}/u.test(value) ? [(child as Code).start] : [];
  };
  return [...walkElements(text)].flatMap((element) => [...(isPicture(element) ? [element.start] : []), ...element.words, ...element.children.flatMap(inCode)]);
}

/** The words in an element, such as those of a link. */
export function textOf({ children }: Element): string {
  const words = children.map((child) => {
    if (typeof child === 'string') return withSigns(child);
    const value = 'code' in child ? evaluate(child.code) : new View(child, {});
    return value instanceof View ? textOf(value.element) : typeof value === 'string' ? value : '';
  });
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

/** Start and end of the brackets { } around a position. */
export function tableAround(text: string, position: number): { start: number; end: number } | undefined {
  for (let start = text.lastIndexOf('{', position); start >= 0; start = start === 0 ? -1 : text.lastIndexOf('{', start - 1)) {
    try {
      const end = codeEnd(text, start + 1, '}');
      if (end > position) return { start, end };
    } catch (error) {
      if (!(error instanceof Unreadable)) throw error;
    }
  }
  return undefined;
}

const isTable = (value: Value): value is { [key: string]: Value } => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof View);

/** Reads one expression after the other. */
class Reader {
  private at = 0;
  private readonly text: string;
  private readonly scope: Scope;

  constructor(text: string, scope: Scope, at = 0) {
    this.text = text;
    this.scope = scope;
    this.at = at;
  }

  private blank() {
    this.at = skipBlank(this.text, this.at);
  }

  private take(sign: string): boolean {
    this.blank();
    if (!this.text.startsWith(sign, this.at)) return false;
    this.at += sign.length;
    return true;
  }

  private expect(sign: string) {
    if (!this.take(sign)) throw new Unreadable();
  }

  expression(): Value {
    const condition = this.either();
    this.blank();
    if (this.text[this.at] !== '?' || this.text[this.at + 1] === '.') return condition;
    this.at++;
    const yes = this.expression();
    this.expect(':');
    const no = this.expression();
    // Nobody knows what is shown, so the side that says something is taken
    if (condition === UNKNOWN) return yes === null || yes === '' || yes === undefined || yes === UNKNOWN ? no : yes;
    return condition ? yes : no;
  }

  private either(): Value {
    let left = this.sum();
    for (;;) {
      if (this.take('&&')) {
        const right = this.sum();
        left = left === UNKNOWN || left ? right : left;
      } else if (this.take('||')) {
        const right = this.sum();
        left = left === UNKNOWN || !left ? right : left;
      } else if (this.take('??')) {
        const right = this.sum();
        left = left === UNKNOWN || left === undefined || left === null ? right : left;
      } else return left;
    }
  }

  private sum(): Value {
    let left = this.unary();
    for (;;) {
      if (this.take('===') || this.take('==')) {
        const right = this.unary();
        left = this.isLanguage(left, right) ?? (left === UNKNOWN || right === UNKNOWN ? UNKNOWN : left === right);
      } else if (this.take('!==') || this.take('!=')) {
        const right = this.unary();
        left = left === UNKNOWN || right === UNKNOWN ? UNKNOWN : left !== right;
      } else if (this.take('>=') || this.take('<=') || this.take('>') || (!opensElement(this.text, this.at) && this.take('<'))) {
        this.unary();
        left = UNKNOWN;
      } else if (this.take('+')) {
        const right = this.unary();
        left = [left, right].every((value) => typeof value === 'string' || typeof value === 'number') ? `${String(left)}${String(right)}` : UNKNOWN;
      } else return left;
    }
  }

  /** Whatever is compared with "zh" is the language of the visitor. */
  private isLanguage(left: Value, right: Value): boolean | undefined {
    return left === UNKNOWN && typeof right === 'string' && /^(zh|en)\b/.test(right) ? String(this.scope.locale).startsWith(right.slice(0, 2)) : undefined;
  }

  private unary(): Value {
    if (this.take('!')) {
      const value = this.unary();
      return value === UNKNOWN ? UNKNOWN : !value;
    }
    return this.postfix(this.primary());
  }

  private postfix(start: Value): Value {
    let value = start;
    for (;;) {
      this.blank();
      const { text, at } = this;
      const [, name] = /^\??\.([A-Za-z_$][\w$]*)/.exec(text.slice(at, at + 80)) ?? [];
      if (name) {
        this.at += text.slice(at).indexOf(name) + name.length;
        this.blank();
        if (text[this.at] === '(') value = this.call(value, name);
        else value = isTable(value) ? value[name] : UNKNOWN;
      } else if (text[at] === '[' || text.startsWith('?.[', at)) {
        this.at = text.indexOf('[', at) + 1;
        const key = this.expression();
        this.expect(']');
        value = isTable(value) && typeof key === 'string' ? value[key] : Array.isArray(value) && typeof key === 'number' ? value[key] : UNKNOWN;
      } else if (text[at] === '(') {
        this.at = codeEnd(text, at + 1, ')');
        value = UNKNOWN;
      } else if (/^as\s+[\w.<>[\]| ]+/.test(text.slice(at, at + 40))) {
        this.at += /^as\s+[\w.<>[\]| ]+/.exec(text.slice(at))![0].length;
      } else if (text[at] === '!' && text[at + 1] !== '=') this.at++;
      else return value;
    }
  }

  private call(object: Value, name: string): Value {
    const start = this.at + 1;
    this.at = codeEnd(this.text, start, ')');
    const argument = this.text.slice(start, this.at - 1);
    if (name === 'map' && Array.isArray(object)) return object.map((item, index) => callArrow(argument, this.scope, [item, index]));
    if (name === 'startsWith') {
      const start = evaluate(argument, this.scope);
      return typeof object === 'string' ? object.startsWith(String(start)) : this.isLanguage(object, start) ?? UNKNOWN;
    }
    // These only choose or order what is there, and all of it is wanted
    return ['filter', 'slice', 'sort', 'trim', 'toString'].includes(name) ? object : UNKNOWN;
  }

  private primary(): Value {
    this.blank();
    const { text, at, scope } = this;
    const char = text[at];

    if (char === undefined) throw new Unreadable();
    if (opensElement(text, at) || (char === '<' && at === 0)) {
      const element = readElement(text, at);
      this.at = element.end;
      return new View(element, scope);
    }
    if (char === '"' || char === "'") {
      this.at = stringEnd(text, at);
      return unescape(text.slice(at + 1, this.at - 1));
    }
    if (char === '`') {
      this.at = stringEnd(text, at);
      return this.template(text.slice(at + 1, this.at - 1));
    }
    if (char === '[') return this.list();
    if (char === '{') return this.table();
    if (char === '(') {
      const end = codeEnd(text, at + 1, ')');
      const [arrow] = /^\s*(:[^=]+)?=>\s*/.exec(text.slice(end, end + 60)) ?? [];
      if (arrow) {
        this.at = end + arrow.length;
        if (text[this.at] === '{') this.at = codeEnd(text, this.at + 1, '}');
        else this.expression();
        return UNKNOWN;
      }
      this.at++;
      const value = this.expression();
      this.expect(')');
      return value;
    }
    const [number] = /^-?\d[\d_.]*/.exec(text.slice(at, at + 40)) ?? [];
    if (number) {
      this.at += number.length;
      return Number(number.replaceAll('_', ''));
    }
    const [word] = /^[A-Za-z_$][\w$]*/.exec(text.slice(at, at + 100)) ?? [];
    if (!word) throw new Unreadable();
    this.at += word.length;
    if (word === 'true' || word === 'false') return word === 'true';
    if (word === 'null' || word === 'undefined') return null;
    if (word === 'typeof' || word === 'new' || word === 'await') {
      this.unary();
      return UNKNOWN;
    }
    return Object.hasOwn(scope, word) ? scope[word] : UNKNOWN;
  }

  private template(source: string): Value {
    let result = '';
    for (let at = 0; at < source.length; ) {
      if (source.startsWith('${', at)) {
        const end = codeEnd(source, at + 2, '}');
        const value = evaluate(source.slice(at + 2, end - 1), this.scope);
        if (typeof value !== 'string' && typeof value !== 'number') return UNKNOWN;
        result += value;
        at = end;
      } else {
        const next = source[at] === '\\' ? 2 : 1;
        result += unescape(source.slice(at, at + next));
        at += next;
      }
    }
    return result;
  }

  private list(): Value {
    this.expect('[');
    const items: Value[] = [];
    while (!this.take(']')) {
      if (this.take('...')) {
        const more = this.expression();
        items.push(...(Array.isArray(more) ? more : [UNKNOWN as Value]));
      } else items.push(this.expression());
      if (!this.take(',')) {
        this.expect(']');
        break;
      }
    }
    return items;
  }

  private table(): Value {
    this.expect('{');
    const table: { [key: string]: Value } = {};
    while (!this.take('}')) {
      if (this.take('...')) {
        const more = this.expression();
        if (isTable(more)) Object.assign(table, more);
      } else {
        this.blank();
        const [, quoted, bare] = /^(?:"([^"]*)"|'[^']*'|([\w$]+))/.exec(this.text.slice(this.at, this.at + 200)) ?? [];
        const [whole] = /^(?:"[^"]*"|'[^']*'|[\w$]+)/.exec(this.text.slice(this.at, this.at + 200)) ?? [];
        if (!whole) throw new Unreadable();
        const key = quoted ?? bare ?? whole.slice(1, -1);
        this.at += whole.length;
        table[key] = this.take(':') ? this.expression() : (this.scope[key] ?? UNKNOWN);
        // A function in short form
        this.blank();
        if (this.text[this.at] === '(') throw new Unreadable();
      }
      if (!this.take(',')) {
        this.expect('}');
        break;
      }
    }
    return table;
  }
}

const unescape = (text: string) =>
  text.replace(/\\(u\{?([\da-f]+)\}?|n|t|\n|[^])/gi, (_, all: string, code?: string) => (code ? String.fromCodePoint(parseInt(code, 16)) : { n: '\n', t: '\t', '\n': '' }[all] ?? all));

/** The value of an expression, or UNKNOWN. */
export function evaluate(code: string, scope: Scope = {}, at = 0): Value {
  try {
    return new Reader(code, scope, at).expression();
  } catch (error) {
    if (error instanceof Unreadable || error instanceof RangeError) return UNKNOWN;
    throw error;
  }
}

/** What a function gives back: `=> value` or the last `return value`. */
export function bodyOf(code: string): string | undefined {
  const [head] = /^\s*(async\s*)?(\([^]*?\)|[\w$]+)\s*(:[^=]*)?=>\s*/.exec(code) ?? [];
  if (head && code[head.length] !== '{') return code.slice(head.length);
  const at = code.lastIndexOf('return');
  return at < 0 ? undefined : code.slice(at + 'return'.length);
}

/** Names of the parameters: `(item, index)` or `({ title, link })`. */
export function bind(parameters: string, values: Value[]): Scope {
  const table = /^\s*\(?\s*\{([^}]*)\}/.exec(parameters)?.[1];
  if (table !== undefined) {
    const [first] = values;
    return Object.fromEntries(table.split(',').flatMap((part) => {
      const [, name, other, fallback] = /^(\w+)(?:\s*:\s*(\w+))?(?:\s*=\s*([^]+))?$/.exec(part.trim()) ?? [];
      const given = isTable(first) ? first[name] : UNKNOWN;
      return name ? [[other ?? name, given === undefined && fallback ? evaluate(fallback) : given]] : [];
    }));
  }
  const names = parameters.replace(/^\s*\(/, '').split(',').map((part) => /^\s*(\w+)/.exec(part)?.[1]);
  return Object.fromEntries(names.flatMap((name, index) => (name ? [[name, values[index]]] : [])));
}

function callArrow(code: string, scope: Scope, values: Value[]): Value {
  const [parameters] = /^\s*(\([^)]*\)|\w+)/.exec(code) ?? [];
  const body = bodyOf(code);
  return parameters && body !== undefined ? evaluate(body, { ...scope, ...bind(parameters, values) }) : UNKNOWN;
}

/** The data that a file keeps in `const name = …`, read in the given language. */
export function constantsOf(text: string, language: string, more: Scope = {}): Scope {
  const scope: Scope = { ...more, locale: language };
  for (const { 0: found, 1: name, index } of text.matchAll(/\bconst\s+(\w+)\s*(?::\s*(?:[^=\n]|=>)+)?=\s*(?=[["'`{\d\w(])/g)) {
    const value = evaluate(text, scope, index + found.length);
    if (value !== UNKNOWN && !Object.hasOwn(scope, name)) scope[name] = value;
  }
  return scope;
}
