import { z } from 'zod';
import { parseColor } from '../site/lib/theme/color.ts';
import { closest } from './closest.ts';
import { isShared } from './config.ts';
import { fieldMeta, unwrap, walkFields, type Path } from './fields.ts';
import type { Issue, Report } from './issue.ts';
import type { TomlFile } from './toml.ts';

/** Names from HTML and other templates */
const SAME: Record<string, string> = { href: 'url', link: 'url', text: 'label' };
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Dates are shown as they are written, so only impossible ones and numbers without a year count as unclear. */
export function isClearDate(value: string | number): boolean {
  const text = String(value);
  if (!/\d/.test(text)) return true;
  if (!/(?<!\d)(19|20)\d{2}(?!\d)/.test(text)) return false;

  const [, month, day] = text.match(/^\s*\d{4}[-/.](\d{1,2})(?:[-/.](\d{1,2}))?\s*$/) ?? [];
  if (!month) return true;
  return Number(month) >= 1 && Number(month) <= 12 && (!day || (Number(day) >= 1 && Number(day) <= MONTH_DAYS[Number(month) - 1]));
}

export const isEmail = (value: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@.,;]+$/.test(value.trim());

const isBlock = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
const isListOfBlocks = (value: unknown): value is object[] => Array.isArray(value) && value.length > 0 && value.every(isBlock);

function schemaAt(schema: z.ZodType, path: Path): z.ZodType {
  return path.reduce<z.ZodType>((current, part) => {
    const inner = unwrap(current);
    if (inner instanceof z.ZodArray) return inner.element as z.ZodType;
    if (inner instanceof z.ZodObject) return inner.shape[part] as z.ZodType;
    if (inner instanceof z.ZodRecord) return inner.valueType as z.ZodType;
    return inner;
  }, schema);
}

const valueAt = (data: unknown, path: Path) => path.reduce<unknown>((value, part) => (value as Record<string | number, unknown> | undefined)?.[part], data);

/** Compares a TOML file with its schema. */
export function checkFields(schema: z.ZodObject, file: string, toml: TomlFile, report: Report) {
  const told = new Set<string>();
  const add: Add = (code, path, params = {}) => {
    // Once is enough for a field that every item of a list has
    const field = path.filter((part) => typeof part === 'string').join('.');
    if (code === 'unknown-field' && told.has(field)) return;
    told.add(field);
    report(code, { file, path, line: toml.lineOf(path), params });
  };
  const result = schema.safeParse(toml.data);
  // A translation can leave out what the original has
  const isLeftOut = (path: Path) => !file.startsWith('content/') && path.every((part) => typeof part === 'string') && valueAt(toml.data, path) === false;

  for (const issue of result.error?.issues ?? []) {
    const path = issue.path as Path;
    if (isLeftOut(path)) continue;
    if (issue.code === 'unrecognized_keys') {
      const values = valueAt(toml.data, path) as Record<string, unknown>;
      // Whoever adds a field of the page at the end of the file adds it to the last block
      const isOfPage = (key: string) =>
        path.length > 0 && Object.hasOwn(schema.shape, key) && !Object.hasOwn(toml.data, key) && (schema.shape[key] as z.ZodType).safeParse(values[key]).success;
      for (const key of issue.keys.filter(isOfPage)) add('misplaced-field', [...path, key]);
      reportUnknown(schemaAt(schema, path) as z.ZodObject, path, issue.keys.filter((key) => !isOfPage(key)), values, add);
    } else if (!schemaAt(schema, path)) {
      // [social] takes any name, but only with text
      add('unknown-field', path);
    } else {
      reportWrong(unwrap(schemaAt(schema, path)), path, valueAt(toml.data, path), toml.data, add);
    }
  }

  for (const { path, value, meta } of walkFields(schema, toml.data)) {
    if (value === '' || value === undefined) continue;
    if (meta?.movedTo) add('moved-field', path, { place: meta.movedTo });
    else if (meta?.control === 'email' && typeof value === 'string' && !isEmail(value)) add('email', path, { value });
    else if (meta?.control === 'color' && typeof value === 'string' && !parseColor(value)) add('color', path, { value });
    else if (meta?.control === 'date' && (typeof value === 'string' || typeof value === 'number') && !isClearDate(value)) add('date', path, { value });
    else if (meta?.percent && typeof value === 'number' && (value < meta.percent[0] || value > meta.percent[1])) add('percent', path, { value, min: meta.percent[0], max: meta.percent[1] });
  }
}

