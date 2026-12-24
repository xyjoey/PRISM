// Knows which line of a file each paragraph on the page comes from, for clicks and for following the cursor.
import type { Block, Lines, ShownText, Span } from '../model/blocks.ts';
import type { Origin } from '../../site/lib/origin.ts';
import { compact } from '../model/compact.ts';
import type { Place } from '../model/places.ts';
import { nameIn } from '../model/project.ts';
import { SITE } from './files';

const BLOCK = '[data-line]';

export const originIn = (element: Element, name = 'data-from') => JSON.parse(element.getAttribute(name)!) as Origin;

/** The places on the page that show the text of a file. */
const textsFrom = (name: string) => [...document.querySelectorAll('[data-from]')].filter((element) => element.getAttribute('data-from') === JSON.stringify([name]));

/** The blocks belong to the elements in their order. If a few are drawn in another way, those with the same words show how the rest goes. */
function align(elements: Element[], blocks: Block[]): Array<Block | undefined> {
  if (elements.length === blocks.length) return blocks;
  const texts = elements.map((element) => compact(element.textContent ?? ''));
  let next = 0;
  const known = texts.map((text) => {
    const found = text.length < 4 ? -1 : blocks.findIndex((block, index) => index >= next && block.text === text);
    if (found >= 0) next = found + 1;
    return found;
  });
  return known.map((found, index) => {
    if (found >= 0) return blocks[found];
    const last = known.slice(0, index).findLastIndex((other) => other >= 0);
    const guess = (last < 0 ? -1 : known[last]) + index - last;
    const following = known.find((other, at) => at > index && other >= 0) ?? blocks.length;
    return blocks[Math.min(guess, following - 1)];
  });
}

/** The title of a table is a paragraph of its own in the text. */
const childrenOf = (container: Element) => [...container.children]
  .filter((element) => !element.matches('.footnotes, [data-footnotes]'))
  .flatMap((element) => (element.matches('figure') && element.querySelector('table') ? [...element.children] : [element]));

const mark = (element: Element | undefined, { line, end }: Span) => element?.setAttribute('data-line', `${line} ${end}`);

function markLines(container: Element, { blocks, notes }: Lines) {
  const elements = childrenOf(container);
  align(elements, blocks).forEach((block, index) => {
    const element = elements[index];
    element.querySelectorAll(BLOCK).forEach((inner) => inner.removeAttribute('data-line'));
    if (!block) return element.removeAttribute('data-line');
    mark(element, block);
    const parts = [...element.querySelectorAll('li, tr')];
    if (parts.length === block.parts?.length) parts.forEach((part, at) => mark(part, block.parts![at]));
  });
  for (const [name, span] of Object.entries(notes)) {
    mark([...container.querySelectorAll('[data-footnotes] li')].find(({ id }) => id.endsWith(`-fn-${name}`) || id.endsWith(`-fn-${encodeURI(name)}`)), span);
  }
}

/** Notes the lines of all texts on the page. */
export function markTexts(texts: ShownText[]) {
  for (const text of texts) {
    if (text.blocks.length > 0) textsFrom(nameIn(text.file)).forEach((container) => markLines(container, text));
  }
}

export const blockAt = (element: Element) => element.closest(BLOCK);
export function spanOf(block: Element): Span {
  const [line, end] = block.getAttribute('data-line')!.split(' ').map(Number);
  return { line, end };
}
const lineOf = (block: Element) => spanOf(block).line;

const EAST_ASIAN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

type Words = Pick<Place, 'word' | 'before' | 'signs' | 'inFront'>;
/** What to look for in the source, and how many letters of it stand before the place */
type Found = Omit<Words, 'before'> & { done: number };

/** Stands around a formula, whose letters are no words */
const FORMULA = '\ufffc';

/** What stands before a place in an element, or behind it, with formulas as in the source */
function textIn(element: Element, node: Node, offset: number, isBehind = false): string {
  const range = document.createRange();
  range.selectNodeContents(element);
  if (isBehind) range.setStart(node, offset);
  else range.setEnd(node, offset);
  const text = range.cloneContents();
  for (const formula of text.querySelectorAll('.katex')) formula.replaceWith(FORMULA, formula.querySelector('annotation')?.textContent ?? '', FORMULA);
  return text.textContent!;
}

