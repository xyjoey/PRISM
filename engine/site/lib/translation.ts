// What is missing or empty in a translation is not translated yet, so the main language stands in for it. This one rule is
// for files and for the fields in them. Runs in Node as it is, for the check and the Builder.
import { parse } from 'smol-toml';

type Table = Record<string, unknown>;

/** Lists of choices, where none of them is a choice, too */
const CHOICES = ['filters'];

const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);

/** Whether nothing is written here: no words, no entry of a list, and no field of a table. */
export function isBlank(value: unknown): boolean {
  if (typeof value === 'string') return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  return isTable(value) ? Object.values(value).every(isBlank) : value === undefined;
}

/** Whether nothing is written in a file, apart from comments in TOML. */
export function isBlankFile(name: string, text: string): boolean {
  if (!text.trim() || !name.endsWith('.toml')) return !text.trim();
  try {
    return isBlank(parse(text));
  } catch {
    return false;
  }
}

export const isTranslated = (field: string, value: unknown) => !isBlank(value) || (CHOICES.includes(field) && value !== undefined);

/** The fields of a translation, with those of the original where it says nothing. */
export function withOriginal<Data extends object>(original: Data, translation: Partial<Data>): Data {
  const fields = Object.entries(translation).filter(([name, value]) => isTranslated(name, value) || !Object.hasOwn(original, name)).map(([name, value]) => {
    const theirs = (original as Table)[name];
    return [name, isTable(value) && isTable(theirs) ? withOriginal(theirs, value) : value];
  });
  return { ...original, ...Object.fromEntries(fields) };
}
