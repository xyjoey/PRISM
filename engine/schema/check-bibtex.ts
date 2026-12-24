import { toAddress } from '../site/lib/address.ts';
import { entrySchema, linkFields, textCommands, type EntryField } from './bibtex.ts';
import { readBibtex, type BibEntry } from './bibtex-reader.ts';
import { closest } from './closest.ts';
import type { References } from './check-references.ts';
import type { Report } from './issue.ts';

const knownFields = Object.keys(entrySchema.shape) as EntryField[];

/** Fields of BibTeX and reference managers that look like the ones above but are not misspelt. */
const otherFields = ['issue', 'editor', 'edition', 'type', 'date', 'urldate', 'journaltitle', 'shorttitle', 'annote', 'annotation', 'file', 'part', 'isbn', 'issn', 'key', 'notes', 'code_url', 'eid', 'day'];

/** The page finds these fields whatever their capital letters. */
const anyCase: string[] = [...linkFields, 'eprint', 'archiveprefix', 'eprinttype', 'status'];

const MONTH = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|\s*\d.*)$/i;

/** Fields that show their text on the page. */
const shownFields: EntryField[] = ['title', 'author', 'journal', 'booktitle', 'description', 'note', 'abstract'];

/** Commands whose text is right although the command itself is dropped, such as \& for &. */
const LATEX = new RegExp(`\\\\(?!(?:${textCommands.join('|')})\\b)(?!cite\\b)([a-zA-Z]+|["'\`^~=.])`);

export function checkBibtex(file: string, text: string, ownButtons: string[], references: References, report: Report) {
  const { entries, problems } = readBibtex(text);
  for (const { code, ...problem } of problems) report(code, { file, ...problem });

  const lines = new Map<string, number>();
  for (const entry of entries) {
    const { key, line } = entry;
    if (key && lines.has(key)) report('bib-duplicate-key', { file, line, entry: key, params: { other: lines.get(key)! } });
    else lines.set(key, line);

    checkEntry(file, entry, ownButtons, references, report);
  }
}

function checkEntry(file: string, entry: BibEntry, ownButtons: string[], references: References, report: Report) {
  // Without a key the title has to tell which paper it is
  const name = entry.key || entry.fields.find((field) => /^title$/i.test(field.name))?.value || `@${entry.type}`;
  const add = (code: Parameters<Report>[0], line: number, params: Record<string, string> = {}) => report(code, { file, line, entry: name, params });
  const values = new Map(entry.fields.map((field) => [field.name, field]));

  const seen = new Set<string>();
  for (const { name: written, line } of entry.fields) {
    const lower = written.toLowerCase();
    if (ownButtons.includes(lower)) continue;
    const found = anyCase.includes(lower) ? lower : written;
    if (seen.has(found) && knownFields.includes(found as EntryField)) add('bib-repeated-field', line, { name: found });
    seen.add(found);

    const lowerCase = knownFields.find((field) => field === found.toLowerCase());
    if (lowerCase === found || (lowerCase && values.has(lowerCase)) || otherFields.includes(found.toLowerCase())) continue;
    const suggestion = closest(found, knownFields.filter((field) => !values.has(field)));
    if (lowerCase) add(['title', 'author', 'year'].includes(lowerCase) ? 'bib-lost-field' : 'bib-field-case', line, { found, name: lowerCase });
    else if (suggestion) add('bib-misspelt-field', line, { found, name: suggestion });
  }

  const value = (field: EntryField) => values.get(field)?.value.trim() ?? '';
  const lineOf = (field: EntryField) => values.get(field)?.line ?? entry.line;
  const hasOtherCase = (field: string) => entry.fields.some((other) => other.name !== field && other.name.toLowerCase() === field);

  if (!value('title') && !hasOtherCase('title')) add('bib-missing-field', lineOf('title'), { name: 'title' });
  if (!value('author') && !hasOtherCase('author')) add('bib-missing-field', lineOf('author'), { name: 'author' });
  if (!parseInt(value('year')) && !hasOtherCase('year')) add('bib-year', lineOf('year'));
  if (value('month') && !MONTH.test(value('month'))) add('bib-month', lineOf('month'), { value: value('month') });
  if (value('selected') && !['true', 'yes', 'false', 'no'].includes(value('selected'))) add('bib-selected', lineOf('selected'), { value: value('selected') });
  if (value('author').split(/\sand\s/).some((author) => author.split(',').filter((part) => part.trim()).length > 2)) add('bib-authors', lineOf('author'));

  for (const field of shownFields) {
    const command = value(field).match(LATEX)?.[0];
    if (command) add('bib-latex', lineOf(field), { command, name: field });
  }

  for (const { name: found, value: text, line } of entry.fields) {
    const field = found.toLowerCase();
    // These also take a number, such as 10.1000/182
    if (!text.trim() || field === 'doi' || field === 'arxiv' || ![...linkFields, ...ownButtons].includes(field)) continue;
    const address = toAddress(text.trim(), field === 'pdfurl' ? 'pdf' : field);
    if (!address) add('bib-link', line, { value: text.trim(), name: found });
    else if (address.startsWith('/')) references.checkAddress(address, { file, line, entry: name });
  }
  const preview = value('preview').replace(/[{}]/g, '');
  if (preview) references.checkAddress(`/papers/${preview}`, { file, line: lineOf('preview'), entry: name });
}
