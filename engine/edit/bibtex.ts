import { arrangeBlocks, arrangeInline } from './arrange.ts';
import { scanBibtex, Unreadable, valueEnd, type BibEntry, type BibField, type BibFile } from './bibtex-scan.ts';
import { attempt, Refusal, type EditResult } from './result.ts';
import { applyEdits, isBlank, lineEnd, lineStart, openText, withCommentsAbove, withNewline, type Range, type TextEdit } from './text.ts';

/** The position of an entry among the entries of the file, or its key if only one entry has it. */
export type BibTarget = number | string;

export interface NewBibEntry {
  type: string;
  key: string;
  /** The text of each field, without the outer braces. */
  fields: Record<string, string>;
}

type EntryChange =
  | { action: 'remove'; entry: BibTarget }
  | { action: 'move'; entry: BibTarget; to: number }
  | { action: 'setKey'; entry: BibTarget; key: string }
  | { action: 'setType'; entry: BibTarget; type: string };

/** Fields are found by name, or by position if a name appears twice. */
type FieldChange =
  /** With `raw`, the value is written as it is, such as `jan` or `acm # " Press"`. */
  | { action: 'setField'; entry: BibTarget; field: string | number; value: string; raw?: boolean }
  | { action: 'removeField'; entry: BibTarget; field: string | number };

export type BibChange = { action: 'add'; entry: NewBibEntry; at?: number } | EntryChange | FieldChange;

interface Doc {
  text: string;
  newline: string;
  file: BibFile;
}

