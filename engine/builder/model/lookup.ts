import { papersIn, readBibtex, valuesOf, type BibEntry } from '../../schema/bibtex-reader.ts';
import type { NewBibEntry } from '../../edit/index.ts';
import { htmlToLatex } from '../../site/lib/bibtexHtml.ts';
import { withoutBreaks } from './papers.ts';

export type LookupProblem = 'not-understood' | 'not-found' | 'no-data' | 'offline' | 'busy';

export class LookupError extends Error {
  readonly problem: LookupProblem;

  constructor(problem: LookupProblem) {
    super(problem);
    this.problem = problem;
  }
}

// arXiv itself writes "arXiv:1706.03762v5 [cs.CL]"
const ARXIV = /(?:arxiv[.:/]\s*(?:org\/)?(?:(?:abs|pdf|html)\/)?|^)(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v\d+)?(?:\.pdf)?\/?\s*(?:\[[^\]]*\]|[?#]\S*)?\s*$/i;
const DOI = /\b10\.\d{4,9}\/[^\s"<>{}]+/;
/** What publishers put behind a DOI in the addresses of their pages */
const PAGE_PARTS = /(?:[?#].*|\/(?:full|pdf|pdfft|epdf|abstract|html|meta|summary)|(?:\.full)?\.(?:pdf|html))+$/i;

export interface FoundEntry extends NewBibEntry {
  /** The volume of other entries. They have what they need of it already. */
  isVolume?: boolean;
}

export type Reference = { kind: 'doi' | 'arxiv'; id: string } | { kind: 'bibtex'; entries: FoundEntry[]; /** Lines with an entry that has a mistake */ unreadable: number[] };

/** Finds out what somebody pasted: BibTeX, a DOI, an arXiv number, or an address with one of them. */
export function readReference(input: string): Reference | undefined {
  const text = input.trim();
  if (text.includes('@') && text.includes('{')) {
    const { entries, problems } = readBibtex(text);
    const unreadable = problems.filter(({ lost }) => lost).map(({ line }) => line);
    return entries.length > 0 ? { kind: 'bibtex', entries: tidy(entries), unreadable } : undefined;
  }

  const arxiv = text.match(ARXIV)?.[1];
  if (arxiv) return { kind: 'arxiv', id: arxiv };
  const doi = decode(text).match(DOI)?.[0].replace(/[.,;)\]]+$/, '');
  if (!doi) return undefined;
  // bioRxiv puts the version of a preprint behind its DOI
  return { kind: 'doi', id: /^https?:/i.test(text) ? doi.replace(PAGE_PARTS, '').replace(/^(10\.1101\/[\d.]+)v\d+$/, '$1') : doi };
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Fields that a citation takes from the volume, besides those that the website shows */
const OF_VOLUME = ['editor', 'address', 'location', 'organization', 'isbn', 'issn'];

/** The fields of an entry. What it takes from the volume that its `crossref` names becomes its own, so that it can stand alone. */
function fieldsOf(entry: BibEntry): Record<string, string> {
  if (!entry.parent) return valuesOf(entry);
  const own = valuesOf({ ...entry, parent: undefined });
  const ofVolume = Object.entries(valuesOf(entry.parent)).filter(([name]) => OF_VOLUME.includes(name));
  const fields = { ...own, ...Object.fromEntries(ofVolume), ...valuesOf(entry) };
  delete fields.crossref;
  return fields;
}

function tidy(entries: BibEntry[]): FoundEntry[] {
  const papers = new Set(papersIn(entries, () => false));
  return entries.map((entry) => ({ ...tidyEntry(entry.type, entry.key, fieldsOf(entry)), ...(!papers.has(entry) && { isVolume: true }) }));
}

function tidyEntry(type: string, key: string, values: Record<string, string>): NewBibEntry {
  const fields: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    const text = withoutBreaks(htmlToLatex(value));
    if (text) fields[name] = text;
  }
  // The DOI says the same, and gives the paper its button
  if (fields.doi && /^https?:\/\/(dx\.)?doi\.org\//i.test(fields.url ?? '')) delete fields.url;
  if (fields.pages) fields.pages = fields.pages.replace(/\s*[–—]\s*/g, '--');
  return { type: type.toLowerCase(), key, fields };
}

const inAddress = (doi: string) => doi.split('/').map(encodeURIComponent).join('/');

/** Some agencies, such as the Chinese ones, only lead to a web page, which browsers do not let the Builder read. */
async function whyNoAnswer(doi: string): Promise<LookupProblem> {
  try {
    const { status } = await fetch(`https://doi.org/api/handles/${inAddress(doi)}`);
    return status === 404 ? 'not-found' : 'no-data';
  } catch {
    return 'offline';
  }
}

async function fetchBibtex(doi: string): Promise<NewBibEntry> {
  let response: Response;
  try {
    response = await fetch(`https://doi.org/${inAddress(doi)}`, { headers: { accept: 'application/x-bibtex' } });
  } catch {
    throw new LookupError(await whyNoAnswer(doi));
  }
  if (response.status === 404) throw new LookupError('not-found');
  if (response.status === 406) throw new LookupError('no-data');
  if (!response.ok) throw new LookupError('busy');

  const [entry] = readBibtex(await response.text()).entries;
  if (!entry) throw new LookupError('no-data');
  return tidyEntry(entry.type, entry.key, valuesOf(entry));
}

/** BibTeX entries for whatever was pasted. Asks doi.org, which knows arXiv papers too. */
export async function lookUp(input: string): Promise<FoundEntry[]> {
  const reference = readReference(input);
  if (!reference) throw new LookupError('not-understood');
  if (reference.kind === 'bibtex') return reference.entries;
  if (reference.kind === 'doi' && !/^10\.48550\/arxiv\./i.test(reference.id)) return [withKey(await fetchBibtex(reference.id))];

  const id = reference.id.replace(/^10\.48550\/arxiv\./i, '');
  const { title, author, year, month } = (await fetchBibtex(`10.48550/arXiv.${id}`)).fields;
  const fields = { title, author, year, ...(month && { month }), eprint: id, archiveprefix: 'arXiv' };
  return [withKey({ type: 'misc', key: '', fields })];
}

export interface LookupResult {
  entries: FoundEntry[];
  /** What was not found, and why */
  left: string;
  problem?: LookupProblem;
}

/** Looks up everything in a text, which can be a list of DOIs and arXiv numbers. */
export async function lookUpAll(input: string): Promise<LookupResult> {
  const listed = input.split(/[\s,;，；]+/).filter(readReference);
  const texts = listed.length > 1 ? listed : [input];
  const answers = await Promise.all(texts.map((text) => lookUp(text).catch((error: unknown) => {
    if (error instanceof LookupError) return error;
    throw error;
  })));
  const problems = answers.map((answer) => (answer instanceof LookupError ? answer.problem : undefined));
  return {
    entries: answers.flatMap((answer) => (answer instanceof LookupError ? [] : answer)),
    left: texts.filter((_, index) => problems[index]).join('\n'),
    problem: problems.find(Boolean),
  };
}

/** Keys from doi.org look like "LeCun_2015" or a whole address, so papers get a readable one later. */
const withKey = (entry: NewBibEntry): NewBibEntry => ({ ...entry, key: '' });
