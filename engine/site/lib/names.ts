import { isEastAsian, isSuffix, splitAtCommas } from '../../schema/bibtex-names.ts';
import { parseBibTeXInline } from './bibtexInline.ts';

/** "Lovelace, Ada" becomes "Ada Lovelace", "King, Jr., Martin Luther" becomes "Martin Luther King Jr.", and "张, 三" becomes "张三". */
export function firstNameFirst(name: string): string {
  // BibLaTeX can also name the parts: "family=Beethoven, given=Ludwig, prefix=van"
  if (/^\s*(family|given|prefix|suffix)\s*=/.test(name)) {
    const parts = Object.fromEntries(splitAtCommas(name).map((part) => part.split(/\s*=\s*/, 2)));
    return ['given', 'prefix', 'family', 'suffix'].map((part) => parts[part]).filter(Boolean).join(' ');
  }

  const parts = splitAtCommas(name);
  if (parts.length > 1 && parts.every((part) => isEastAsian(part))) return parts.join('');
  if (parts.length > 2 && isSuffix(parts[1])) return `${parts.slice(2).join(' ')} ${parts[0]} ${parts[1]}`;
  // "Ada Lovelace, PhD"
  if (parts.length === 2 && isSuffix(parts[1]) && /\s/.test(parts[0])) return parts.join(' ');
  return [...parts.slice(1), parts[0]].join(' ').trim();
}

// Letters that are no combination of a plain letter and an accent
const PLAIN_LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe' };

/** What stays the same when a name is written with or without accents, punctuation and capital letters. */
const wordsOf = (name: string): string[] =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øłđıßæœ]/g, (letter) => PLAIN_LETTERS[letter])
    .split(/[\s.]+/)
    // Digits are marks for affiliations, or tell apart people with the same name in databases
    .map((word) => word.replace(/[^\p{L}\p{M}]/gu, ''))
    .filter(Boolean);

/** Keeps the last name apart from the others, because "Minghan Li" and "Liming Han" are two people. */
const keyOf = (words: string[]) => (words.every((word) => isEastAsian(word)) ? words.join('') : `${words.slice(0, -1).join('')} ${words.at(-1)}`);

const TITLES = /^\s*((dr|prof|professor)\b[.\s]*)+|[\s,]+ph\.?\s?d\b\.?\s*$/gi;
const EAST_ASIAN = /[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}\s]+/gu;

/** "Jiale (Leo) Liu 刘嘉乐" is a name with and without a nickname, and in two scripts. */
function versionsOf(name: string): string[] {
  const [, before, inside, after] = name.match(/^([^(（]*)[(（]([^)）]*)[)）](.*)$/) ?? [];
  const versions = inside === undefined ? [name] : [name, `${before} ${after}`, after.trim() ? `${inside} ${after}` : inside];

  return versions.flatMap((version) => [version, version.replace(EAST_ASIAN, ' '), version.match(EAST_ASIAN)?.join('') ?? '']);
}

/** Keys of every way to read a name, first name first or last name first. */
export function nameKeys(name: string): string[] {
  const keys = name.split(/[/|／｜]/)
    .map((part) => parseBibTeXInline(firstNameFirst(part.replace(TITLES, ''))).plainText)
    .flatMap(versionsOf).map(wordsOf).filter(({ length }) => length > 0)
    .flatMap((words) => (words.length === 2 ? [words, [words[1], words[0]]] : [words]).map(keyOf));
  return [...new Set(keys)];
}

export interface Person {
  name?: unknown;
  aliases?: unknown;
}

export const allNameKeys = ({ name, aliases }: Person) => [name, aliases].flat().filter((text) => typeof text === 'string').flatMap(nameKeys);

/** Keys of every spelling of the owner's name: from [author] in all languages, and from the owner's entry in collaborators.toml. */
export function ownerKeys(authors: Person[], people: Person[]): Set<string> {
  const names = new Set(authors.flatMap(({ name }) => allNameKeys({ name })));
  const owner = new Set(authors.flatMap(allNameKeys));

  for (const person of people) {
    const keys = allNameKeys(person);
    if (keys.some((key) => names.has(key)) || allNameKeys({ name: person.name }).some((key) => owner.has(key))) keys.forEach((key) => owner.add(key));
  }
  return owner;
}
