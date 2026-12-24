// People write content by hand, so a field can hold something else than expected. That never stops the site.

/** Text to show, also from a number or a date without quotes. */
export function textOf(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/** The tables of a list such as [[items]]. A single [items] counts as a list of one. */
export function tablesOf<T extends object>(value: unknown): T[] {
  return [value ?? []].flat().filter((item): item is T => typeof item === 'object' && item !== null && !(item instanceof Date));
}

export const textsOf = (value: unknown): string[] => [value ?? []].flat().flatMap((item) => textOf(item) ?? []);

/** Markdown without its signs, on one line. For places that can only show text, such as search results. */
export const plainText = (markdown: unknown, lineBreak = ' ') =>
  textOf(markdown)?.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|__|`)(.+?)\1/g, '$2').trim().replace(/\s*\n\s*/g, lineBreak);
