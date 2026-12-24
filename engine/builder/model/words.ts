import { fold } from '../../site/lib/letters.ts';

export { fold };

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
