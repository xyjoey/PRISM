import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { parse, TomlDate } from 'smol-toml';
import type { Origins } from '../../engine/edit/origins.ts';
import { editToml, rewriteToml } from '../../engine/edit/toml.ts';
import { copy, fuzz, plain, step, type Step } from './random.ts';
import { tomlFile, type TomlFile } from './toml-random.ts';

type Data = Record<string, unknown>;

const isList = (value: unknown): value is Data[] => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'object' && !Array.isArray(item) && !(item instanceof Date));
const isTable = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);

const NEW_VALUES: ((text: string) => unknown)[] = [
  (text) => text,
  (text) => `${text}\nsecond line`,
  () => false,
  () => 7,
  () => 2.5,
  (text) => ['one', text],
  () => [],
  (text) => [{ label: text, url: '/x' }, { label: 'B' }],
  (text) => ({ a: 1, b: text }),
  () => ({}),
  () => new TomlDate('2026-01-02'),
];

/** Changes one random place in a table, in one of the ways the Builder does. */
function changeTable(table: Data, { kind, at, to, text }: Step): void {
  const keys = Object.keys(table);
  const key = keys[at % Math.max(keys.length, 1)];
  const value = table[key];
  if (keys.length === 0 || kind % 5 === 0) {
    table[['added', 'title', 'more words', '标题'][at % 4]] = NEW_VALUES[to % NEW_VALUES.length](text);
  } else if (kind % 5 === 1) {
    delete table[key];
  } else if (isTable(value) && to % 4 > 0) {
    changeTable(value, { kind: Math.floor(kind / 5), at: Math.floor(at / 7), to: Math.floor(to / 4), text });
  } else if (Array.isArray(value) && value.length > 0 && to % 5 > 0) {
    const item = value[at % value.length];
    if (to % 5 === 1) value.splice(at % value.length, 1);
    else if (to % 5 === 2) value.push(isTable(item) ? copy(item) : text);
    else if (to % 5 === 3) value.unshift(value.pop());
    else if (isTable(item)) changeTable(item, { kind: Math.floor(kind / 5), at: Math.floor(at / 7), to: Math.floor(to / 5), text });
    else value[at % value.length] = text;
  } else {
    table[key] = NEW_VALUES[to % NEW_VALUES.length](text);
  }
}

/** Adds, removes, moves or changes one entry. Returns where the entries come from; a changed one is marked. */
function changeList(list: Data[], from: number[], touched: Set<number>, action: Step): void {
  const at = action.at % Math.max(list.length, 1);
  const to = action.to % (list.length + 1);
  if (list.length === 0 || action.kind % 4 === 0) {
    list.splice(to, 0, { title: action.text, date: '2026' });
    from.splice(to, 0, -1);
  } else if (action.kind % 4 === 1) {
    list.splice(at, 1);
    from.splice(at, 1);
  } else if (action.kind % 4 === 2) {
    list.splice(action.to % list.length, 0, ...list.splice(at, 1));
    from.splice(action.to % from.length, 0, ...from.splice(at, 1));
  } else {
    if (from[at] >= 0) touched.add(from[at]);
    changeTable(list[at], { ...action, kind: Math.floor(action.kind / 4) });
  }
}

function changeFile(file: TomlFile, data: Data, steps: Step[]) {
  const next = copy(data);
  const origins: Origins = {};
  const touched = new Map<string, Set<number>>();

  for (const action of steps) {
    const names = Object.keys(file.blocks).filter((name) => isList(next[name]));
    const name = names[action.to % Math.max(names.length, 1)];
    if (name !== undefined && action.kind % 3 > 0) {
      const list = next[name] as Data[];
      origins[name] ??= list.map((_, i) => i);
      if (!touched.has(name)) touched.set(name, new Set());
      changeList(list, origins[name], touched.get(name)!, { ...action, kind: Math.floor(action.kind / 3) });
    } else {
      const others = Object.fromEntries(Object.entries(next).filter(([key]) => !(key in file.blocks)));
      changeTable(others, { ...action, kind: Math.floor(action.kind / 3) });
      for (const key of Object.keys(next)) if (!(key in file.blocks) && !(key in others)) delete next[key];
      Object.assign(next, others);
    }
  }
  return { next, origins, touched };
}

describe('random TOML files', () => {
  test('are not touched when nothing changes', () => {
    fc.assert(fc.property(tomlFile, ({ text }) => {
      const result = editToml(text, copy(parse(text.replace(/^\uFEFF/, ''))));
      assert.deepEqual(result, { ok: true, text });
    }), fuzz(300));
  });

  test('hold the wanted data after random changes, and keep everything else', () => {
    fc.assert(fc.property(tomlFile, fc.array(step, { minLength: 1, maxLength: 4 }), fc.boolean(), (file, steps, withOrigins) => {
      const data = parse(file.text.replace(/^\uFEFF/, ''));
      const { next, origins, touched } = changeFile(file, data, steps);
      const result = editToml(file.text, next, withOrigins ? origins : undefined);
      assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
      assert.deepEqual(plain(parse(result.text.replace(/^\uFEFF/, ''))), plain(next));

      assert.equal(result.text.startsWith('\uFEFF'), file.text.startsWith('\uFEFF'));
      if (file.text.includes('\r\n')) assert.doesNotMatch(result.text, /[^\r]\n/);
      else assert.doesNotMatch(result.text, /\r/);
      for (const note of file.notes) assert.equal(result.text.split(note).length, 2, `lost: ${note}`);

      if (withOrigins && result.text !== file.text) {
        for (const [name, from] of Object.entries(origins)) {
          let position = 0;
          for (const index of from) {
            if (index < 0 || touched.get(name)!.has(index)) continue;
            const block = file.blocks[name][index].trimEnd();
            position = result.text.indexOf(block, position);
            assert.ok(position >= 0, `entry ${index} of ${name} was changed or misplaced`);
            position += block.length;
          }
        }
      }

      const back = editToml(result.text, data);
      assert.ok(back.ok, `refused the way back: ${JSON.stringify(back)}`);
      assert.deepEqual(plain(parse(back.text.replace(/^\uFEFF/, ''))), plain(data));
    }), fuzz(700));
  });

  test('can always be written anew', () => {
    fc.assert(fc.property(tomlFile, ({ text }) => {
      const data = parse(text.replace(/^\uFEFF/, ''));
      const result = rewriteToml(data);
      assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
      assert.deepEqual(plain(parse(result.text)), plain(data));
    }), fuzz(200));
  });
});
