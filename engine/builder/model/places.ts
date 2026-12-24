// Where things are edited: the way from a part of a page to its field, and back.
import { translatedConfigSchema } from '../../schema/config.ts';
import type { Path } from '../../schema/index.ts';
import type { Origin } from '../../site/lib/origin.ts';
import { readPapers, venueFieldOf, venueOfKind, type Paper } from './papers.ts';
import { postOn } from './posts.ts';
import { nameIn, type ProjectFiles } from './project.ts';
import { CONFIG, listOf, tableOf, textOf, type Language } from './site.ts';
import { hasFile, readTable } from './toml.ts';

/** Something that can be edited: a field of a TOML file or a post, a field of a paper, or a line of a text. */
export interface Place {
  file: string;
  path?: Path;
  paper?: number;
  /** Of a paper. One of its authors is "author/0". */
  field?: string;
  line?: number;
  /** The word that was pointed at, and how often it stands before it in the same field or paragraph */
  word?: string;
  before?: number;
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
export function placeOf(files: ProjectFiles, { folder }: Pick<Language, 'folder'>, [name, ...path]: Origin, at: Pick<Place, 'line' | 'word' | 'before'> = {}): Place {
  const own = `${folder}/${name}`;
  const file = hasFile(files, own) ? own : `content/${name}`;

  if (name.endsWith('.bib')) {
    const [key, place = 0, part = 'title', index] = path;
    const same = readPapers(files.texts[file]).filter((paper) => paper.key === key);
    const paper = same[Number(place)] ?? same[0];
    if (!paper) return { file };
    const field = paperField(paper, String(part), at.word);
    return { file, paper: paper.index, field: field === 'author' && index !== undefined ? `author/${index}` : field, ...at };
  }
  // Some settings exist only once
  if (name === nameIn(CONFIG)) return { file: Object.hasOwn(translatedConfigSchema.shape, path[0]) ? file : CONFIG, path, ...at };
  // The form of a post offers a translation if there is none yet
  if (name.endsWith('.md')) return { file: name.includes('/') ? own : file, ...(path.length > 0 && { path }), ...at };
  return { file, path, ...at };
}

/** The same place in the words of the website. */
export function originOf(files: ProjectFiles, { file, path = [], paper, field }: Place): Origin {
  const name = nameIn(file);
  if (paper === undefined) return [name, ...path];
  const papers = readPapers(files.texts[file]);
  const key = papers[paper]?.key ?? '';
  return [name, key, papers.slice(0, paper).filter((other) => other.key === key).length, ...(field ? field.split('/').map((part) => (/^\d+$/.test(part) ? Number(part) : part)) : [])];
}

/** The files with the texts of a page */
export const textsOn = (files: ProjectFiles, page: string, language: Language): Array<{ file: string; isPost: boolean }> => {
  const post = postOn(files, page);
  const file = post && [`${language.folder}/${post}`, `content/${post}`].find((path) => hasFile(files, path));
  return file ? [{ file, isPost: true }] : textFilesOf(files, page, language).map((name) => ({ file: name, isPost: false }));
};

function textFilesOf(files: ProjectFiles, page: string, { folder }: Language): string[] {
  const find = (name: string) => [`${folder}/${name}`, `content/${name}`].find((file) => hasFile(files, file));
  const pageFile = find(`${page}.toml`);
  const table = pageFile ? readTable(files, pageFile) : null;
  const sources = [table, ...listOf(tableOf(table).sections)].map((part) => textOf(part?.source)).filter((source) => source.endsWith('.md'));
  return [...new Set(sources)].flatMap((source) => find(source) ?? []);
}
