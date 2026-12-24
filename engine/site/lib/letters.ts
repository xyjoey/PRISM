/**
 * macOS stores "é" in the names of files as two characters, an e and an accent, and keyboards type it as one.
 * With one form for all, a link and its file match. Signs without an accent are left alone, because some change their look.
 */
export const composeLetters = (text: string) => text.replace(/[\u1100-\u11FF]+|\P{M}\p{M}+/gu, (letters) => letters.normalize());

/** The content files as the pages read them, also without the invisible mark that some editors put at the start. */
export const composeFiles = (files: Record<string, string>) =>
  Object.fromEntries(Object.entries(files).map(([name, text]) => [composeLetters(name), composeLetters(text.replace(/^\uFEFF/, ''))]));

/** Letters that Unicode does not take apart into a plain letter and its accent */
const PLAIN: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ł: 'l', ħ: 'h', ı: 'i' };

/** Takes lower-case letters. */
export const plainLetters = (text: string) => text.replace(/[ßæœøđðþłħı]/g, (letter) => PLAIN[letter]);

/** Text the way a search compares it: without accents, capital letters and wide forms, and with the dashes and quotes of a keyboard. */
export const fold = (text: string) =>
  plainLetters(text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase()).replace(/[\p{Pd}−]/gu, '-').replace(/[‘’‚‛ʼ]/g, "'").replace(/[“”„‟]/g, '"');
