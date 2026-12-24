// Knows which line of a file each paragraph on the page comes from, for clicks and for following the cursor.
import type { Block, ShownText } from '../model/blocks.ts';
import { compact, type Place } from '../model/targets.ts';

const BLOCK = '[data-line]';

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

const childrenOf = (container: Element) => [...container.children].filter((element) => !element.matches('.footnotes, [data-footnotes]'));

function markLines(container: Element, { file, blocks }: ShownText) {
  container.setAttribute('data-file', file);
  const elements = childrenOf(container);
  align(elements, blocks).forEach((block, index) => {
    const element = elements[index];
    element.querySelectorAll(BLOCK).forEach((inner) => inner.removeAttribute('data-line'));
    if (!block) return element.removeAttribute('data-line');
    element.setAttribute('data-line', String(block.line));
    const parts = [...element.querySelectorAll('li, tr')];
    if (parts.length === block.parts?.length) parts.forEach((part, at) => part.setAttribute('data-line', String(block.parts![at])));
  });
}

/** Looks for the element that shows each text. */
export function markTexts(texts: ShownText[]) {
  const containers = [...document.querySelectorAll('main .markdown, footer .markdown')].filter((element) => !element.parentElement!.closest('.markdown'));
  for (const text of texts) {
    if (text.blocks.length === 0) continue;
    const words = new Set(text.blocks.map((block) => block.text));
    const scores = containers.map((container) => {
      const elements = childrenOf(container);
      const same = elements.filter((element) => words.has(compact(element.textContent ?? ''))).length;
      return same / Math.max(elements.length, text.blocks.length, 1) + (elements.length === text.blocks.length ? 0.1 : 0);
    });
    const best = Math.max(...scores);
    if (best > 0.1 || (best > 0 && containers.length === 1)) markLines(containers[scores.indexOf(best)], text);
  }
}

export const blockAt = (element: Element) => element.closest(BLOCK);

/** The place in the file that somebody points at, down to the word. */
export function placeAt(element: Element, x: number, y: number): Place | undefined {
  const block = blockAt(element);
  const file = block?.closest('[data-file]')?.getAttribute('data-file');
  if (!block || !file) return undefined;
  const place = { file, line: Number(block.getAttribute('data-line')) };

  const caret = document.caretPositionFromPoint?.(x, y);
  const range = caret ? undefined : document.caretRangeFromPoint?.(x, y);
  const [node, offset] = [caret?.offsetNode ?? range?.startContainer, caret?.offset ?? range?.startOffset ?? 0];
  // A drawn formula has other letters than its source
  if (node?.nodeType !== Node.TEXT_NODE || !block.contains(node) || node.parentElement!.closest('.katex')) return place;
  const text = node.nodeValue!;
  const [inFront] = /[\p{L}\p{N}]*$/u.exec(text.slice(0, offset))!;
  const [behind] = /^[\p{L}\p{N}]*/u.exec(text.slice(offset))!;
  // Chinese has no spaces, so the last letters before the cursor have to do
  const word = /\p{Script=Han}/u.test(inFront) ? inFront.slice(-4) : inFront + behind;
  if (!word) return place;
  const above = document.createRange();
  above.setStart(block, 0);
  above.setEnd(node, offset - (word === inFront.slice(-4) ? word.length : inFront.length));
  return { ...place, word, before: above.toString().split(word).length - 1 };
}

/** Scrolls to the block with a line if it is out of sight. */
export function follow(file: string, line: number, isTyping: boolean) {
  const container = [...document.querySelectorAll('[data-file]')].find((element) => element.getAttribute('data-file') === file);
  const block = container && [...container.querySelectorAll(BLOCK)].findLast((element) => Number(element.getAttribute('data-line')) <= line);
  if (!block) return;
  const { top, bottom, height } = block.getBoundingClientRect();
  const [first, last] = [90, window.innerHeight - 40];
  const isShort = height < last - first;
  if (isShort ? top >= first && bottom <= last : top <= first && bottom >= last) return;
  // The end of a long paragraph is where somebody writes
  const by = isShort ? top - Math.min(window.innerHeight * 0.4, last - height) : bottom - last;
  window.scrollBy({ top: by, behavior: isTyping ? 'instant' : 'smooth' });
}
