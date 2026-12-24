// Writes down what a page or component made of TSX shows, as Markdown.
import { bind, constantsOf, elementsOf, evaluate, isPicture, UNKNOWN, View, withSigns, type Element, type Scope, type Value } from './code.ts';

export interface CodeText {
  markdown: string;
  /** Pieces of code that show something nobody can know without running them. */
  missing: string[];
}

export const MESSAGES = 'src/lib/i18n/messages.ts';

const HEADING = /^h[1-6]$/;
const HIDDEN = /^(svg|style|script|input|select|textarea|canvas)$|Icon$/;
const INLINE = /^(span|small|sup|sub|time|label|b|strong|em|i|code|a|Link|motion\.(span|a))$/;
const MAX_DEPTH = 8;

/** Finds `@/components/X` and `./X` among the files of the site. */
function findImport(files: Record<string, string>, from: string, address: string): string | undefined {
  const parts = address.startsWith('@/') ? ['src', ...address.slice(2).split('/')] : [...from.split('/').slice(0, -1), ...address.split('/')];
  const path = parts.reduce<string[]>((all, part) => (part === '..' ? all.slice(0, -1) : part === '.' ? all : [...all, part]), []).join('/');
  return ['', '.tsx', '.ts', '.jsx', '.js', '.json', '/index.tsx', '/index.ts'].map((ending) => path + ending).find((file) => Object.hasOwn(files, file));
}

