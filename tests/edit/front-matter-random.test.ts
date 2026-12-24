import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { editFrontMatter, readFrontMatter } from '../../engine/edit/front-matter.ts';
import { linkList, postFile } from './front-matter-random.ts';
import { fuzz, pick, step, type Step } from './random.ts';

type Data = Record<string, unknown>;

function dataOf(source: string): Data {
  const result = readFrontMatter(source);
  assert.ok(result.ok, JSON.stringify(result));
  return result.data;
}

const isTable = (value: unknown): value is Data => typeof value === 'object' && value !== null && !Array.isArray(value);

const NEW_VALUES: ((text: string) => unknown)[] = [
  (text) => text,
  (text) => text,
  (text) => `${text}\nsecond line`,
  () => 'yes',
  () => true,
  () => 12,
  () => null,
  () => [],
  (text) => ['one', text],
  (text) => ({ src: text, alt: 'x' }),
  (text) => [{ label: text, url: '/x' }],
];

function change(table: Data, { kind, at, to, text }: Step): string {
  const names = Object.keys(table);
  const name = names[at % Math.max(names.length, 1)];
  const value = table[name];
  if (names.length === 0 || kind % 5 === 0) {
    const added = pick(['added', 'title', 'two words', '标签'], at);
    table[added] = pick(NEW_VALUES, to)(text);
    return added;
  }
  if (kind % 5 === 1) delete table[name];
  else if (isTable(value) && to % 3 > 0) change(value, { kind: Math.floor(kind / 5), at: Math.floor(at / 7), to: Math.floor(to / 3), text });
  else if (Array.isArray(value) && value.length > 0 && to % 5 > 0) {
    const item = value[at % value.length];
    if (to % 5 === 1) value.splice(at % value.length, 1);
    else if (to % 5 === 2) value.push(text);
    else if (to % 5 === 3) value.unshift(value.pop());
    else if (isTable(item)) change(item, { kind: Math.floor(kind / 5), at: Math.floor(at / 7), to: Math.floor(to / 5), text });
    else value[at % value.length] = text;
  } else table[name] = pick(NEW_VALUES, to)(text);
  return name;
}

describe('random posts', () => {
  test('are not touched when nothing changes', () => {
    fc.assert(fc.property(postFile, ({ text, body }) => {
      assert.deepEqual(editFrontMatter(text, structuredClone(dataOf(text))), { ok: true, text });
      const read = readFrontMatter(text);
      assert.equal(read.ok && read.body, body);
    }), fuzz(200));
  });

  test('hold the wanted settings after random changes, and keep everything else', () => {
    fc.assert(fc.property(postFile, fc.array(step, { minLength: 1, maxLength: 3 }), (file, steps) => {
      const data = dataOf(file.text);
      const next = structuredClone(data);
      const changed = new Set(steps.map((action) => change(next, action)));
      const result = editFrontMatter(file.text, next);
      assert.ok(result.ok, `refused: ${JSON.stringify(result)} for ${JSON.stringify(next)}`);
      assert.deepEqual(dataOf(result.text), next);

      assert.ok(result.text.endsWith(file.body), 'the text below the settings changed');
      assert.equal(result.text.startsWith('\uFEFF'), file.text.startsWith('\uFEFF'));
      if (file.text.includes('\r\n')) assert.doesNotMatch(result.text, /[^\r]\n/);
      for (const note of file.notes) assert.equal(result.text.split(note).length, 2, `lost: ${note}`);
      for (const [name, line] of Object.entries(file.lines)) if (!changed.has(name)) assert.ok(result.text.includes(line), `changed: ${line}`);

      const back = editFrontMatter(result.text, data);
      assert.ok(back.ok, `refused the way back: ${JSON.stringify(back)}`);
      assert.deepEqual(dataOf(back.text), data);
    }), fuzz(500));
  });

  test('keep the comments with their list items', () => {
    const notesOf = (text: string, i: number) => text.split(/\r?\n/).flatMap((line) => new RegExp(`# (above|behind|below) ${i}$`).exec(line)?.[0] ?? []);
    const plan = fc.record({ order: fc.shuffledSubarray([0, 1, 2, 3, 4]), changed: fc.nat(9), added: fc.nat(9) });

    fc.assert(fc.property(linkList, plan, (text, { order, changed, added }) => {
      const data = dataOf(text);
      const links = data.links as (Data | string)[];
      const kept = order.filter((i) => i < links.length);
      const list = kept.map((i) => (i === changed && isTable(links[i]) ? { ...links[i], url: '/new' } : links[i]));
      if (added <= list.length) list.splice(added, 0, { name: 'Added', to: '/added' });

      const result = editFrontMatter(text, { ...data, links: list });
      assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
      assert.deepEqual(dataOf(result.text), { ...data, links: list });
      if (list.length === 0) return;
      for (const i of kept) assert.deepEqual(notesOf(result.text, i), notesOf(text, i), `comments of item ${i}`);
      assert.equal(result.text.split('# next').length, 2);
      assert.equal(result.text.split('# not a comment').length - 1, list.filter((item) => typeof item === 'string').length);
    }), fuzz(300));
  });
});
