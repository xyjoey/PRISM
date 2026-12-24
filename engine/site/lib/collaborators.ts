import { toAddress } from './address';
import { getConfig } from './config';
import { getTomlContent } from './content';
import { getRuntimeI18nConfig } from './i18n/config';
import { allNameKeys, nameKeys, ownerKeys } from './names.ts';
import { warnOnce } from './warnOnce';

interface Collaborator {
  name?: string;
  aliases?: string[];
  homepage?: string;
}

interface CollaboratorsFile {
  people?: Collaborator[];
}

export interface People {
  isOwner: (author: string) => boolean;
  /** The homepage of a co-author. The site's owner has none. */
  homepageOf: (author: string) => string | undefined;
}

/** Tells who the authors of papers are, from config.toml and collaborators.toml. */
export function loadPeople(locale?: string): People {
  const file = getTomlContent<CollaboratorsFile>('collaborators.toml', locale, { optional: true });
  const people = [file?.people ?? []].flat();
  const { enabled, locales } = getRuntimeI18nConfig(getConfig().i18n);
  const languages = [undefined, ...(enabled ? locales : []), ...(locale ? [locale] : [])];
  const authors = languages.map((language) => {
    const { name, aliases } = getConfig(language).author;
    return { name, aliases };
  });
  const owner = ownerKeys(authors, people);
  const isOwner = (author: string) => nameKeys(author).some((key) => owner.has(key));

  const homepages = new Map<string, string>();
  for (const person of people) {
    const [name, homepage] = [person.name, person.homepage].map((text) => String(text ?? '').trim());
    if (isOwner(name)) continue;
    const url = toAddress(homepage);
    if (!url) {
      if (homepage) warnOnce(`collaborators.toml: the homepage of ${name} has to be a web address such as https://example.com. It says "${homepage}".`);
      continue;
    }
    // If two people share a name, the first one in the file wins
    allNameKeys(person).filter((key) => !homepages.has(key)).forEach((key) => homepages.set(key, url));
  }

  return {
    isOwner,
    homepageOf: (author) => (isOwner(author) ? undefined : nameKeys(author).map((key) => homepages.get(key)).find(Boolean)),
  };
}
