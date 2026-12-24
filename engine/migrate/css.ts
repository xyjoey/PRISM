// Reads a stylesheet as far as the migration needs it.

export interface CssBlock {
  /** Selector or at-rule before the bracket */
  head: string;
  body: string;
  /** Position of the body in the stylesheet */
  bodyStart: number;
  /** Line of the head, counted from 1 */
  line: number;
  /** Line after the block */
  end: number;
}

export interface Declaration {
  name: string;
  value: string;
  line: number;
}

/** Comments become spaces, so that positions stay. */
export const withoutComments = (css: string) => css.replace(/\/\*[^]*?(\*\/|$)/g, (comment) => comment.replace(/[^\n]/g, ' '));

const lineAt = (text: string, at: number) => text.slice(0, at).split('\n').length;

export function blocksOf(source: string): CssBlock[] {
  const css = withoutComments(source);
  const blocks: CssBlock[] = [];
  let start = 0;
  for (let at = 0; at < css.length; at++) {
    if (css[at] === ';') start = at + 1;
    if (css[at] !== '{') continue;
    let end = at + 1;
    for (let depth = 1; end < css.length && depth > 0; end++) depth += css[end] === '{' ? 1 : css[end] === '}' ? -1 : 0;
    const head = css.slice(start, at);
    const headStart = start + head.length - head.trimStart().length;
    blocks.push({ head: head.trim().replace(/\s+/g, ' '), body: css.slice(at + 1, end - 1), bodyStart: at + 1, line: lineAt(css, headStart), end: lineAt(css, end) + 1 });
    at = end - 1;
    start = end;
  }
  return blocks;
}

/** The declarations of a block without other blocks in it. */
export function declarationsOf({ body, bodyStart, head }: CssBlock, source: string): Declaration[] {
  if (head.startsWith('@media')) return [];
  return [...body.matchAll(/([\w-]+)\s*:\s*((?:"[^"]*"|'[^']*'|\((?:[^()]|\([^)]*\))*\)|[^;"'()])+)(;|$)/g)].map(({ 0: whole, 1: name, index }) => ({
    name,
    value: whole.slice(whole.indexOf(':') + 1).replace(/;$/, '').trim().replace(/\s+/g, ' '),
    line: lineAt(source, bodyStart + index),
  }));
}
