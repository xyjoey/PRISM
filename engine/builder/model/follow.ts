// What is open is known by what it is, because its place in a list changes when others come, go or move.
import type { Data } from './toml.ts';

const isAlike = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isSame = (a: Data, b: Data) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((field) => isAlike(a[field], b[field]));
/** Everything but the kind, which many entries have in common */
const fieldsOf = (entry: Data) => Object.keys(entry).filter((field) => field !== 'type');
const inCommon = (a: Data, b: Data) => fieldsOf(a).filter((field) => isAlike(a[field], b[field])).length;

/** What tells one entry of a page from another, such as a card or a section. One of these is enough. */
const NAMES = ['id', 'title', 'name', 'label', 'content', 'source', 'link', 'url', 'image'];
const hasSameName = (a: Data, b: Data) => NAMES.some((field) => a[field] !== '' && a[field] !== undefined && a[field] === b[field]);

/**
 * Where each entry of a list was before the list has changed, here or in another program, or -1 if it is new.
 * `isIt` says whether two entries that differ can be the same one, before and after somebody has worked on it.
 */
export function placesBefore(old: Data[], now: Data[], isIt = hasSameName): number[] {
  const places = now.map(() => -1);
  // What is the same above and below stays as it is, so that a copy next to it is no question
  const shorter = Math.min(old.length, now.length);
  let above = 0;
  for (; above < shorter && isSame(old[above], now[above]); above++) places[above] = above;
  let below = 0;
  for (; below < shorter - above && isSame(old[old.length - 1 - below], now[now.length - 1 - below]); below++) places[now.length - 1 - below] = old.length - 1 - below;

  const pairs = old.slice(above, old.length - below).flatMap((a, i) => now.slice(above, now.length - below).flatMap((b, j) => {
    const isEqual = isSame(a, b);
    return isEqual || isIt(a, b) ? [{ was: above + i, is: above + j, score: isEqual ? Infinity : inCommon(a, b) }] : [];
  }));
  const found = new Set<number>();
  const take = (was: number, is: number) => {
    if (found.has(was) || places[is] >= 0) return;
    places[is] = was;
    found.add(was);
  };
  for (const { was, is } of pairs.sort((a, b) => (a.score === b.score ? 0 : b.score - a.score))) take(was, is);
  // Without any of its names, an entry is known by its place and the rest of it, unless others came or went
  const isInPlace = (place: number) => fieldsOf(old[place]).length < 2 || inCommon(old[place], now[place]) > 0;
  if (old.length === now.length) for (let place = above; place < old.length - below; place++) if (isInPlace(place)) take(place, place);
  return places;
}

/** Where the entry with this place is now, or nothing if it is gone */
export function follow(old: Data[], now: Data[], place: number, isIt?: typeof hasSameName): number | undefined {
  const next = placesBefore(old, now, isIt).indexOf(place);
  return next < 0 ? undefined : next;
}
