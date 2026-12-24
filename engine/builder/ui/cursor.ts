// Puts the cursor where somebody has clicked in the preview.
import { useEffect } from 'react';
import type { Place } from '../model/places.ts';
import { placeId } from './studio.ts';

const INPUTS = 'input:not([type="file"], [type="color"]), textarea, select, button';
const TEXTS = '.item-body input[type="text"], .item-body textarea';

/** Where the cursor belongs at a word of a text, counted from the start. The website shows the text without its marks, so the number can be too high. */
export function findWord(text: string, { word, before = 0, signs, inFront }: Pick<Place, 'word' | 'before' | 'signs' | 'inFront'>): number | undefined {
  if (!word) return undefined;
  const all: number[] = [];
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + word.length)) all.push(at);
  const start = all[before] ?? all.at(-1);
  if (start === undefined || inFront) return start;
  const [marks] = /^[*_~`]*/.exec(text.slice(start + word.length))!;
  const behind = start + word.length + marks.length;
  return signs && text.startsWith(signs, behind) ? behind + signs.length : start + word.length;
}

/** The input of a field. Without one, the first input of what is around it, such as a card. */
function inputOf({ file, path = [], paper, field: name }: Place): HTMLElement | null {
  const place: Place = { file, path, paper, field: name };
  const places: Place[] = paper === undefined
    ? path.map((_, index) => ({ ...place, path: path.slice(0, path.length - index) }))
    : [place, { ...place, field: name?.split('/')[0] }, { ...place, field: 'title' }];

  for (const id of places.map(placeId)) {
    const element = document.getElementById(id);
    if (element) return element;
    const field = document.querySelector<HTMLElement>(`[data-place="${CSS.escape(id)}"]`);
    if (field) return field.querySelector<HTMLElement>(TEXTS) ?? field.querySelector<HTMLElement>('.item-title') ?? field.querySelector<HTMLElement>(INPUTS);
  }
  return null;
}

/** Puts the cursor into an element, and opens what is folded around it. */
export function focusOn(element: HTMLElement) {
  for (let part = element.closest('details'); part; part = part.parentElement!.closest('details')) part.open = true;
  element.scrollIntoView({ block: 'center' });
  element.focus({ preventScroll: true });
}

/** Puts the cursor into the field that was asked for, behind the word that was clicked. A text with lines does this by itself. */
export function useCursor(wanted: Place | undefined) {
  useEffect(() => {
    if (!wanted || wanted.line !== undefined) return;
    const element = inputOf(wanted);
    if (!element) return;
    focusOn(element);
    if (!(element instanceof HTMLTextAreaElement) && !(element instanceof HTMLInputElement && ['text', 'url'].includes(element.type))) return;
    const at = findWord(element.value, wanted) ?? element.value.length;
    element.setSelectionRange(at, at);
  }, [wanted]);
}
