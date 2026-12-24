// Where things are edited: the way from a part of a page to its field, and back.
import type { Path } from '../../schema/index.ts';
import type { Origin } from '../../site/lib/origin.ts';
import { isBlank } from '../../site/lib/translation.ts';
import { follow } from './follow.ts';
import { findPaper, followPaper, nameOfPaper, readPapers, venueFieldOf, venueOfKind, type Paper } from './papers.ts';
import { postOn } from './posts.ts';
import { nameIn, type ProjectFiles } from './project.ts';
import { fileOfSetting, listOf, sourcesOf, type Language } from './site.ts';
import { hasFile, readTable, shownFile, shownTable, valueAt } from './toml.ts';

/** Something that can be edited: a field of a TOML file or a post, a field of a paper, or a line of a text. */
export interface Place {
  file: string;
  path?: Path;
  paper?: number;
  /** Of a paper. One of its authors is "author/0". */
  field?: string;
  line?: number;
  /** The last line of the paragraph or list that was pointed at */
  end?: number;
  /** The word that was pointed at, and how often it stands before it in the same field or paragraph */
  word?: string;
  before?: number;
  /** What stands between the word and the point, such as a full stop */
  signs?: string;
  /** The cursor belongs in front of the word and not behind it */
  inFront?: boolean;
}

/** The field of the form that has what the website shows. The website knows some by a common name. */
function paperField({ fields, type, venue: shownVenue, year }: Paper, field: string, word?: string): string {
  const has = (name: string) => word !== undefined && ((name === 'year' ? String(year) : fields[name])?.split(/[^\p{L}\p{N}]+/u).includes(word) ?? false);
  switch (field) {
    case 'venue': {
      // It can also stand in the volume that the paper is in
      const venue = venueFieldOf(type, fields) ?? (shownVenue ? venueOfKind(type, fields) : 'year');
      return [venue, 'venue_short', 'series', 'year'].find(has) ?? venue;
    }
    case 'author':
      return !fields.author && fields.editor ? 'editor' : field;
    case 'description':
      return !fields.description && fields.note ? 'note' : field;
    case 'volume':
      return ['volume', 'number', 'issue', 'pages', 'series'].find(has) ?? field;
    case 'pdf':
      return !fields.pdf && fields.pdfurl ? 'pdfurl' : field;
    case 'arxiv':
      return !fields.arxiv && fields.eprint ? 'eprint' : field;
    default:
      return field;
  }
}

/** Where something on a page is edited, in the language on display. */
export function placeOf(files: ProjectFiles, { folder }: Pick<Language, 'folder'>, [name, ...path]: Origin, at: Pick<Place, 'line' | 'end' | 'word' | 'before' | 'signs' | 'inFront'> = {}): Place {
  const own = `${folder}/${name}`;
  // The entries of a list without a translation are edited where they are. Other fields have a place in the translation already.
  const file = shownFile(files, folder, name, typeof path[1] === 'number' ? String(path[0]) : undefined);

  if (name.endsWith('.bib')) {
    const [key, place = 0, part = 'title', index] = path;
    const paper = findPaper(readPapers(files.texts[file]), [String(key), Number(place)]);
    if (!paper) return { file };
    const field = paperField(paper, String(part), at.word);
    return { file, paper: paper.index, field: field === 'author' && index !== undefined ? `author/${index}` : field, ...at };
  }
  // The form of each language shows the original until something else is written there, and that of a post offers a translation
  if (name.endsWith('.md')) return { file: own, ...(path.length > 0 && { path }), ...at };
  return { file: fileOfSetting(file, path), path, ...at };
}

/** The same place in the words of the website. */
export function originOf(files: ProjectFiles, { file, path = [], paper, field }: Place): Origin {
  const name = nameIn(file);
  if (paper === undefined) return [name, ...path];
  return [name, ...nameOfPaper(readPapers(files.texts[file]), paper), ...(field ? field.split('/').map((part) => (/^\d+$/.test(part) ? Number(part) : part)) : [])];
}

/** A list as its form shows it. A translation without one shows that of the main language. */
function listAt(files: ProjectFiles, file: string, path: Path) {
  const own = valueAt(readTable(files, file), path);
  return listOf(isBlank(own) ? valueAt(readTable(files, `content/${nameIn(file)}`), path) : own);
}

/**
 * Where a field is after the files have changed, here or in another program, or nothing if its card, section or paper is
 * gone. For those who had to wait, such as for a picture. In a .bib file, a path starts with the position of the paper.
 */
export function followPath(before: ProjectFiles, after: ProjectFiles, file: string, path: Path): Path | undefined {
  if (before === after) return path;
  if (file.endsWith('.bib')) {
    const paper = followPaper(before.texts[file], after.texts[file], Number(path[0]));
    return paper === undefined ? undefined : [paper, ...path.slice(1)];
  }
  const next: Path = [];
  for (const part of path) {
    const place = typeof part === 'number' ? follow(listAt(before, file, path.slice(0, next.length)), listAt(after, file, next), part) : part;
    if (place === undefined) return undefined;
    next.push(place);
  }
  return next;
}

/** The same for the id of a field */
export function followId(before: ProjectFiles, after: ProjectFiles, id: string): string | undefined {
  const [, file, rest] = /^(content.*?\.(?:toml|bib|md))\/(.+)$/.exec(id) ?? [];
  if (!file) return id;
  const path = followPath(before, after, file, rest.split('/').map((part) => (/^\d+$/.test(part) ? Number(part) : part)));
  return path && [file, ...path].join('/');
}

/** The files with the texts of a page */
export const textsOn = (files: ProjectFiles, page: string, language: Language): Array<{ file: string; isPost: boolean }> => {
  const post = postOn(files, page);
  const file = post && shownFile(files, language.folder, post);
  return file && hasFile(files, file) ? [{ file, isPost: true }] : textFilesOf(files, page, language).map((name) => ({ file: name, isPost: false }));
};

function textFilesOf(files: ProjectFiles, page: string, { folder }: Language): string[] {
  const sources = sourcesOf(shownTable(files, folder, `${page}.toml`)).filter((source) => source.endsWith('.md'));
  return [...new Set(sources)].map((source) => shownFile(files, folder, source)).filter((file) => hasFile(files, file));
}
