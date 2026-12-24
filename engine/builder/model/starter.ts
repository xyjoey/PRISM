import { templateTexts, translatedConfigSchema } from '../../schema/index.ts';
import example from './example.json' with { type: 'json' };
import { withFile, withoutFiles, type Asset, type ProjectFiles } from './project.ts';
import { plain, readPapers, removePaper } from './papers.ts';
import { CONFIG, HOME, languageNames, listOf, pagesOf, languagesOf, removePage, tableOf, textOf } from './site.ts';
import { arrangeList, hasFile, readTable, withValue, writeTable, type Data } from './toml.ts';

/**
 * What the example website of this version holds, to tell it from the work of the user: a print of each text, the size of
 * each other file, the titles of the papers, and the settings that are about a person. tests/builder/starter.test.ts writes it.
 */
export interface Example {
  texts: Record<string, string>;
  assets: Record<string, number>;
  papers: Record<string, string>;
  settings: Record<string, Record<string, Data>>;
}
const { texts, assets, papers, settings }: Example = example;

/** Differs as soon as one letter of the text does. Git may change the line ends. */
export function printOf(text: string): string {
  const lines = text.replace(/\r\n/g, '\n');
  let hash = 0x811c9dc5;
  for (let at = 0; at < lines.length; at++) hash = Math.imul(hash ^ lines.charCodeAt(at), 0x01000193) >>> 0;
  return `${lines.length}-${hash.toString(36)}`;
}

/** Texts and pages, but no settings or styles */
const isWritten = (path: string) => /\.(toml|md|bib)$/.test(path) && !path.endsWith('/config.toml');

/**
 * Whether all texts are still those of the example, so that a start with a clean website loses nothing.
 * The settings may have changed, because they are kept.
 */
export function isTemplate(files: ProjectFiles): boolean {
  const written = Object.keys(files.texts).filter(isWritten);
  return written.length > 0 && written.every((path) => texts[path] === printOf(files.texts[path]));
}

