import { toAddress } from '../site/lib/address.ts';
import { parseBibTeXInline } from '../site/lib/bibtexInline.ts';
import { isKnownCommand } from '../site/lib/latexTables.ts';
import { nameKeys, ownerKeys } from '../site/lib/names.ts';
import { entrySchema, linkFields, textCommands, type EntryField } from './bibtex.ts';
import { splitNames, unclearName } from './bibtex-names.ts';
import { papersIn, readBibtex, valuesOf, type BibEntry } from './bibtex-reader.ts';
import { closest } from './closest.ts';
import type { Report } from './issue.ts';
import { excerpt } from './lines.ts';
import { COLLABORATORS, CONFIG, listOf, tableOf, textOf, type Site } from './site.ts';

const knownFields = Object.keys(entrySchema.shape) as EntryField[];

/** Fields of BibTeX and reference managers that look like the ones above but are not misspelt. */
const otherFields = ['issue', 'edition', 'type', 'urldate', 'shorttitle', 'crossref', 'annote', 'annotation', 'file', 'part', 'isbn', 'issn', 'key', 'notes', 'code_url', 'eid', 'day'];

const MONTH = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|\s*\d.*)$/i;

/** Fields that show their text on the page. */
const shownFields: EntryField[] = ['title', 'author', 'collaboration', 'journal', 'journaltitle', 'booktitle', 'publisher', 'series', 'description', 'note', 'abstract'];

/** The first LaTeX command that PRISM does not know, such as \foo. Formulas may have others. */
function unknownCommand(text: string): string | undefined {
  const commands = text.replace(/\$[^$]*\$/g, '').matchAll(/\\([a-zA-Z]+)/g);
  return [...commands].find(([, name]) => !isKnownCommand(name) && !(textCommands as readonly string[]).includes(name))?.[0];
}

/** Tells whether the site's owner is among some names. */
function ownerFinder({ files, read, translations }: Site): (names: string) => boolean {
  const tables = (name: string) => ['content', ...translations].map((folder) => `${folder}/${name}`).filter((file) => Object.hasOwn(files, file)).map((file) => tableOf(read(file)?.data));
  const people = tables(COLLABORATORS).flatMap((table) => listOf(table.people));
  const owner = ownerKeys(tables('config.toml').map(({ author }) => tableOf(author)), people);
  return (names) => splitNames(names).some((name) => nameKeys(name.replace(/[*#]/g, '')).some((key) => owner.has(key)));
}

export function checkBibtex(site: Site, file: string) {
  const { config, files, report } = site;
  const { entries, problems } = readBibtex(files[file]);
  for (const { code, line, entry, params, lost } of problems) report(code, { file, line, params, lost, ...(entry && { entry }) });

  const isOwner = ownerFinder(site);
  const papers = papersIn(entries, isOwner);
  const names = papers.map((paper) => valuesOf(paper)).map(({ author, editor = '' }) => author || editor).filter(Boolean);
  const owner = textOf(tableOf(config.data.author).name);
  if (owner && names.length > 0 && !names.some(isOwner)) report('bib-owner', { file: CONFIG, path: ['author', 'name'], line: config.lineOf(['author', 'name']), params: { value: owner, source: file } });

  const lines = new Map<string, number>();
  for (const entry of entries) {
    const { key, line } = entry;
    if (key && lines.has(key)) report('bib-duplicate-key', { file, line, entry: key, params: { other: lines.get(key)! } });
    else lines.set(key, line);

    if (papers.includes(entry)) checkEntry(site, file, entry);
  }
}

function checkEntry({ buttons: ownButtons, references, report }: Site, file: string, entry: BibEntry) {
  // Without a key the title has to tell which paper it is
  const name = entry.key || entry.fields.find((field) => /^title$/i.test(field.name))?.value || `@${entry.type}`;
  const add = (code: Parameters<Report>[0], line: number, params: Record<string, string> = {}) => report(code, { file, line, entry: name, params });
  const values = valuesOf(entry);

  const seen = new Set<string>();
  for (const { name: found, line } of entry.fields) {
    const field = found.toLowerCase();
    if (ownButtons.includes(field)) continue;
    if (seen.has(field) && knownFields.includes(field as EntryField)) add('bib-repeated-field', line, { name: field });
    seen.add(field);

    if (knownFields.includes(field as EntryField) || otherFields.includes(field)) continue;
    const suggestion = closest(field, knownFields.filter((known) => !Object.hasOwn(values, known)));
    if (suggestion) add('bib-misspelt-field', line, { found, name: suggestion });
  }

  const value = (field: EntryField) => values[field]?.trim() ?? '';
  const lineOf = (field: EntryField) => entry.fields.findLast(({ name: found }) => found.toLowerCase() === field)?.line ?? entry.line;

  if (!value('title')) add('bib-missing-field', lineOf('title'), { name: 'title' });
  if (!value('author') && !values.editor && !value('collaboration')) add('bib-missing-field', lineOf('author'), { name: 'author' });
  // Unpublished papers may do without a year
  if (!/\d{4}/.test(`${value('year')} ${value('date')}`) && !value('status')) add('bib-year', lineOf('year'));
  if (value('month') && !MONTH.test(value('month'))) add('bib-month', lineOf('month'), { value: value('month') });
  if (value('selected') && !/^(true|yes|false|no)$/i.test(value('selected'))) add('bib-selected', lineOf('selected'), { value: value('selected') });
  if (splitNames(value('author')).length > value('author').split(/\s+and\s+/i).length) add('bib-authors', lineOf('author'));
  const unclear = unclearName(value('author'));
  if (unclear) add('bib-one-author', lineOf('author'), { value: unclear });

  for (const field of shownFields) {
    const command = unknownCommand(value(field));
    if (command) add('bib-latex', lineOf(field), { command, name: field });
    const [formula] = parseBibTeXInline(value(field)).hardFormulas;
    if (formula) add('bib-formula', lineOf(field), { text: excerpt(formula.replace(/\s+/g, ' '), 1), name: field });
  }

  for (const { name: found, value: text, line } of entry.fields) {
    const field = found.toLowerCase();
    // These also take a number, such as 10.1000/182
    if (!text.trim() || field === 'doi' || field === 'arxiv' || ![...linkFields, ...ownButtons].includes(field)) continue;
    const address = toAddress(text.trim(), field === 'pdfurl' ? 'pdf' : field);
    if (!address) add('bib-link', line, { value: text.trim(), name: found });
    else if (address.startsWith('/')) references.checkAddress(address, { file, line, entry: name });
  }
  const preview = value('preview').replace(/[{}]/g, '').trim();
  if (preview && !/^https?:/i.test(preview)) references.checkAddress(preview.startsWith('/') ? preview : `/papers/${preview}`, { file, line: lineOf('preview'), entry: name });
}