/** Were in [author] in 1.0. */
const contactFields = ['email', 'location', 'location_url', 'location_details'];

type Add = (code: Issue['code'], path: Path, params?: Issue['params']) => void;

function reportUnknown(schema: z.ZodObject, path: Path, keys: string[], values: Record<string, unknown>, add: Add) {
  const known = unwrap(schema) as z.ZodObject;
  const names = Object.keys(known.shape);
  const missing = names.filter((name) => !Object.hasOwn(values, name));
  /** The list that the blocks could be meant for. What stands in them has to fit, because people also keep lists of their own. */
  const listFor = (blocks: object[]) => missing.find((name) => {
    const list = unwrap(known.shape[name] as z.ZodType);
    if (!(list instanceof z.ZodArray)) return false;
    const block = unwrap(list.element as z.ZodType);
    return block instanceof z.ZodObject && blocks.some((values) => Object.keys(values).length > 1 && block.safeParse(values).success);
  });

  for (const key of keys) {
    const value = values[key];
    const expected = isListOfBlocks(value) && listFor(value);
    const free = missing.filter((name) => !fieldMeta(known.shape[name] as z.ZodType)?.movedTo);
    const suggestion = free.includes(SAME[key]) ? SAME[key] : closest(key, free);
    if (path[0] === 'author' && contactFields.includes(key)) add('moved-field', [...path, key], { place: '[social]' });
    else if (!isShared(path) && isShared([...path, key])) add('default-only', [...path, key]);
    else if (expected) add('list-name', [...path, key], { found: key, expected });
    else if (suggestion) add('misspelt-field', [...path, key], { suggestion });
    else add('unknown-field', [...path, key]);
  }
}

function reportWrong(schema: z.ZodType, path: Path, value: unknown, data: unknown, add: Add) {
  const name = String(path.findLast((part) => typeof part === 'string'));
  const isList = schema instanceof z.ZodArray;
  const holdsBlocks = isList && unwrap(schema.element as z.ZodType) instanceof z.ZodObject;

  if (value === undefined) {
    if (holdsBlocks && Object.values(valueAt(data, path.slice(0, -1)) as object).some(isListOfBlocks)) return;
    if (schema instanceof z.ZodObject || holdsBlocks) add('missing-block', path, { block: holdsBlocks ? `[[${name}]]` : `[${name}]` });
    else add('missing-field', path);
  } else if (schema instanceof z.ZodObject || schema instanceof z.ZodRecord) {
    if (typeof path.at(-1) === 'number') add('expects-blocks', path.slice(0, -1), { name });
    else add('expects-table', path, { name: path.filter((part) => typeof part === 'string').join('.') });
  } else if (isList) {
    add(holdsBlocks ? 'expects-blocks' : 'expects-list', path, { name });
  } else if ((schema instanceof z.ZodBoolean || schema instanceof z.ZodNumber) && typeof value === 'object') {
    add('expects-one-value', path);
  } else if (schema instanceof z.ZodBoolean) {
    add('expects-switch', path);
  } else if (schema instanceof z.ZodNumber) {
    add('expects-number', path, { example: name === 'avatar_size' ? 80 : 5 });
  } else if (schema instanceof z.ZodEnum && typeof value === 'string') {
    const allowed = schema.options.map((option) => `"${option}"`).join(', ');
    add(name === 'type' && path[0] === 'sections' ? 'section-type' : 'unknown-value', path, { value, allowed });
  } else if (schema instanceof z.ZodUnion && Array.isArray(value) && value.every((part) => typeof part === 'string')) {
    add('expects-one-text', path);
  } else if (!(schema instanceof z.ZodLiteral)) {
    // Literals are page types, which are checked together with the menu
    add('expects-text', path);
  }
}
