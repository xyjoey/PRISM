import { abbreviationsIn, partsOf, type BibEntry } from '../../schema/bibtex-reader.ts';

/** The marks for corresponding authors and equal contribution, but not the escaped "\#" */
const AUTHOR_MARKS = /(?<!\\)[*#]/g;

function withoutFields(entry: BibEntry, isHidden: (field: string) => boolean): string {
  const { source, fields, bodyEnd } = entry;
  const spaceBefore = (at: number) => source.slice(0, at).match(/\s*$/)![0];

  const kept = fields.filter(({ name }) => !isHidden(name.toLowerCase())).map(({ name, value, raw, start, end }) => {
    const isAuthor = name.toLowerCase() === 'author';
    // An abbreviation is defined elsewhere in the file, and with # as the sign for joining, marks are hard to tell
    const written = abbreviationsIn(raw).length > 0 || (isAuthor && partsOf(raw).length > 1) ? `${name} = {${value}}` : source.slice(start, end);
    return spaceBefore(start) + (isAuthor ? written.replace(AUTHOR_MARKS, '') : written);
  });

  const head = source.slice(0, fields[0].start).replace(/\s*%.*$/gm, '').trimEnd();
  const tail = source.slice(fields.at(-1)!.end, bodyEnd).match(/^,?/)![0] + spaceBefore(bodyEnd) + source.slice(bodyEnd);
  return head + kept.join(',') + tail;
}

/** The author's own text of an entry for visitors to copy, without the fields that only PRISM understands. */
export function bibtexToCopy(entry: BibEntry, isHidden: (field: string) => boolean): string {
  return [entry, ...(entry.parent ? [entry.parent] : [])].map((part) => withoutFields(part, isHidden)).join('\n\n');
}
