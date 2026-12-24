/** Splits a text at a separator, but not inside of braces. */
export function splitOutsideBraces(text: string, separator: RegExp): string[] {
  const parts: string[] = [];
  const pattern = new RegExp(separator.source, 'iy');
  let depth = 0;
  let start = 0;

  for (let at = 0; at < text.length; at++) {
    if (text[at] === '\\') at++;
    else if (text[at] === '{') depth++;
    else if (text[at] === '}') depth--;
    else if (depth === 0) {
      pattern.lastIndex = at;
      const match = pattern.exec(text);
      if (!match) continue;
      parts.push(text.slice(start, at));
      start = pattern.lastIndex;
      at = start - 1;
    }
  }
  return [...parts, text.slice(start)].map((part) => part.trim()).filter(Boolean);
}

export const splitAtCommas = (name: string) => splitOutsideBraces(name, /[,，、]/);

/** Whether a name is only in Chinese, Japanese or Korean, where the family name comes first and needs no space. */
export const isEastAsian = (name: string) => /^[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\s]+$/u.test(name);

/** What can stand between two commas of one name, as in "King, Jr., Martin Luther". "Xi" and "Md" are first names. */
export const isSuffix = (part = '') => /^\W*(jr|sr|junior|senior|ph\.?\s?d)\b\W*$/i.test(part) || /^([IVX]+|M\.?D)\.?$/.test(part);

const withoutMarks = (part: string) => part.replace(/\\textsuperscript\s*\{[^}]*\}|\$[^$]*\$|[*#†‡\d]/g, '').trim();
const isFullName = (part: string) => (isEastAsian(withoutMarks(part)) ? [...withoutMarks(part)].length > 1 : /\S\s+\S/.test(part));
const isInitials = (part: string) => /^(\p{Lu}\.?[\s-]*){1,4}$/u.test(part);

/** The names that "and" separates, or signs that are never part of a name. */
function splitAtAnd(authors: string): string[] {
  const text = authors.replace(/&amp;/g, '\\&').replace(/[\s,]+et\.?\s+al\b\.?(?=\s*($|and\s))/gi, ' and others');
  return splitOutsideBraces(text, /\s+and(?=\s|$)|[;；]/).flatMap((name) => {
    const sides = splitOutsideBraces(name, /\s\\?&(?=\s)/);
    return sides.length > 1 && sides.every(isFullName) ? sides : [name];
  });
}

/** Some people use commas in place of "and": "Ada Lovelace, Alan Turing, Jane Doe" or "Lovelace, A., Turing, A.". */
function splitAtListCommas(name: string): string[] {
  const parts = splitAtCommas(name);
  if (parts.length < 2 || isSuffix(parts[1])) return [name];

  // Two parts with spaces can also be one name, such as "García Márquez, Gabriel José"
  const isList = parts.length > 2 || /[,，]\s*$/.test(name) || parts.every((part) => isEastAsian(withoutMarks(part)));
  if (isList && parts.every(isFullName)) return parts;

  const inPairs = parts.length > 2 && parts.length % 2 === 0 && parts.every((part, index) => index % 2 === 0 || isInitials(part));
  return inPairs ? parts.flatMap((part, index) => (index % 2 === 0 ? [`${part}, ${parts[index + 1]}`] : [])) : [name];
}

/** The names in an author field. */
export function splitNames(authors: string): string[] {
  const names = splitAtAnd(authors);
  // "山田, 太郎 and 鈴木, 一郎" are two names with the family name first
  const isFamilyFirst = names.filter((name) => splitAtCommas(name).length === 2).length > 1;
  return names.flatMap((name) => (isFamilyFirst && splitAtCommas(name).length === 2 ? [name] : splitAtListCommas(name)));
}

/** A name that may be several, such as "Ada Lovelace, Alan Turing". */
export function unclearName(authors: string): string | undefined {
  const names = splitNames(authors);
  const inBraces = authors.match(/^\s*\{([^]*)\}\s*$/)?.[1];
  if (names.length === 1 && inBraces && splitNames(inBraces).length > 1) return inBraces;

  return names.find((name) => {
    const parts = splitAtCommas(name);
    // Family names such as "van Beethoven" start with a small letter
    if (parts.length < 2 || /^(\w+\s*=|\p{Ll})/u.test(name)) return false;
    if (isSuffix(parts[1])) return parts.length > 3;
    return parts.length > 2 || (parts.every(isFullName) && names.every((other) => other === name || splitAtCommas(other).length === 1));
  });
}
