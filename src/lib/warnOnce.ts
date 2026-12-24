const given = new Set<string>();

/** Files are read again for each page and language, but one warning about a mistake is enough. */
export function warnOnce(message: string) {
  if (given.has(message)) return;

  given.add(message);
  console.warn(message);
}