/** Whether a value is still the example of the template. */
const isExample = (value: unknown): boolean =>
  typeof value === 'string'
    ? templateTexts.some((text) => value.includes(text.replace(/"/g, '')) && (!text.startsWith('"') || value === text.replace(/"/g, '')))
    : typeof value === 'object' && value !== null && Object.values(value).some(isExample);

/** The template's entries in one file: their position and title. */
export function examplesIn(files: ProjectFiles, file: string): Array<{ index: number; title: string }> {
  if (file.endsWith('.bib')) return readPapers(files.texts[file]).filter(({ key, fields }) => Object.hasOwn(papers, key) && papers[key] === plain(fields.title)).map(({ index, fields }) => ({ index, title: plain(fields.title) }));
  return listOf(readTable(files, file)?.items).flatMap((item, index) => (isExample(item) ? [{ index, title: textOf(item.title) }] : []));
}

export function removeExamples(files: ProjectFiles, file: string): ProjectFiles {
  const examples = examplesIn(files, file).map(({ index }) => index);
  if (file.endsWith('.bib')) return examples.toReversed().reduce((all, index) => removePaper(all, file, index), files);
  const count = listOf(readTable(files, file)?.items).length;
  return arrangeList(files, file, ['items'], Array.from({ length: count }, (_, i) => i).filter((i) => !examples.includes(i)));
}

/** A photo can have been replaced under its old name. */
const isExampleFile = (files: ProjectFiles, path: string) => files.assets[path] !== undefined && files.assets[path].size === assets[path];

/** The settings of one language without those of the example. */
export function ownSettings(files: ProjectFiles, file: string): Data {
  const isOwn = (part: string, name: string, value: unknown) => {
    if (name === 'avatar') return !isExampleFile(files, `public${textOf(value)}`);
    const before = tableOf(settings[file]?.[part]);
    return !Object.hasOwn(before, name) || JSON.stringify(value) !== JSON.stringify(before[name]);
  };
  const config = readTable(files, file) ?? {};
  const parts = Object.keys(config).filter((part) => ['site', 'author', 'social'].includes(part));
  return { ...config, ...Object.fromEntries(parts.map((part) => [part, Object.fromEntries(Object.entries(tableOf(config[part])).filter(([name, value]) => isOwn(part, name, value)))])) };
}

export interface Answers {
  /** Name by language. The languages of the site are those that have one, the first is the main one. */
  names: Record<string, string>;
  position: string;
  institution: string;
  email: string;
  photo?: Asset;
}

const translationsIn = (files: ProjectFiles) => [...new Set(Object.keys(files.texts).map((path) => path.match(/^content_([^/]+)\//)?.[1]).filter((code) => code !== undefined))];

/** Puts a translation in the place of content/, and the former main language into a folder of its own. */
function makeMain(files: ProjectFiles, code: string, former: string): ProjectFiles {
  let next = files;
  for (const [path, text] of Object.entries(files.texts)) {
    const name = path.slice(path.indexOf('/') + 1);
    const [original, translation] = [`content/${name}`, `content_${code}/${name}`];
    if (path === original && hasFile(files, translation)) next = withFile(next, `content_${former}/${name}`, text);
    if (path !== translation) continue;

    const [base, own] = [readTable(files, original), readTable(files, translation)];
    if (!path.endsWith('.toml') || !hasFile(files, original) || !base || !own) {
      next = withFile(next, original, text);
      continue;
    }
    const merged = Object.entries(own).map(([key, value]) => [key, Array.isArray(value) || typeof value !== 'object' ? value : { ...tableOf(base[key]), ...value }]);
    next = writeTable(next, original, { ...base, ...Object.fromEntries(merged) });
  }
  return next;
}

function chooseLanguages(files: ProjectFiles, codes: string[]): ProjectFiles {
  const former = languagesOf(files)[0].code;
  const next = codes[0] !== former && translationsIn(files).includes(codes[0]) ? makeMain(files, codes[0], former) : files;
  const unused = translationsIn(next).filter((code) => !codes.slice(1).includes(code));
  return withoutFiles(next, Object.keys(next.texts).filter((path) => unused.some((code) => path.startsWith(`content_${code}/`))));
}

/** Takes the example texts out of a website that holds nothing else, and keeps the home page and an empty list of papers. */
export function startClean(files: ProjectFiles, { names, position, institution, email, photo }: Answers): ProjectFiles {
  const codes = Object.keys(names);
  const [main] = codes;
  let next = files;
  for (const path of Object.keys(files.texts).filter((name) => name.endsWith('/config.toml'))) {
    next = writeTable(next, path, ownSettings(files, path));
  }
  next = chooseLanguages(next, codes);

  for (const { index, name, isHome, link } of pagesOf(next, languagesOf(next)[0]).toReversed()) {
    if (link === undefined && !isHome && name !== 'publications') next = removePage(next, index);
  }
  for (const path of Object.keys(next.texts)) {
    const name = path.slice(path.indexOf('/') + 1);
    if (name === 'bio.md' || name === 'publications.bib') next = withFile(next, path, '');
    else if (name === 'collaborators.toml') next = writeTable(next, path, {});
    else if (name === `${HOME}.toml`) {
      const about = readTable(next, path) ?? {};
      next = writeTable(next, path, { ...withValue(about, ['profile', 'research_interests'], undefined), sections: listOf(about.sections).filter(({ type }) => type !== 'list') });
    } else if (name === 'config.toml' && path !== CONFIG) {
      const title = names[path.slice('content_'.length, path.indexOf('/'))];
      // The former main language had all settings, and most of them exist only once
      const config = Object.fromEntries(Object.entries(readTable(next, path) ?? {}).filter(([part]) => part in translatedConfigSchema.shape));
      next = writeTable(next, path, { ...config, site: { ...tableOf(config.site), title }, author: { ...tableOf(config.author), name: title } });
    } else if (isWritten(path) && name !== 'publications.toml') next = withFile(next, path, undefined);
  }

  const config = readTable(next, CONFIG) ?? {};
  if (photo) next = withFile(next, 'public/photo.jpg', photo);
  next = writeTable(next, CONFIG, {
    ...config,
    site: { description: '', ...tableOf(config.site), title: names[main], last_updated: '' },
    author: { ...tableOf(config.author), name: names[main], title: position, institution, avatar: photo ? '/photo.jpg' : textOf(tableOf(config.author).avatar) },
    social: { ...tableOf(config.social), email },
    features: { ...tableOf(config.features), enable_likes: false },
    i18n: {
      ...tableOf(config.i18n),
      enabled: codes.length > 1,
      locales: codes,
      default_locale: main,
      fixed_locale: main,
      labels: Object.fromEntries(codes.map((code) => [code, languageNames[code] ?? code])),
    },
  });

  const everything = Object.values(next.texts).join('\n');
  return withoutFiles(next, Object.keys(next.assets).filter((path) => isExampleFile(next, path) && !everything.includes(path.slice('public'.length))));
}
