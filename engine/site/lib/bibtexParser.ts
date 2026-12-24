import type { Author, BibTeXInlineNode, Publication, PublicationStatus, PublicationType } from '@/types/publication';
import { splitNames, splitOutsideBraces } from '../../schema/bibtex-names.ts';
import { MONTHS, papersIn, readBibtex, valuesOf } from '../../schema/bibtex-reader.ts';
import { toAddress } from './address';
import { resolveBadges } from './badges';
import { bibtexToCopy } from './bibtexCopy';
import { htmlToLatex } from './bibtexHtml';
import { parseBibTeXInline } from './bibtexInline';
import type { People } from './collaborators';
import { firstNameFirst } from './names';
import { comesFrom } from './origin';
import { paperIds } from './paperAddress';
import { bareDoi, getPaperLinks, ownFields, type PaperButton } from './paperButtons';
import { warnOnce } from './warnOnce';

// Map BibTeX entry types to our publication types
const typeMapping: Record<string, PublicationType> = {
  article: 'journal',
  inproceedings: 'conference',
  conference: 'conference',
  proceedings: 'conference',
  workshop: 'workshop',
  incollection: 'book-chapter',
  inbook: 'book-chapter',
  book: 'book',
  booklet: 'book',
  collection: 'book',
  mvbook: 'book',
  phdthesis: 'thesis',
  mastersthesis: 'thesis',
  thesis: 'thesis',
  techreport: 'technical-report',
  report: 'technical-report',
  manual: 'technical-report',
  unpublished: 'preprint',
  misc: 'preprint',
  online: 'preprint',
  patent: 'patent',
  software: 'software',
  dataset: 'dataset',
};

/** "arXiv preprint arXiv:1406.1234", "CoRR" */
const PREPRINT_SERVER = /^(\w*xiv|corr|ssrn|research square|preprints\.org)\b/i;

/** Google Scholar and DBLP write preprints as articles, and INSPIRE as articles without a journal. */
function readType(entryType: string, fields: Record<string, string>, journal?: string): PublicationType {
  const type = typeMapping[entryType.toLowerCase()] ?? (journal ? 'journal' : 'other');
  const isPreprint = journal ? PREPRINT_SERVER.test(journal) : fields.eprint || fields.arxiv;
  return type === 'journal' && isPreprint ? 'preprint' : type;
}

/** What Zotero puts into the note because BibTeX has no field for it: "Publisher: Springer", "arXiv:2303.04567 [cond-mat]" */
const NOTE_OF_PROGRAM = /^(_?eprint|arxiv|comment|publisher|number|issue|num pages|pages|place|series|issn|isbn|doi|pmc?id|oclc|(ads )?bibcode|citation key|publication title|journal abbreviation|(conference|meeting) name|(container|event)-title|google-books-id|tex\.\S+)\s*:/i;

const statuses: PublicationStatus[] = ['published', 'accepted', 'under-review', 'submitted', 'in-preparation', 'draft'];

// Fields that say something to PRISM, but nothing to people who cite the paper
const PRISM_FIELDS = ['selected', 'preview', 'description', 'keywords', 'status', 'pdfurl', 'badges', 'venue_short'];

/** Notes, folders and paths that reference managers keep for their user */
const PRIVATE_FIELDS = /^(file|localfile|local-url|annote|annotation|comments?|owner|username|groups|timestamp|creationdate|modificationdate|readstatus|ranking|relevance|priority|printed|qualityassured|(mendeley|bdsk|date)-.*)$/;

export interface ParseOptions {
  /** Name of the file, for warnings */
  source: string;
  buttons: PaperButton[];
  people: People;
  locale?: string;
}

