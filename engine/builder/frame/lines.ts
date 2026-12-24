// Knows which line of a file each paragraph on the page comes from, for clicks and for following the cursor.
import type { Block, Lines, ShownText, Span } from '../model/blocks.ts';
import type { Origin } from '../../site/lib/origin.ts';
import { compact } from '../model/compact.ts';
import type { Place } from '../model/places.ts';
import { nameIn } from '../model/project.ts';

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

/** The word at a point, and how often it stands before it in the element around it. */
export function wordAt(around: Element, x: number, y: number): Pick<Place, 'word' | 'before' | 'inFront'> {
  const caret = document.caretPositionFromPoint?.(x, y);
  const range = caret ? undefined : document.caretRangeFromPoint?.(x, y);
  const [node, offset] = [caret?.offsetNode ?? range?.startContainer, caret?.offset ?? range?.startOffset ?? 0];
  // A drawn formula has other letters than its source
  if (node?.nodeType !== Node.TEXT_NODE || !around.contains(node) || node.parentElement!.closest('.katex')) return {};
  const text = node.nodeValue!;
  const [inFront] = /[\p{L}\p{N}]*$/u.exec(text.slice(0, offset))!;
  const [behind] = /^[\p{L}\p{N}]*/u.exec(text.slice(offset))!;
  // Chinese has no spaces, so a few letters before the cursor have to do, or those behind it
  const isPhrase = EAST_ASIAN.test(inFront + behind);
  const word = !isPhrase ? inFront + behind : inFront ? inFront.slice(-4) : behind.slice(0, 4);
  if (!word) return {};
  const above = document.createRange();
  above.setStart(around, 0);
  above.setEnd(node, offset - (isPhrase && inFront ? word : inFront).length);
  return { word, before: above.toString().split(word).length - 1, ...(isPhrase && !inFront && { inFront: true }) };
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
