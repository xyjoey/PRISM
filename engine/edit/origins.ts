import { matchItems } from './data.ts';
import { Refusal } from './result.ts';

/**
 * Where list entries come from, by the path of the list in the wanted data, such as `news` or `items.2.links`. Each
 * wanted entry gets the index of the old entry, or -1 if it is new. Without it, entries are matched by likeness.
 */
export type Origins = Record<string, number[]>;

export function originsOf(path: string, old: unknown[], next: unknown[], origins: Origins): number[] {
  // A list can be called `constructor`, which every object has
  if (!Object.hasOwn(origins, path)) return matchItems(old, next);

  const given = origins[path];

  const known = given.filter((from) => from >= 0);
  if (given.length !== next.length || new Set(known).size !== known.length || known.some((from) => from >= old.length)) {
    throw new Refusal('not-found', `origins of ${path}`);
  }
  return given;
}