/** A series such as "KDD '23" is the short name of a conference. Others are books, such as "Lecture Notes in Computer Science". */
const NAME_WITH_YEAR = /^\p{L}.{0,20}?\s*(['’]\d\d|\b(19|20)\d\d)$/u;

/** Reads the papers of a .bib file, the newest first. */
export function parseBibTeX(bibtexContent: string, { source, buttons, people, locale }: ParseOptions): Publication[] {
  const { entries, problems } = readBibtex(bibtexContent);
  for (const { entry, line, lost } of problems) {
    if (lost) warnOnce(`${source}, line ${line}: ${entry ? `the paper "${entry}"` : 'a paper'} cannot be read and is left out. Please check its commas, quotes and braces.`);
  }

  // How many papers above one have the same key
  const counts = new Map<string, number>();
  const sameKey = new Map(entries.map((entry) => {
    const count = counts.get(entry.key) ?? 0;
    counts.set(entry.key, count + 1);
    return [entry, count];
  }));

  const hidden = new Set([...PRISM_FIELDS, ...ownFields(buttons)]);
  const papers = papersIn(entries, (names) => splitNames(names).some((name) => people.isOwner(name))).map((entry) => ({ entry, fields: valuesOf(entry) }));
  const ids = paperIds(papers.map(({ entry, fields }) => entry.key || fields.id));

  return papers
    .map(({ entry, fields }, position) => ({
      ...readPaper(entry.type, fields, ids[position], position),
      bibtex: bibtexToCopy(entry, (field) => hidden.has(field) || PRIVATE_FIELDS.test(field)),
      ...comesFrom(source, entry.key, sameKey.get(entry)!),
    }))
    .sort((a, b) => comparePapers(a, b));

  function readPaper(entryType: string, fields: Record<string, string>, id: string, position: number): Publication {
    const text = (value?: string) => cleanBibTeXString(value) || undefined;
    const title = parseBibTeXInline(joinTitle(fields.title, fields.subtitle) || 'Untitled');
    const abstract = readParagraphs(fields.abstract);
    const note = NOTE_OF_PROGRAM.test(fields.note ?? '') ? undefined : fields.note;
    const description = formatted(fields.description || note);
    const { year, month, day } = readDate(fields.year, fields.month, fields.date);
    const { authors, moreAuthors } = readAuthors(fields.author || fields.editor || '', people);
    const journal = text(fields.journal || fields.journaltitle);
    const series = text(fields.series);
    const isShortVenue = series !== undefined && NAME_WITH_YEAR.test(series);

    const publication: Publication = {
      id,
      position,
      title: title.plainText || 'Untitled',
      titleNodes: title.nodes,
      authors,
      moreAuthors: moreAuthors || undefined,
      areEditors: (!fields.author && authors.length > 0) || undefined,
      collaboration: text(fields.collaboration),
      year,
      month,
      day,
      type: readType(entryType, fields, journal),
      status: parseStatus(fields.status),
      keywords: splitKeywords(fields.keywords),
      badges: fields.badges ? resolveBadges(fields.badges, locale) : undefined,
      journal,
      conference: text(fields.booktitle),
      institution: text(fields.school || fields.institution),
      publisher: text(fields.publisher),
      venueShort: text(fields.venue_short) ?? (isShortVenue ? series : undefined),
      series: isShortVenue ? undefined : series,
      volume: text(fields.volume),
      issue: text(fields.number),
      pages: text(fields.pages?.replace(/(\d)\s*-\s*(?=\d)/g, '$1--')),
      doi: bareDoi(fields.doi ?? '') || undefined,
      links: getPaperLinks(id, fields, buttons),
      abstract: abstract.text,
      abstractNodes: abstract.nodes,
      description: description.text,
      descriptionNodes: description.nodes,
      isNote: (!fields.description && description.text !== undefined) || undefined,
      selected: /^(true|yes)$/i.test(fields.selected ?? '') || undefined,
      preview: readPreview(fields.preview),
    };

    return Object.fromEntries(Object.entries(publication).filter(([, value]) => value !== undefined)) as unknown as Publication;
  }
}

/** The newest first. A paper without a year is most often not published yet, and one without a month comes after the others of its year. */
export function comparePapers(a: Publication, b: Publication): number {
  if (a.year !== b.year) return (b.year ?? Infinity) - (a.year ?? Infinity);
  return (b.month ?? 1) - (a.month ?? 1) || (b.day ?? 0) - (a.day ?? 0) || a.position - b.position;
}

const joinTitle = (title = '', subtitle = '') => (title && subtitle ? `${title}${/[?!:.]$/.test(title) ? '' : ':'} ${subtitle}` : title);

const hasFormat = (nodes: BibTeXInlineNode[]) => nodes.some(({ type }) => type !== 'text');

/** Plain text, and its parts too if some of them have a format of their own. */
function formatted(value?: string): { text?: string; nodes?: BibTeXInlineNode[] } {
  const { plainText, nodes } = parseBibTeXInline(value);
  return { text: plainText || undefined, nodes: hasFormat(nodes) ? nodes : undefined };
}

/** Empty lines are kept between the paragraphs of the plain text. */
function readParagraphs(value = ''): { text?: string; nodes?: BibTeXInlineNode[][] } {
  const paragraphs = htmlToLatex(value).split(/\n\s*\n/).map((paragraph) => parseBibTeXInline(paragraph)).filter(({ plainText }) => plainText);
  return {
    text: paragraphs.map(({ plainText }) => plainText).join('\n\n') || undefined,
    nodes: paragraphs.some(({ nodes }) => hasFormat(nodes)) ? paragraphs.map(({ nodes }) => nodes) : undefined,
  };
}

function readDate(year = '', month = '', date = ''): { year?: number; month?: number; day?: number } {
  // BibLaTeX writes 2025-06-30, and 2025-06/2025-07 for a time span
  const [, dateYear, dateMonth, dateDay] = date.match(/(\d{4})(?:-(\d\d))?(?:-(\d\d))?/) ?? [];
  const foundYear = Number(year.match(/\d{4}/)?.[0] ?? dateYear) || undefined;
  if (!month) return foundYear === Number(dateYear) ? { year: foundYear, month: Number(dateMonth) || undefined, day: Number(dateDay) || undefined } : { year: foundYear };

  const [name] = month.toLowerCase().match(new RegExp(MONTHS.join('|'))) ?? [];
  const number = name ? MONTHS.indexOf(name) + 1 : parseInt(month);
  return { year: foundYear, month: number >= 1 && number <= 12 ? number : undefined };
}

/** Understands "Under Review", "under_review" and the like. Keeps the author's own words if it is something else. */
function parseStatus(value?: string): Publication['status'] {
  const text = cleanBibTeXString(value);
  const name = text.toLowerCase().replace(/[\s_-]+/g, '-');
  if (name === 'in-press') return 'accepted';

  return statuses.find((status) => status === name) ?? (text || 'published');
}

function splitKeywords(value = ''): string[] | undefined {
  const keywords = splitOutsideBraces(value, value.includes(';') ? /;/ : /[,，、；]/).map(cleanBibTeXString).filter(Boolean);
  return keywords.length > 0 ? [...new Set(keywords)] : undefined;
}

/** The name of a picture in public/papers/, a path from the site root or a web address. */
function readPreview(value = ''): string | undefined {
  const name = value.replace(/[{}]/g, '').trim();
  return name ? toAddress(name, 'papers') ?? `/papers/${name}` : undefined;
}

// What stays of "$^{*}$" and "\textsuperscript{*}" without the mark
const EMPTY_MARK = /\$\s*\^?\s*(\{[\s,]*\})?\s*\$|\\textsuperscript\{[\s,]*\}|\^\{\s*\}/g;

function readAuthors(value: string, { isOwner, homepageOf }: People): { authors: Author[]; moreAuthors: boolean } {
  const names = splitNames(value);
  const isRest = (name: string) => /^(others|et\.?\s*al\.?)$/i.test(name);

  const authors = names.filter((name) => !isRest(name)).map((written) => {
    const name = firstNameFirst(written.replace(/[*#]/g, '').replace(EMPTY_MARK, ''));
    const homepage = homepageOf(name);

    return {
      name: cleanBibTeXString(name),
      isHighlighted: isOwner(name),
      isCorresponding: written.includes('*'),
      isCoAuthor: written.includes('#'),
      ...(homepage && { homepage }),
    };
  }).filter(({ name }) => name);

  return { authors, moreAuthors: names.some(isRest) };
}

function cleanBibTeXString(value?: string): string {
  return value ? parseBibTeXInline(value).plainText : '';
}