function importsOf(files: Record<string, string>, path: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const [, names, address] of files[path].matchAll(/^\s*import\s+([^'"]+?)\s+from\s+['"]([^'"]+)['"]/gm)) {
    const file = findImport(files, path, address);
    if (file) for (const name of names.match(/[\w$]+/g) ?? []) if (!['type', 'as'].includes(name)) found.set(name, file);
  }
  return found;
}

/** Codes such as &apos;, apart from those without which Markdown would read something else */
const CODES = /&(?!amp;#?\w+;|lt;[a-z/!?]|gt;)#?\w+;/gi;

/** Texts of JSX lose their line breaks. */
function plainText(source: string): string {
  const text = source.replace(CODES, (code) => withSigns(code));
  const lines = text.split('\n').map((line, index, all) => (index === 0 ? line.trimEnd() : index === all.length - 1 ? line.trimStart() : line.trim()));
  return lines.length === 1 ? text : lines.filter((line, index) => line || index === 0 || index === lines.length - 1).join(' ').replace(/ {2,}/g, ' ');
}

export function textOfCode(files: Record<string, string>, path: string, language: string): CodeText {
  const missing = new Set<string>();
  const scopes = new Map<string, Scope>();
  /** Components that are being written down, so that one that contains itself comes to an end */
  const open: string[] = [];

  const scopeOf = (file: string): Scope => {
    if (!scopes.has(file)) {
      scopes.set(file, {});
      const shared: Scope = {};
      for (const [name, source] of importsOf(files, file)) {
        const value = source.endsWith('.json') ? evaluate(files[source]) : /\bconst\s/.test(files[source]) ? scopeOf(source)[name] : UNKNOWN;
        if (value !== undefined && value !== UNKNOWN) shared[name] = value;
      }
      const [, messages] = /\bconst\s+(\w+)\s*=\s*useMessages\(\)/.exec(files[file]) ?? [];
      if (messages && Object.hasOwn(files, MESSAGES)) shared[messages] = scopeOf(MESSAGES)[language] ?? scopeOf(MESSAGES).en;
      scopes.set(file, constantsOf(files[file], language, shared));
    }
    return scopes.get(file)!;
  };

  /** The element that a component gives back, with its properties filled in. */
  const component = (name: string, file: string, properties: Value): { view: View; file: string } | undefined => {
    const text = files[file];
    const declared = name === 'default' ? /export\s+default\s+(?:async\s+)?function\s*\w*\s*\(/ : new RegExp(`\\bfunction\\s+${name}\\s*\\(|\\bconst\\s+${name}\\s*[:=]`);
    const at = text.search(declared);
    if (at < 0) {
      const source = importsOf(files, file).get(name);
      if (source) return component(new RegExp(`\\b(function|const)\\s+${name}\\b`).test(files[source]) ? name : 'default', source, properties);
      const [, main] = name === 'default' ? /export\s+default\s+(\w+)/.exec(text) ?? [] : [];
      return main && main !== 'function' ? component(main, file, properties) : undefined;
    }
    const next = /\n(?:export\s|function\s|const\s+[A-Z])/.exec(text.slice(at + 1));
    const body = text.slice(at, next ? at + 1 + next.index : undefined);
    const [element] = elementsOf(body).sort((a, b) => b.end - b.start - (a.end - a.start));
    const [parameters] = /\([^)]*\)/.exec(body) ?? ['()'];
    return element && { view: new View(element, { ...scopeOf(file), ...bind(parameters, [properties]) }), file };
  };

  const attribute = (element: Element, name: string, scope: Scope): string | undefined => {
    const value = element.attributes[name] && evaluate(element.attributes[name].code, scope);
    return typeof value === 'string' ? value : undefined;
  };

  const show = (value: Value, file: string, depth: number, code: string): string => {
    if (Array.isArray(value)) return value.map((item) => show(item, file, depth, code)).join('');
    if (value instanceof View) return render(value.element, value.scope, file, depth);
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (value === UNKNOWN && !/^\s*(\/\*|children\b)/.test(code) && code.trim()) missing.add(code.trim().replace(/\s+/g, ' ').slice(0, 60));
    return '';
  };

  const inner = (element: Element, scope: Scope, file: string, depth: number) =>
    element.children.map((child) => {
      if (typeof child === 'string') return plainText(child);
      return 'code' in child ? show(evaluate(child.code, scope), file, depth, child.code) : render(child, scope, file, depth);
    }).join('');

  const render = (element: Element, scope: Scope, file: string, depth: number): string => {
    const { tag } = element;
    if (HIDDEN.test(tag) || depth > MAX_DEPTH) return '';
    const name = tag.replace(/^motion\./, '');

    if (/^[A-Z]/.test(name) && !['Link', 'Image'].includes(name)) {
      const properties: Value = {};
      for (const [key, { code }] of Object.entries(element.attributes)) properties[key] = evaluate(code, scope);
      const own = open.includes(name) ? undefined : component(name, file, properties);
      if (own) {
        open.push(name);
        const text = render(own.view.element, own.view.scope, own.file, depth + 1);
        open.pop();
        return `\n\n${text}\n\n${inner(element, scope, file, depth + 1)}`;
      }
      const words = ['title', 'heading', 'label', 'description'].map((key) => attribute(element, key, scope)).filter(Boolean);
      return `\n\n${words.join('\n\n')}\n\n${inner(element, scope, file, depth + 1)}`;
    }

    if (name === 'br') return '  \n';
    if (name === 'hr') return '\n\n---\n\n';
    if (name === 'img' || name === 'Image') {
      const source = attribute(element, 'src', scope);
      return source ? ` ![${attribute(element, 'alt', scope) ?? ''}](${source.replaceAll(' ', '%20')}) ` : show(UNKNOWN, file, depth, element.attributes.src?.code ?? '');
    }
    if (isPicture(element)) {
      missing.add(`<${name}> ${attribute(element, 'src', scope) ?? ''}`.trim());
      return '';
    }

    const text = inner(element, scope, file, depth);
    const line = text.replace(/\s+/g, ' ').trim();
    if (HEADING.test(name)) return line && `\n\n${'#'.repeat(Number(name[1]))} ${line}\n\n`;
    if (name === 'li') return line && `\n- ${line}`;
    if (name === 'strong' || name === 'b') return line && `**${line}**`;
    if (name === 'em' || name === 'i') return line && `*${line}*`;
    if (name === 'code') return line && `\`${line}\``;
    if (name === 'a' || name === 'Link') {
      const href = attribute(element, 'href', scope);
      if (!href) show(UNKNOWN, file, depth, element.attributes.href?.code ?? '');
      return line && (href ? ` [${line}](${href.replaceAll(' ', '%20')}) ` : line);
    }
    if (name === 'blockquote') return line && `\n\n> ${line}\n\n`;
    return INLINE.test(name) ? `${text} ` : `\n\n${text}\n\n`;
  };

  const start = component('default', path, {}) ?? (() => {
    const [element] = elementsOf(files[path]).sort((a, b) => b.end - b.start - (a.end - a.start));
    return element && { view: new View(element, scopeOf(path)), file: path };
  })();
  const markdown = start ? render(start.view.element, start.view.scope, start.file, 0) : '';

  return {
    markdown: markdown.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/ ([.,;:!?)。，；：！？）])/g, '$1').replace(/\n{3,}/g, '\n\n').trim(),
    missing: [...missing],
  };
}
