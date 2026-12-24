// What the browser of a visitor remembers. It may refuse, for example where site data is blocked. Then nothing is remembered, and everything else works.
export function recall(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Without a value, the browser forgets it. */
export function remember(key: string, value?: string) {
  try {
    if (value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // The next visit starts as if it were the first
  }
}
