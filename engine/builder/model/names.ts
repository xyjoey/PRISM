// Tags, badges and keywords: short names that stand in many places and mean the same everywhere.
import { splitOutsideBraces } from '../../schema/bibtex-names.ts';
import { tagsOf, toSlug } from '../../site/lib/postFiles.ts';
import { moveAddresses, usesIn } from './addresses.ts';
import { changeEach, type Outcome } from './outcome.ts';
import { changePapers, plain, readPapers } from './papers.ts';
import type { Path } from '../../schema/index.ts';
import type { ProjectFiles } from './project.ts';
import { listOf, textOf } from './site.ts';
import type { Place } from './places.ts';
import { arrangeList, readTable, setValue, wouldBorrow, writeTable, type Data } from './toml.ts';

export const nameKinds = ['tag', 'badge', 'keyword'] as const;
export type NameKind = (typeof nameKinds)[number];

export interface KnownName {
  kind: NameKind;
  name: string;
  /** Number of posts, papers and cards that have it. A post counts once for all its languages. */
  count: number;
  places: Place[];
}

/** Names with the same key are one name for the website. */
export const nameKey = (kind: NameKind, name: string) => (kind === 'tag' ? toSlug(name) : name.trim().replace(/\s+/g, ' ').toLowerCase());

const FIELDS: Record<NameKind, string> = { tag: 'tags', badge: 'badges', keyword: 'keywords' };

/** Takes the names of one place and returns them as they should be. */
type Change = (names: string[], place: Place) => string[];

const isSame = (a: string[], b: string[]) => a.length === b.length && a.every((name, index) => name === b[index]);

/** Changes the lists of names in the data of a TOML file or post, however deep they lie. */
function mapLists(value: unknown, kind: NameKind, place: Place, change: Change): unknown {
  const path = place.path ?? [];
  if (Array.isArray(value)) {
    const next = value.map((item, index) => mapLists(item, kind, { ...place, path: [...path, index] }, change));
    return next.some((item, index) => item !== value[index]) ? next : value;
  }
  if (typeof value !== 'object' || value === null || value instanceof Date) return value;

  const next = Object.fromEntries(Object.entries(value).map(([key, item]): [string, unknown] => {
    const here = { ...place, path: [...path, key] };
    // A section can show only the posts with one tag
    if (kind === 'tag' && key === 'tag' && path.at(-2) === 'sections') return [key, isSame([textOf(item)], change([textOf(item)], here)) ? item : change([textOf(item)], here)[0]];
    if (key !== FIELDS[kind]) return [key, mapLists(item, kind, here, change)];
    if (typeof item === 'string' && kind === 'tag') return [key, isSame(tagsOf(item), change(tagsOf(item), here)) ? item : change(tagsOf(item), here).join(', ')];
    // The definitions in [[badges]] have the same name as the lists
    if (!Array.isArray(item) || item.some((name) => typeof name === 'object')) return [key, item];
    const names = item.map(textOf);
    const changed = change(names, here);
    return [key, isSame(names, changed) ? item : changed];
  }));
  return Object.keys(next).some((key) => next[key] !== (value as Data)[key]) ? next : value;
}

const separatorOf = (kind: NameKind, value: string) => (kind === 'badge' ? /[,;，；]/ : value.includes(';') ? /;/ : /[,，、；]/);
const isRead = (file: string) => /\.(toml|md|bib)$/.test(file);

function mapFile(files: ProjectFiles, file: string, kind: NameKind, change: Change): ProjectFiles | Outcome {
  if (file.endsWith('.bib')) {
    if (kind === 'tag') return files;
    const field = FIELDS[kind];
    return changePapers(files, file, readPapers(files.texts[file]).filter(({ fields }) => fields[field]).flatMap((paper) => {
      const value = paper.fields[field];
      const separator = separatorOf(kind, value);
      const parts = splitOutsideBraces(value, separator);
      const names = parts.map(plain);
      const next = change(names, { file, paper: paper.index, field });
      if (isSame(names, next)) return [];
      // What stays keeps its LaTeX
      const written = next.map((name) => parts[names.indexOf(name)] ?? (separator.test(name) ? `{${name}}` : name));
      return [{ paper, field, value: written.join(value.includes(';') ? '; ' : ', ') }];
    }));
  }

  const table = readTable(files, file);
  if (!table) return files;
  const emptied: Path[] = [];
  const next = mapLists(table, kind, { file }, (names, place) => {
    const changed = change(names, place);
    if (names.length > 0 && changed.length === 0) emptied.push(place.path!);
    return changed;
  }) as Data;
  if (next === table) return files;
  return emptied.filter((path) => wouldBorrow(files, file, path)).reduce((all, path) => setValue(all, file, path, false), writeTable(files, file, next));
}

const answers = new WeakMap<object, KnownName[]>();

/** All names of the website, those that are used most first. */
export function namesIn(files: ProjectFiles): KnownName[] {
  if (!answers.has(files.texts)) answers.set(files.texts, nameKinds.flatMap((kind) => readNames(files, kind)));
  return answers.get(files.texts)!;
}

/** The names to choose from in one language. Those that only another language has are left out. */
export function namesFor(files: ProjectFiles, kind: NameKind, folder: string): string[] {
  const names = namesIn(files).filter((name) => name.kind === kind);
  const used = new Set(names.flatMap(({ places }) => places.map(({ file }) => file)));
  // All languages share the papers, and what a translation does not say itself comes from the original
  const isFor = (file: string) => file.endsWith('.bib') || file.startsWith(`${folder}/`) || (file.startsWith('content/') && !used.has(file.replace('content', folder)));
  return names.filter(({ places }) => places.some(({ file }) => isFor(file))).map(({ name }) => name);
}

