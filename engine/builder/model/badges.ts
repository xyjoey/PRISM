import { splitOutsideBraces } from '../../schema/bibtex-names.ts';
import { nameKey, namesFor } from './names.ts';
import { plain } from './papers.ts';
import type { ProjectFiles } from './project.ts';
import { CONFIG, listOf, textOf } from './site.ts';
import { arrangeList, readTable, setValue } from './toml.ts';

export interface KnownBadge {
  name: string;
  /** What visitors read, if it is not the name */
  label?: string;
  colour?: string;
  /** Where its colour is set */
  place?: { file: string; index: number };
}

const keyOf = (name: string) => nameKey('badge', name);

/** Papers have their badges in one text, separated by commas. */
export const splitBadges = (text = '') => splitOutsideBraces(text, /[,;，；]/).map(plain).filter(Boolean);
export const joinBadges = (names: string[]) => names.map((name) => (/[,;，；]/.test(name) ? `{${name}}` : name)).join(', ');

export const toggleBadge = (names: string[], name: string) => (names.some((other) => keyOf(other) === keyOf(name)) ? names.filter((other) => keyOf(other) !== keyOf(name)) : [...names, name]);
export const hasBadge = (names: string[], name: string) => names.some((other) => keyOf(other) === keyOf(name));

/** The badges to choose from in one language: first those with a colour of their own, then those that are only used somewhere. */
export function knownBadges(files: ProjectFiles, folder = 'content'): KnownBadge[] {
  const known = new Map<string, KnownBadge>();
  const paths = Object.keys(files.texts).filter((path) => /^content\/.*\.toml$/.test(path)).sort((a, b) => Number(b === CONFIG) - Number(a === CONFIG));

  for (const file of paths) {
    listOf(readTable(files, file)?.badges).forEach((badge, index) => {
      const name = textOf(badge.name);
      if (name) known.set(keyOf(name), { name, label: textOf(badge.label) || undefined, colour: textOf(badge.color) || undefined, place: { file, index } });
    });
  }
  for (const name of namesFor(files, 'badge', folder)) if (!known.has(keyOf(name))) known.set(keyOf(name), { name });
  return [...known.values()];
}

export function setBadgeColour(files: ProjectFiles, name: string, colour: string): ProjectFiles {
  const place = knownBadges(files).find((badge) => keyOf(badge.name) === keyOf(name))?.place;
  if (place) return setValue(files, place.file, ['badges', place.index, 'color'], colour);

  const count = listOf(readTable(files, CONFIG)?.badges).length;
  return arrangeList(files, CONFIG, ['badges'], [...Array.from({ length: count }, (_, i) => i), { name, color: colour }]);
}
