// Writes words that have marks as Markdown, for what is pasted.
import type { PhrasingContent } from 'mdast';
import { readLine } from '../../site/lib/markdownReader.ts';
import { around, inBrackets } from './writing.ts';

/** The names of the marks in HTML, in the order in which they go around each other */
export const MARKS = ['sup', 'sub', 'mark', 'del', 'b', 'i'] as const;
export type Mark = (typeof MARKS)[number];

/** Words of one line that have the same marks */
export interface Run {
  words: string;
  marks: Mark[];
  /** Where a link leads to */
  address?: string;
  /** What the words are, if they are no text */
  kind?: 'code' | 'formula' | 'markdown';
}

/** A formula in LaTeX, as abstracts have it, and not two prices */
const FORMULA = /(\$\$?(?=\S)(?:[^$\n]*[\\^_{}=][^$\n]*|[a-z]\w?)(?<=\S)\$\$?(?!\d))/i;
/** Letters that would mean something in Markdown */
const SPECIAL = /[\\`*$]|(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])|<(?=[a-z/!])|&(?=#?\w+;)|~(?=~)|\[(?=[^[\]]*\][(:])|(?<=\[[^[\]]*)\](?=[(:])/giu;
/** An address, in which a backslash would be a part of it */
const ADDRESS = /(https?:\/\/(?:[^\s<>\p{Script=Han}\u3000-\u303f\uff00-\uffef]*[\p{L}\p{N}/])?)/iu;
const inPlain = (text: string, pattern: RegExp, change: (part: string) => string) => text.split(pattern).map((part, index) => (index % 2 ? part : change(part))).join('');
const escape = (text: string) => inPlain(text, ADDRESS, (words) => inPlain(words, FORMULA, (part) => part.replace(SPECIAL, String.raw`\$&`)));

function toMarkdown({ words, kind }: Run): string {
  if (kind === 'markdown') return words;
  if (kind === 'formula') return `$${words}$`;
  if (kind !== 'code') return escape(words);
  const ticks = '`'.repeat(1 + Math.max(0, ...[...words.matchAll(/`+/g)].map(([found]) => found.length)));
  return ticks.length > 1 ? `${ticks} ${words} ${ticks}` : ticks + words + ticks;
}

export const without = (runs: Run[], marks: Mark[]) => runs.map((run) => ({ ...run, marks: run.marks.filter((mark) => !marks.includes(mark)) }));

/** The first runs from a place on that all fit */
function following(runs: Run[], at: number, fits: (run: Run) => boolean): Run[] {
  const end = runs.findIndex((run, index) => index >= at && !fits(run));
  return runs.slice(at, end < 0 ? undefined : end);
}

/** Word and Google Docs start anew with every change of the script or the colour. */
function join(runs: Run[]): Run[] {
  const joined: Run[] = [];
  for (const run of runs.filter(({ words }) => words)) {
    const last = joined.at(-1);
    const isSame = last && last.kind === run.kind && last.address === run.address && last.marks.join() === run.marks.join();
    if (isSame) last.words += (run.kind === 'formula' ? ' ' : '') + run.words;
    else joined.push({ ...run });
  }
  return joined;
}

/** An address that visitors can read. The letters next to it must not become a part of it. */
function writeAddress(address: string, before: string, after: string): string {
  const isApart = /^$|\s$/.test(before) && /^(?:[.,;:!?)]?(?:\s|$)|[，。、；：！？）])/.test(after) && /[\p{L}\p{N}/]$/u.test(address);
  return isApart ? address : `<${address}>`;
}

/** Each link becomes one run, with the marks that all of its words have. */
function writeLinks(runs: Run[]): Run[] {
  const written: Run[] = [];
  for (let at = 0; at < runs.length;) {
    const { address, marks } = runs[at];
    const parts = following(runs, at, (run) => run.address === address);
    at += parts.length;
    if (address === undefined) {
      written.push(...parts);
      continue;
    }
    const all = parts.map(({ words }) => words).join('');
    const isShown = all === address && !/\s/.test(address);
    const common = marks.filter((mark) => parts.every((run) => run.marks.includes(mark)));
    const inner = without(parts, common).map((run) => ({ ...run, address: undefined }));
    written.push({ words: isShown ? writeAddress(address, written.at(-1)?.words ?? '', runs[at]?.words ?? '') : around(writeRuns(inner), '[', `](${inBrackets(address)})`), marks: common, kind: 'markdown' });
  }
  return written;
}

type Signs = (mark: Mark) => [start: string, end: string];
const inHtml: Signs = (mark) => [`<${mark}>`, `</${mark}>`];
const inMarkdown: Signs = (mark) => {
  const sign = { del: '~~', b: '**', i: '*' }[mark as string];
  return sign ? [sign, sign] : inHtml(mark);
};

/** The mark that goes on for longest is around the others. */
function nest(runs: Run[], signs: Signs): string {
  let text = '';
  for (let at = 0; at < runs.length;) {
    let [longest, outer]: [Run[], Mark?] = [[runs[at]]];
    for (const mark of runs[at].marks) {
      const parts = following(runs, at, ({ marks }) => marks.includes(mark));
      if (!outer || parts.length > longest.length) [longest, outer] = [parts, mark];
    }
    text += outer ? around(nest(without(longest, [outer]), signs), ...signs(outer)) : toMarkdown(runs[at]);
    at += longest.length;
  }
  return text;
}

/** What visitors see of Markdown, with the names that marks have in HTML */
const shown = (nodes: PhrasingContent[]): string => nodes.map((node) => {
  if (!('children' in node)) return 'value' in node ? node.value : node.type;
  const name = node.type === 'tagged' ? node.data?.hName : { emphasis: 'em', delete: 'del' }[node.type as string] ?? node.type;
  return `<${name}>${shown(node.children)}</${name}>`;
}).join('');

/** Whether signs work depends on the letters next to them. Any sign of ASCII can stand for the others. */
const near = (text: string, side: 0 | -1) => ([...text].at(side) ?? '').replace(/[!-/:-@[-`{-}]/, '.');

/** Marks are written in Markdown, or in HTML where visitors would see the signs. */
export function writeRuns(runs: Run[]): string {
  const all = writeLinks(join(runs));
  let text = '';
  for (let at = 0; at < all.length;) {
    const parts = following(all, at, ({ marks }) => marks.length > 0);
    if (parts.length === 0) {
      text += toMarkdown(all[at++]);
      continue;
    }
    at += parts.length;
    const [before, after] = [near(text, -1), all[at] ? near(toMarkdown(all[at]), 0) : ''];
    const [signs, tags] = [nest(parts, inMarkdown), nest(parts, inHtml)];
    const [drawn, right] = [signs, tags].map((words) => shown(readLine(before + words + after)));
    text += drawn === right ? signs : tags;
  }
  return text;
}
