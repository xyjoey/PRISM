import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { editBibtex, type BibChange } from '../../engine/edit/bibtex.ts';
import { scanBibtex } from '../../engine/edit/bibtex-scan.ts';
import { bibCase } from './bibtex-random.ts';
import { fuzz, pick, step, type Step } from './random.ts';

const data = (text: string) => scanBibtex(text).entries.map(({ type, key, fields }) => ({ type, key, fields: fields.map(({ name, raw }) => [name, raw.replaceAll('\r\n', '\n')]) }));

const VALUES = ['New {Title}', 'M{\\"u}ller', '中文', 'say "hi"', '2021', 'apr', '', 'a\nb', '50% off', '# x', '@misc{y,}'];

function changeFor(text: string, { kind, at, to }: Step, serial: number): BibChange {
  const { entries } = scanBibtex(text);
  if (entries.length === 0 || kind % 7 === 0) {
    return { action: 'add', entry: { type: 'article', key: `new${serial}`, fields: { title: pick(VALUES, at), year: '2026' } }, at: to % (entries.length + 1) };
  }
  const entry = at % entries.length;
  const { fields } = entries[entry];
  if (kind % 7 === 1) return { action: 'remove', entry };
  if (kind % 7 === 2) return { action: 'move', entry, to: to % entries.length };
  if (kind % 7 === 3) return { action: 'setKey', entry, key: `renamed${serial}` };
  if (kind % 7 === 4) return { action: 'setType', entry, type: 'inproceedings' };
  if (kind % 7 === 5 && fields.length > 0) return { action: 'removeField', entry, field: to % fields.length };
  const unused = `field${serial}`;
  return { action: 'setField', entry, field: to % 3 === 0 || fields.length === 0 ? unused : to % fields.length, value: pick(VALUES, kind) };
}

/** What the file should hold after the change, worked out from the data alone. */
function apply(entries: ReturnType<typeof data>, change: BibChange): ReturnType<typeof data> {
  const next = structuredClone(entries);
  if (change.action === 'add') {
    next.splice(change.at ?? next.length, 0, { type: change.entry.type, key: change.entry.key, fields: Object.entries(change.entry.fields).map(([name, value]) => [name, `{${value}}`]) });
    return next;
  }
  const index = change.entry as number;
  const entry = next[index];
  if (change.action === 'remove') next.splice(index, 1);
  if (change.action === 'move') next.splice(change.to, 0, ...next.splice(index, 1));
  if (change.action === 'setKey') entry.key = change.key;
  if (change.action === 'setType') entry.type = change.type;
  if (change.action === 'removeField') entry.fields.splice(change.field as number, 1);
  return next;
}

const inner = (raw: string) => (/^[{"]/.test(raw) ? raw.slice(1, -1) : raw);

describe('random BibTeX files', () => {
  test('are read with the right positions', () => {
    fc.assert(fc.property(bibCase, ({ text, entries }) => {
      const found = scanBibtex(text).entries;
      assert.deepEqual(found.map((entry) => entry.key), entries.map((entry) => entry.key));
      found.forEach((entry, i) => {
        assert.ok(entries[i].text.endsWith(text.slice(entry.start, entry.end)));
        for (const field of entry.fields) assert.equal(text.slice(field.valueStart, field.end), field.raw);
      });
    }), fuzz(300));
  });

  test('change only where they are meant to', () => {
    fc.assert(fc.property(bibCase, fc.array(step, { minLength: 1, maxLength: 3 }), (file, steps) => {
      let { text } = file;
      const untouched = new Set(file.entries.map((entry) => entry.text));

      steps.forEach((action, serial) => {
        const change = changeFor(text, action, serial);
        const before = scanBibtex(text);
        const result = editBibtex(text, change);
        if (!result.ok) {
          assert.equal(result.reason, 'string-order', JSON.stringify(result));
          return;
        }

        if (change.action !== 'add' && change.action !== 'move') {
          const { start, end } = before.entries[change.entry as number];
          if (change.action !== 'remove') {
            assert.ok(result.text.startsWith(text.slice(0, start)) && result.text.endsWith(text.slice(end)), 'changed outside the entry');
          }
          for (const entry of untouched) if (entry.endsWith(text.slice(start, end))) untouched.delete(entry);
        }
        const wanted = apply(data(text), change);
        const found = data(result.text);
        if (change.action === 'setField') {
          const { fields } = found[change.entry as number];
          const place = typeof change.field === 'number' ? change.field : fields.length - 1;
          assert.equal(inner(fields[place][1]), change.value);
          wanted[change.entry as number].fields[place] = fields[place];
        }
        assert.deepEqual(found, wanted);
        if (text.includes('\r\n')) assert.doesNotMatch(result.text, /[^\r]\n/);
        text = result.text;
      });

      assert.equal(text.startsWith('\uFEFF'), file.text.startsWith('\uFEFF'));
      for (const entry of untouched) assert.ok(text.includes(entry.replace(/^%.*\r?\n/, '')), `changed: ${entry}`);
      for (const part of file.others) assert.ok(text.includes(part), `lost: ${part}`);
    }), fuzz(700));
  });

  test('return to the original data', () => {
    fc.assert(fc.property(bibCase, step, ({ text }, action) => {
      const change = changeFor(text, action, 0);
      const result = editBibtex(text, change);
      if (!result.ok) return;

      const old = change.action === 'add' ? null : scanBibtex(text).entries[change.entry as number];
      const back = ((): BibChange | null => {
        if (change.action === 'add') return { action: 'remove', entry: change.at! };
        if (change.action === 'move') return { action: 'move', entry: change.to, to: change.entry as number };
        if (change.action === 'setKey') return { action: 'setKey', entry: change.entry, key: old!.key };
        if (change.action === 'setType') return { action: 'setType', entry: change.entry, type: old!.type };
        if (change.action !== 'setField') return null;
        if (typeof change.field === 'string') return { action: 'removeField', entry: change.entry, field: change.field };
        return { action: 'setField', entry: change.entry, field: change.field, value: old!.fields[change.field].raw, raw: true };
      })();
      if (!back) return;

      const returned = editBibtex(result.text, back);
      if (!returned.ok && returned.reason === 'duplicate-key') return;
      assert.ok(returned.ok, JSON.stringify(returned));
      assert.deepEqual(data(returned.text), data(text));
      if (change.action === 'setKey' || change.action === 'setType' || back.action === 'setField') assert.equal(returned.text, text);
    }), fuzz(500));
  });
});
