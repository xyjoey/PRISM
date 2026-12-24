/** One piece of a text that has become another one */
export interface TextChange {
  start: number;
  removed: number;
  added: string;
}

/** What is different between two texts, between their common start and their common end. */
export function changeBetween(before: string, after: string): TextChange {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  let rest = 0;
  while (rest < shorter - start && before[before.length - 1 - rest] === after[after.length - 1 - rest]) rest++;
  return { start, removed: before.length - rest - start, added: after.slice(start, after.length - rest) };
}

/** Where a place in the old text is in the new one. What was written right at the place stands behind it. */
export function placeAfter({ start, removed, added }: TextChange, at: number): number {
  if (at <= start) return at;
  return at >= start + removed ? at - removed + added.length : start + added.length;
}

/** The text with the line ends of the old one, because an input has only one kind of them. */
export const withLineEnds = (text: string, old: string) => (old.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text);
