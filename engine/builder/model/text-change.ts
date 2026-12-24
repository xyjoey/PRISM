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

/** The lines that have changed between two texts, and how many are the same above and below them */
export function changedLines(before: string, after: string): { old: string[]; now: string[]; above: number; below: number } {
  const [old, now] = [before, after].map((text) => text.split('\n'));
  const shorter = Math.min(old.length, now.length);
  let above = 0;
  while (above < shorter && old[above] === now[above]) above++;
  let below = 0;
  while (below < shorter - above && old[old.length - 1 - below] === now[now.length - 1 - below]) below++;
  return { old, now, above, below };
}

/** A text with the changes of two people, if they are in different places. At least one line between them has to be the same. */
export function withBoth(before: string, mine: string, theirs: string): string | undefined {
  const [first, second] = [changedLines(before, mine), changedLines(before, theirs)].sort((a, b) => a.above - b.above);
  const end = first.old.length - first.below;
  if (end >= second.above) return undefined;
  return [...first.now.slice(0, first.now.length - first.below), ...first.old.slice(end, second.above), ...second.now.slice(second.above)].join('\n');
}