/** What a file holds. Each change is made here too, to compare what an edit was meant to do with what it did. */
interface Model {
  entries: { type: string; key: string; fields: { name: string; raw: string }[] }[];
  others: string[];
  /** How often an entry uses an @string that is only defined further down, where it has no effect. */
  tooLate: number;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const unixLines = (text: string) => withNewline(text, '\n');

function namesIn(entry: BibEntry): string[] {
  const names: string[] = [];
  for (const field of entry.fields) valueEnd(field.raw, 0, names);
  return names;
}

function modelOf({ text, file }: Pick<Doc, 'text' | 'file'>): Model {
  return {
    entries: file.entries.map(({ type, key, fields }) => ({ type, key, fields: fields.map(({ name, raw }) => ({ name, raw: unixLines(raw) })) })),
    others: file.parts.map(({ kind, start, end }) => (kind === 'unreadable' ? kind : unixLines(text.slice(start, end)))),
    tooLate: file.entries.flatMap((entry) => {
      const names = namesIn(entry);
      return file.parts.filter((part) => part.start > entry.start && names.includes(part.name?.toLowerCase() ?? ''));
    }).length,
  };
}

function findEntry(file: BibFile, target: BibTarget): number {
  if (typeof target === 'number') {
    if (!file.entries[target]) throw new Refusal('not-found', `entry ${target}`);
    return target;
  }
  const found = file.entries.flatMap((entry, i) => (entry.key === target ? [i] : []));
  if (found.length === 0) throw new Refusal('not-found', target);
  if (found.length > 1) throw new Refusal('ambiguous', target);
  return found[0];
}

/** The position of a field, or -1. */
function findField(entry: BibEntry, target: string | number): number {
  if (typeof target === 'number') return entry.fields[target] ? target : -1;
  const found = entry.fields.flatMap((field, i) => (field.name.toLowerCase() === target.toLowerCase() ? [i] : []));
  if (found.length > 1) throw new Refusal('ambiguous', target);
  return found[0] ?? -1;
}

function checkPosition(at: number, last: number): void {
  if (!Number.isInteger(at) || at < 0 || at > last) throw new Refusal('not-found', `position ${at}`);
}

function checkType(type: string): void {
  if (!/^[A-Za-z][\w-]*$/.test(type) || /^(comment|string|preamble)$/i.test(type)) throw new Refusal('invalid-name', type);
}

export const isBibKey = (key: string) => /^[^\s"#%'(),={}\\~@]+$/.test(key);

function checkKey(file: BibFile, key: string): void {
  if (!isBibKey(key)) throw new Refusal('invalid-name', key);
  if (file.entries.some((entry) => entry.key === key)) throw new Refusal('duplicate-key', key);
}

function checkFieldName(name: string): void {
  if (!/^[A-Za-z][\w:+.-]*$/.test(name)) throw new Refusal('invalid-name', name);
}

function isBalanced(text: string): boolean {
  let depth = 0;
  for (const char of text) {
    if (char === '{') depth++;
    if (char === '}' && --depth < 0) return false;
  }
  return depth === 0;
}

/** Programs disagree on whether a brace after a backslash counts, so the braces have to match both ways. */
function checkText(name: string, value: string): void {
  const unescaped = value.replace(/\\[^]/g, '');
  if (!isBalanced(value) || !isBalanced(unescaped) || unescaped.includes('\\')) throw new Refusal('unbalanced-value', name);
  if (/\p{Surrogate}/u.test(value)) throw new Refusal('unsupported-value', name);
}

function checkRaw(name: string, raw: string): void {
  try {
    if (valueEnd(raw, 0) === raw.length) return;
  } catch (error) {
    if (!(error instanceof Unreadable)) throw error;
  }
  throw new Refusal('unbalanced-value', name);
}

/** Writes a value the way the old one was written: in braces or quotes, or as a bare number or name. */
function formatLike(old: string, value: string, file: BibFile): string {
  const isBare = !/^[{"]/.test(old) && !old.includes('#');
  const isKnownName = MONTHS.includes(value.toLowerCase()) || file.parts.some((part) => part.name?.toLowerCase() === value.toLowerCase());
  if (isBare && (/\D/.test(old) ? isKnownName : /^\d+$/.test(value))) return value;
  return old.startsWith('"') && !value.includes('"') ? `"${value}"` : `{${value}}`;
}

/** The name with its equals sign, written like those of the given fields: ` = `, `=`, or all in one column. */
function formatName(name: string, fields: BibField[], text: string): string {
  const samples = fields.map((field) => /^(.*?)([ \t]*)=([ \t]?)/.exec(text.slice(field.start, field.valueStart))).filter((sample) => sample !== null);
  const last = samples[samples.length - 1];
  if (!last) return `${name} = `;

  const column = last[1].length + last[2].length;
  const sameColumn = samples.every((sample) => sample[1].length + sample[2].length === column);
  const isAligned = sameColumn && samples.some((sample) => sample[1].length !== last[1].length);
  const gap = isAligned ? ' '.repeat(Math.max(column - name.length, 1)) : last[2].slice(0, 1);
  return `${name}${gap}=${last[3]}`;
}

/** An entry with the comment lines right above it, if wanted: whole lines, unless something else stands on the same line. */
function blockOf({ text, file }: Doc, entry: BibEntry, withComments: boolean): Range {
  const line = { start: lineStart(text, entry.start), end: lineEnd(text, entry.end) };
  const isShared = [...file.entries, ...file.parts].some((other) => other.start >= entry.end && other.start < line.end);
  const ownsStart = isBlank(text.slice(line.start, entry.start));
  const ownsEnd = !isShared && /^\s*(%.*)?\s*$/.test(text.slice(entry.end, line.end));
  return { start: !ownsStart ? entry.start : withComments ? withCommentsAbove(text, line.start, '%') : line.start, end: ownsEnd ? line.end : entry.end };
}

/** Puts the entries in a new order. A string is the text of a new entry. */
function arrangeEntries(doc: Doc, order: (number | string)[], withComments = true): TextEdit {
  const blocks = doc.file.entries.map((entry) => blockOf(doc, entry, withComments));
  return arrangeBlocks(doc.text, blocks, order, { newline: doc.newline, mark: '%', spacing: doc.newline });
}

/** Comments above the others stay, because one can be the heading of all papers that follow. */
const keepEntries = (doc: Doc, kept: number[]) => arrangeEntries(doc, kept, false);

/** Writes an entry in the style of the last one that has its fields on lines of their own. */
function formatEntry(entry: NewBibEntry, { text, file }: Doc): string {
  const model = file.entries.findLast(({ bodyStart, fields }) => fields.length > 0 && /[\r\n]/.test(text.slice(bodyStart, fields[0].start)));
  const indent = model ? /[ \t]*$/.exec(text.slice(model.bodyStart, model.fields[0].start))![0] : '  ';
  const lastComma = model && /,\s*$/.test(text.slice(model.bodyStart, model.bodyEnd)) ? ',' : '';
  const fields = Object.entries(entry.fields).map(([name, value]) => `${indent}${formatName(name, model?.fields ?? [], text)}{${value}}`);
  return `@${entry.type}{${entry.key}${fields.length > 0 ? `,\n${fields.join(',\n')}${lastComma}` : ''}\n}\n`;
}

function addEntry(doc: Doc, model: Model, entry: NewBibEntry, at: number): TextEdit {
  const { text, newline, file } = doc;
  checkType(entry.type);
  checkKey(file, entry.key);
  checkPosition(at, file.entries.length);
  for (const [name, value] of Object.entries(entry.fields)) {
    checkFieldName(name);
    checkText(name, value);
  }
  const fields = Object.entries(entry.fields).map(([name, value]) => ({ name, raw: `{${unixLines(value)}}` }));
  model.entries.splice(at, 0, { type: entry.type, key: entry.key, fields });

  const block = withNewline(formatEntry(entry, doc), newline);
  if (file.entries.length > 0) return arrangeEntries(doc, file.entries.map((_, i): number | string => i).toSpliced(at, 0, block));
  const lastLine = text.slice(lineStart(text, Math.max(text.length - 1, 0)));
  return { start: text.length, end: text.length, text: (isBlank(lastLine) ? '' : newline) + block };
}

function changeEntry(doc: Doc, model: Model, change: EntryChange): TextEdit | null {
  const { text, file } = doc;
  const index = findEntry(file, change.entry);
  const entry = file.entries[index];
  const others = file.entries.map((_, i) => i).toSpliced(index, 1);

  switch (change.action) {
    case 'remove':
      model.entries.splice(index, 1);
      return keepEntries(doc, others);
    case 'move':
      checkPosition(change.to, others.length);
      model.entries.splice(change.to, 0, ...model.entries.splice(index, 1));
      return change.to === index ? null : arrangeEntries(doc, others.toSpliced(change.to, 0, index));
    case 'setKey': {
      if (change.key === entry.key) return null;
      checkKey(file, change.key);
      model.entries[index].key = change.key;
      const needsComma = entry.key === '' && text[entry.bodyStart - 1] !== ',';
      return { start: entry.keyStart, end: entry.keyStart + entry.key.length, text: change.key + (needsComma ? ', ' : '') };
    }
    case 'setType':
      checkType(change.type);
      model.entries[index].type = change.type;
      return { start: entry.typeStart, end: entry.typeStart + entry.type.length, text: change.type };
  }
}

function changeField(doc: Doc, model: Model, change: FieldChange): TextEdit | null {
  const { text, newline, file } = doc;
  const entryIndex = findEntry(file, change.entry);
  const entry = file.entries[entryIndex];
  const { fields } = model.entries[entryIndex];
  const index = findField(entry, change.field);
  const name = String(change.field);

  const body = { start: entry.bodyStart, end: entry.bodyEnd };
  const asIs = entry.fields.map((field, from) => ({ from, text: text.slice(field.start, field.end) }));
  const arrangeFields = (order: typeof asIs) => ({ ...body, text: arrangeInline(text, body, entry.fields, order, { newline, mark: '%' }) });

  if (change.action === 'removeField') {
    if (index < 0) throw new Refusal('not-found', name);
    fields.splice(index, 1);
    return arrangeFields(asIs.toSpliced(index, 1));
  }

  if (change.raw) checkRaw(name, change.value);
  else checkText(name, change.value);
  const value = withNewline(change.value, newline);

  if (index >= 0) {
    const field = entry.fields[index];
    if ((change.raw ? field.raw : field.text) === value) return null;
    const raw = change.raw ? value : formatLike(field.raw, value, file);
    fields[index].raw = unixLines(raw);
    return { start: field.valueStart, end: field.end, text: raw };
  }

  if (typeof change.field === 'number') throw new Refusal('not-found', name);
  checkFieldName(name);
  const sample = entry.fields.findLast((field) => /^["{]/.test(field.raw))?.raw ?? '{';
  const raw = change.raw ? value : formatLike(sample, value, file);
  fields.push({ name, raw: unixLines(raw) });
  const added = formatName(name, entry.fields, text) + raw;
  if (entry.fields.length > 0) return arrangeFields([...asIs, { from: -1, text: added }]);

  const rest = text.slice(body.start, body.end);
  const comma = text[body.start - 1] === ',' ? '' : ',';
  return { ...body, text: `${comma}${newline}  ${added}${isBlank(rest) ? newline : `,${rest}`}` };
}

/** Makes one edit, which also changes the model, and checks that nothing else has changed. */
function editChecked(source: string, makeEdit: (doc: Doc, model: Model) => TextEdit | null): EditResult {
  return attempt(() => {
    const { text, newline, close } = openText(source);
    const doc: Doc = { text, newline, file: scanBibtex(text) };
    const model = modelOf(doc);
    const edit = makeEdit(doc, model);
    if (!edit) return source;

    const result = applyEdits(text, [edit]);
    const found = modelOf({ text: result, file: scanBibtex(result) });
    if (found.tooLate > model.tooLate) throw new Refusal('string-order');
    if (JSON.stringify([found.entries, found.others]) !== JSON.stringify([model.entries, model.others])) throw new Refusal('check-failed');
    return close(result);
  });
}

/** Changes one thing in a BibTeX text. All other entries, comments and definitions stay as they are, byte for byte. */
export function editBibtex(source: string, change: BibChange): EditResult {
  return editChecked(source, (doc, model) => {
    if (change.action === 'add') return addEntry(doc, model, change.entry, change.at ?? doc.file.entries.length);
    if (change.action === 'setField' || change.action === 'removeField') return changeField(doc, model, change);
    return changeEntry(doc, model, change);
  });
}

/** Removes any number of entries in one go. */
export function removeBibtexEntries(source: string, targets: BibTarget[]): EditResult {
  return editChecked(source, (doc, model) => {
    const removed = new Set(targets.map((target) => findEntry(doc.file, target)));
    if (removed.size === 0) return null;
    model.entries = model.entries.filter((_, i) => !removed.has(i));
    return keepEntries(doc, doc.file.entries.map((_, i) => i).filter((i) => !removed.has(i)));
  });
}
