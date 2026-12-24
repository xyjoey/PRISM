import { scanBibtex, type NewBibEntry } from '../../edit/index.ts';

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

export type Reference = { kind: 'doi' | 'arxiv'; id: string } | { kind: 'bibtex'; entries: NewBibEntry[]; /** Lines with an entry that has a mistake */ unreadable: number[] };

/** Finds out what somebody pasted: BibTeX, a DOI, an arXiv number, or an address with one of them. */
export function readReference(input: string): Reference | undefined {
  const text = input.trim();
  if (text.includes('@') && text.includes('{')) {
    const entries = readEntries(text);
    const unreadable = scanBibtex(text).parts.filter(({ kind }) => kind === 'unreadable').map(({ line }) => line);
    return entries.length > 0 ? { kind: 'bibtex', entries, unreadable } : undefined;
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

/** The parts of a value that are joined by #, without their braces or quotes. Names of @string definitions are written out. */
function join(raw: string, strings: Map<string, string>): string {
  const parts = [''];
  let depth = 0;
  let isQuoted = false;
  for (const piece of raw.match(/\\[^]|[^]/g) ?? []) {
    if (piece === '#' && depth === 0 && !isQuoted) {
      parts.push('');
      continue;
    }
    if (piece === '{') depth += 1;
    if (piece === '}') depth -= 1;
    if (piece === '"' && depth === 0) isQuoted = !isQuoted;
    parts[parts.length - 1] += piece;
  }
  return parts.map((part) => part.trim()).map((part) => (/^["{]/.test(part) ? part.slice(1, -1) : strings.get(part.toLowerCase()) ?? part)).join('');
}

function readEntries(text: string, clean?: (value: string) => string): NewBibEntry[] {
  const { entries, parts } = scanBibtex(text);
  const strings = new Map<string, string>();
  for (const { start, end } of parts.filter(({ kind }) => kind === 'string')) {
    // Read like an entry, because a definition has a field, too
    const [definition] = scanBibtex(text.slice(start, end).replace(/^@[^{(]*([{(])/, '@definition$1key,')).entries;
    for (const { name, raw } of definition?.fields ?? []) strings.set(name.toLowerCase(), join(raw, strings));
  }
  return entries.map(({ type, key, fields }) => tidyEntry(type, key, fields.map(({ name, raw }) => [name, clean ? clean(join(raw, strings)) : join(raw, strings)])));
}

const ENTITIES: Record<string, string> = { amp: '\\&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ' };
const TAG = /<\/?(?:i|em|b|strong|u|sub|sup|sc|scp|tt|span|p|br|(?:jats|mml):[\w-]+)(?:\s+[\w:-]+="[^"]*")*\s*\/?>/gi;

/** Titles from publishers can hold HTML. */
const withoutHtml = (value: string) =>
  value
    .replace(/<(i|em)>([^<]*)<\/\1>/gi, '\\textit{$2}')
    .replace(TAG, '')
    .replace(/&(?:amp;)?(\w+);/g, (all, name: string) => ENTITIES[name] ?? all);

function tidyEntry(type: string, key: string, pairs: Array<[string, string]>): NewBibEntry {
  const fields: Record<string, string> = {};
  for (const [name, value] of pairs) {
    const text = value.replace(/\s+/g, ' ').trim();
    if (text) fields[name.toLowerCase()] = text;
  }
  if (fields.month) fields.month = fields.month.toLowerCase().slice(0, 3);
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

  const [entry] = readEntries(await response.text(), withoutHtml);
  if (!entry) throw new LookupError('no-data');
  return entry;
}

/** BibTeX entries for whatever was pasted. Asks doi.org, which knows arXiv papers too. */
export async function lookUp(input: string): Promise<NewBibEntry[]> {
  const reference = readReference(input);
  if (!reference) throw new LookupError('not-understood');
  if (reference.kind === 'bibtex') return reference.entries;
  if (reference.kind === 'doi' && !/^10\.48550\/arxiv\./i.test(reference.id)) return [withKey(await fetchBibtex(reference.id))];

  const id = reference.id.replace(/^10\.48550\/arxiv\./i, '');
  const { title, author, year, month } = (await fetchBibtex(`10.48550/arXiv.${id}`)).fields;
  const fields = { title, author, year, ...(month && { month }), eprint: id, archiveprefix: 'arXiv' };
  return [withKey({ type: 'misc', key: '', fields })];
}

/** Keys from doi.org look like "LeCun_2015" or a whole address, so papers get a readable one later. */
const withKey = (entry: NewBibEntry): NewBibEntry => ({ ...entry, key: '' });