/** Code stands in the source as it is, so this is its line up to the end of the word, or the rest of the line. In an empty line, it is the one above. */
function lineAt(before: string, after: string): Found {
  const [line] = /[^\n]*$/.exec(before)!;
  const [rest] = /^[^\n]*/.exec(after)!;
  if (!line.trim() && rest.trim()) return { word: rest, inFront: true, done: 0 };
  const own = line.trim() ? line : /[^\n]+\n\s*$/.exec(before)?.[0] ?? '';
  return { word: own + /^[\p{L}\p{N}]*/u.exec(rest)![0], done: own.length };
}

/** The word at a place, or the one before it with the signs in between. Chinese has no spaces, so a few letters before the place have to do, or those behind it. */
function wordIn(before: string, after: string): Found {
  const [, last, signs] = /([\p{L}\p{N}]*)([^\p{L}\p{N}\ufffc]*)$/u.exec(before)!;
  const [, gap, next] = /^([^\p{L}\p{N}]*)([\p{L}\p{N}]*)/u.exec(after)!;
  const isPhrase = EAST_ASIAN.test(gap ? last : last + next);
  if (last && (!signs || gap || !next)) {
    const word = isPhrase ? last.slice(-4) : signs || gap ? last : last + next;
    return { word, ...(signs && { signs }), done: (isPhrase ? word : last).length + signs.length };
  }
  return isPhrase || gap ? { word: isPhrase ? next.slice(0, 4) : next, inFront: true, done: 0 } : { word: next, done: 0 };
}

/** The word at a point, and how often it stands before it in the element around it. */
export function wordAt(around: Element, x: number, y: number): Words {
  const caret = document.caretPositionFromPoint?.(x, y);
  const range = caret ? undefined : document.caretRangeFromPoint?.(x, y);
  const [node, offset] = [caret?.offsetNode ?? range?.startContainer, caret?.offset ?? range?.startOffset ?? 0];
  if (node?.nodeType !== Node.TEXT_NODE || !around.contains(node) || node.parentElement!.closest('.katex')) return {};
  const code = node.parentElement!.closest('pre');
  // Only words of the same paragraph or cell belong together
  const box = code ?? node.parentElement!.closest(':not(.with-formula)')!;
  const own = textIn(box, node, offset);
  // The sign behind a formula is in one box with it, and the next words are outside
  const rest = () => (box === node.parentElement ? node.nodeValue!.slice(offset) : textIn(box, node, offset, true));
  const { done, ...words } = code ? lineAt(own, code.textContent!.slice(own.length)) : wordIn(own, rest());
  if (!words.word) return {};
  const before = textIn(around, node, offset);
  return { ...words, before: before.slice(0, before.length - done).split(words.word).length - 1 };
}

/** The address of a picture as the text has it. A paragraph can have several pictures. */
export function addressAt(around: Element, picture: Element): Words {
  const addressOf = (image: Element) => {
    const address = image.getAttribute('data-site-address');
    return address ? decodeURI(address.replace(SITE, '/')) : image.getAttribute('src') ?? '';
  };
  const all = [...around.querySelectorAll('img')];
  const word = addressOf(picture);
  return { word, before: all.slice(0, all.findIndex((image) => image === picture)).filter((image) => addressOf(image) === word).length };
}

/** Scrolls to the block with a line if it is out of sight. */
export function follow(name: string, line: number, isTyping: boolean) {
  const [container] = textsFrom(name);
  // Footnotes come last on the page, wherever they are in the text
  const above = container ? [...container.querySelectorAll(BLOCK)].filter((element) => lineOf(element) <= line) : [];
  const nearest = Math.max(...above.map(lineOf));
  const block = above.findLast((element) => lineOf(element) === nearest);
  if (!block) return;
  const { top, bottom, height } = block.getBoundingClientRect();
  const [first, last] = [90, window.innerHeight - 40];
  const isShort = height < last - first;
  if (isShort ? top >= first && bottom <= last : top <= first && bottom >= last) return;
  // The end of a long paragraph is where somebody writes
  const by = isShort ? top - Math.min(window.innerHeight * 0.4, last - height) : bottom - last;
  window.scrollBy({ top: by, behavior: isTyping ? 'instant' : 'smooth' });
}
