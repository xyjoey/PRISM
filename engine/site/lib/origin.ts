// Says where everything on a page comes from, so that a click in the preview of PRISM Builder opens the right field.
// Finished websites carry none of it.

/**
 * A file, named without the folder of its language, and the way to a part of it: ["news.toml", "news", 0, "date"].
 * In a .bib file, the way starts with the key of the paper and how many papers above it have the same one.
 */
export type Origin = [file: string, ...path: Array<string | number>];

export interface HasOrigin {
  from?: Origin;
}

let isMarked = false;

/** Only a preview that can be clicked needs to know it. */
export function setMarked(on: boolean) {
  isMarked = on;
}

/** For the data of a page. */
export const comesFrom = (...origin: Origin): HasOrigin => (isMarked ? { from: origin } : {});

/** The same under a name, for something that is only a text. */
export const originAs = <Name extends string>(name: Name, origin: HasOrigin) => (origin.from ? { [name]: origin } : {}) as Partial<Record<Name, HasOrigin>>;

/** For a part of something that says where it comes from. */
export const partOf = ({ from }: HasOrigin, ...path: Array<string | number>): HasOrigin => (from ? { from: [...from, ...path] } : {});

/** Marks an element that shows one field, such as a title. */
export const shows = ({ from }: HasOrigin = {}, ...path: Array<string | number>) => (from ? { 'data-from': JSON.stringify([...from, ...path]) } : undefined);

/** Marks an element with several fields, such as a card. */
export const holds = ({ from }: HasOrigin = {}) => (from ? { 'data-part': JSON.stringify(from) } : undefined);
