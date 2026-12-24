/** Letters that Unicode does not take apart into a plain letter and its accent */
const PLAIN: Record<string, string> = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', þ: 'th', ł: 'l', ħ: 'h', ı: 'i' };

/** Text the way a search compares it: without accents, capital letters and wide forms. */
export const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[ßæœøđðþłħı]/g, (letter) => PLAIN[letter]);

export const wordsOf = (query: string) => fold(query).split(/[\s,，、]+/).filter(Boolean);

/** Remembers the answers for texts, because everything is read again after each letter that somebody types. */
export function remembered<Answer>(read: (text: string) => Answer, limit: number): (text: string) => Answer {
  const known = new Map<string, Answer>();
  return (text) => {
    if (!known.has(text)) {
      if (known.size >= limit) known.clear();
      known.set(text, read(text));
    }
    return known.get(text)!;
  };
}
