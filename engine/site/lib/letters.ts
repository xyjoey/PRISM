/**
 * macOS stores "é" in the names of files as two characters, an e and an accent, and keyboards type it as one.
 * With one form for all, a link and its file match. Signs without an accent are left alone, because some change their look.
 */
export const composeLetters = (text: string) => text.replace(/[\u1100-\u11FF]+|\P{M}\p{M}+/gu, (letters) => letters.normalize());

/** The content files as the pages read them, also without the invisible mark that some editors put at the start. */
export const composeFiles = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => [composeLetters(name), composeLetters(text.replace(/^\uFEFF/, ''))]));