function readNames(files: ProjectFiles, kind: NameKind): KnownName[] {
  const found = new Map<string, { spellings: Map<string, number>; things: Set<string>; places: Place[] }>();
  const add = (name: string, place?: Place) => {
    const key = nameKey(kind, name);
    if (!key) return;
    const entry = found.get(key) ?? { spellings: new Map<string, number>(), things: new Set<string>(), places: [] as Place[] };
    found.set(key, entry);
    entry.spellings.set(name, (entry.spellings.get(name) ?? 0) + 1);
    if (!place) return;
    entry.places.push(place);
    entry.things.add([place.file.slice(place.file.indexOf('/')), ...(place.path?.slice(0, -1) ?? []), place.paper].join('/'));
  };

  for (const file of Object.keys(files.texts).filter(isRead)) {
    mapFile(files, file, kind, (names, place) => {
      names.forEach((name) => add(name, place));
      return names;
    });
    if (kind === 'badge' && file.endsWith('.toml')) listOf(readTable(files, file)?.badges).forEach((badge) => add(textOf(badge.name)));
  }
  return [...found.values()]
    .map(({ spellings, things, places }) => ({ kind, name: [...spellings].sort((a, b) => b[1] - a[1])[0][0], count: things.size, places }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Gives a name another form everywhere, which can be a name that is there already. Without a new form, it is taken out. */
export function renameName(files: ProjectFiles, kind: NameKind, name: string, next: string | undefined, locked?: string[]): Outcome {
  const [from, to] = [nameKey(kind, name), next?.trim()];
  const swap: Change = (names) => {
    if (!names.some((each) => nameKey(kind, each) === from)) return names;
    const swapped = names.flatMap((each) => (nameKey(kind, each) !== from ? [each] : to ? [to] : []));
    return swapped.filter((each, index) => swapped.findIndex((other) => nameKey(kind, other) === nameKey(kind, each)) === index);
  };
  const result = changeEach(files, Object.keys(files.texts).filter(isRead), (file) => file, (all, file) => mapFile(all, file, kind, swap), locked);
  // Nobody can say what is in a file that cannot be read, only that the name is there
  const unread = Object.keys(files.texts).filter((file) => /\.(toml|md)$/.test(file) && kind !== 'keyword' && readTable(files, file) === null && files.texts[file].toLowerCase().includes(name.toLowerCase()));
  result.skipped.push(...unread);
  if (kind === 'keyword' || (kind === 'tag' && (!to || toSlug(to) === from))) return result;

  const after = kind === 'tag'
    ? moveAddresses(result.files, (path) => (tagPages(files).some((page) => path === `${page}/tags/${from}`) ? path.replace(/[^/]+$/, toSlug(to!)) : undefined), locked)
    : changeEach(result.files, Object.keys(files.texts).filter((file) => file.endsWith('.toml')), (file) => file, (all, file) => renameDefinition(all, file, from, to), locked);
  return { files: after.files, skipped: [...result.skipped, ...after.skipped] };
}

/** Pages with addresses of tags below them that something leads to */
const tagPages = (files: ProjectFiles) => [...usesIn(files).keys()].flatMap((path) => /^(.+)\/tags\/[^/]+$/.exec(path)?.[1] ?? []);

export interface BadgeLabel {
  place: Place;
  /** What visitors read instead of the name */
  label: string;
}

/** The texts that a badge has in [[badges]], one for each language at most */
export const labelsOf = (files: ProjectFiles, name: string): BadgeLabel[] =>
  Object.keys(files.texts).filter((file) => file.endsWith('.toml')).flatMap((file) => listOf(readTable(files, file)?.badges).flatMap((badge, index) =>
    (nameKey('badge', textOf(badge.name)) === nameKey('badge', name) && textOf(badge.label) ? [{ place: { file, path: ['badges', index, 'label'] }, label: textOf(badge.label) }] : [])));

/** The text of a badge after a change of its name. "🎤 Oral" follows, and a text without the name in it stays. */
export const renameInLabel = (label: string, name: string, next: string) =>
  label.replace(new RegExp(String.raw`(?<![\p{L}\p{N}])${name.replace(/[.*+?^$()|[\]\\{}]/g, String.raw`\$&`)}(?![\p{L}\p{N}])`, 'giu'), () => next);

/** Text and colour of a badge are in [[badges]]. If the new name has its own already, that one stays. */
function renameDefinition(files: ProjectFiles, file: string, from: string, to: string | undefined): ProjectFiles {
  const badges = listOf(readTable(files, file)?.badges);
  const definitions = badges.map((badge) => nameKey('badge', textOf(badge.name)));
  const index = definitions.indexOf(from);
  if (index < 0) return files;
  const isKept = to && (nameKey('badge', to) === from || !definitions.includes(nameKey('badge', to)));
  if (isKept) {
    const label = textOf(badges[index].label);
    const named = setValue(files, file, ['badges', index, 'name'], to);
    return label ? setValue(named, file, ['badges', index, 'label'], renameInLabel(label, from, to)) : named;
  }
  return definitions.length === 1 ? setValue(files, file, ['badges'], undefined) : arrangeList(files, file, ['badges'], definitions.map((_, i) => i).filter((i) => i !== index));
}
