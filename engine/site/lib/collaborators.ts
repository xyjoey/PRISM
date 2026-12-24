import { toAddress } from './address';
import { parseBibTeXInline } from './bibtexInline';
import { getTomlContent } from './content';
import { buildNameVariants, firstNameFirst } from './names';
import { warnOnce } from './warnOnce';

interface Collaborator {
  name?: string;
  aliases?: string[];
  homepage?: string;
}

interface CollaboratorsFile {
  people?: Collaborator[];
}

// Letters that are no combination of a plain letter and an accent
const PLAIN_LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ı: 'i', ß: 'ss', æ: 'ae', œ: 'oe' };

// Chinese, Japanese and Korean names are written with or without a space
const WITHOUT_SPACES = /^[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Hangul}]+$/u;

/** Leaves the plain letter of a LaTeX accent, such as the r of "{\v r}" or "\v{r}". */
const withoutAccents = (name: string) =>
  name.replace(/\\([`'^"~=.]|[Hcvurbdtk](?![a-z]))\s*/gi, '').replace(/\\aa(?![a-z])/gi, 'a');

/**
 * What stays the same when a name is written with or without accents, punctuation and capital letters.
 * Keeps the last name apart from the others, because "Minghan Li" and "Liming Han" are two people.
 */
function nameKey(name: string): string {
  const words = parseBibTeXInline(withoutAccents(name))
    .plainText.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øłđıßæœ]/g, (letter) => PLAIN_LETTERS[letter])
    .split(/[\s.]+/)
    .map((word) => word.replace(/[^\p{L}\p{M}\p{N}]/gu, ''))
    .filter(Boolean);

  if (words.every((word) => WITHOUT_SPACES.test(word))) return words.join('');
  return `${words.slice(0, -1).join('')} ${words.at(-1)}`;
}

const nameKeys = (name: string) => [...buildNameVariants(withoutAccents(firstNameFirst(name)))].map(nameKey).filter(Boolean);

/**
 * Reads collaborators.toml. The result finds the homepage of a co-author by the name in BibTeX, first name first.
 * It never finds one for the site's owner.
 */
export function loadHomepages(ownerNames: string[], locale?: string): (name: string) => string | undefined {
  const file = getTomlContent<CollaboratorsFile>('collaborators.toml', locale, { optional: true });
  const owner = new Set(ownerNames.flatMap(nameKeys));
  const homepages = new Map<string, string | undefined>();

  const people = [file?.people ?? []].flat().map(({ name = '', aliases = [], homepage = '' }) => {
    const keys = [name, ...[aliases].flat()].map(String).flatMap(nameKeys);
    return { name, keys, homepage: String(homepage).trim(), isOwner: keys.some((key) => owner.has(key)) };
  });

  // The owner comes first, so that nobody else's homepage gets a name that the owner uses too
  for (const { name, keys, homepage, isOwner } of people.sort((a, b) => Number(b.isOwner) - Number(a.isOwner))) {
    const url = isOwner ? undefined : toAddress(homepage);
    if (!isOwner && !url) {
      if (homepage) warnOnce(`collaborators.toml: the homepage of ${name} has to be a web address such as https://example.com. It says "${homepage}".`);
      continue;
    }
    // If two people share a name, the first one in the file wins
    keys.filter((key) => !homepages.has(key)).forEach((key) => homepages.set(key, url));
  }

  return (name) => homepages.get(nameKey(name));
}
