import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { editBibtex, type BibChange } from '../../engine/edit/bibtex.ts';
import { scanBibtex } from '../../engine/edit/bibtex-scan.ts';

const PAPERS = `% Exported from Zotero

@string{acm = "ACM Press"}

% best paper
@article{liu2024,
  title     = {Deep {GPU} Learning}, % short
  author    = {Liu, Jiale and M{\\"u}ller, J.},
  % note    = {old},
  year      = 2024,
  publisher = acm # ", New York"
}

@misc(smith, title="On ) braces", month=mar)

@comment{jabref-meta: x}

@book{liu2024,
\ttitle = {Same key},
}
`;

function edited(source: string, change: BibChange): string {
  const result = editBibtex(source, change);
  assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
  return result.text;
}

const refusal = (source: string, change: BibChange) => {
  const result = editBibtex(source, change);
  return result.ok ? 'not refused' : result.reason;
};

describe('reading BibTeX', () => {
  test('finds entries, definitions and comments', () => {
    const { entries, parts } = scanBibtex(PAPERS);
    assert.deepEqual(entries.map(({ type, key }) => `${type} ${key}`), ['article liu2024', 'misc smith', 'book liu2024']);
    assert.deepEqual(entries[0].fields.map(({ name, raw, text }) => [name, raw, text]), [
      ['title', '{Deep {GPU} Learning}', 'Deep {GPU} Learning'],
      ['author', '{Liu, Jiale and M{\\"u}ller, J.}', 'Liu, Jiale and M{\\"u}ller, J.'],
      ['year', '2024', '2024'],
      ['publisher', 'acm # ", New York"', null],
    ]);
    assert.deepEqual(parts.map(({ kind, line, name }) => [kind, line, name]), [['string', 3, 'acm'], ['comment', 16, undefined]]);
  });

  test('names the line and the problem of an entry that cannot be read, and goes on after it', () => {
    const { entries, parts } = scanBibtex('@misc{a, x = {1}}\n\n@article{b,\n  title = {Open,\n  year = {2020}\n}\n\n@misc{c, x = {1}}\n@misc{d x = {1}}\n');
    assert.deepEqual(entries.map((entry) => entry.key), ['a', 'c']);
    assert.deepEqual(parts.map(({ kind, line, problem }) => [kind, line, problem]), [
      ['unreadable', 3, 'the entry is not closed'],
      ['unreadable', 9, 'there is no comma after the key'],
    ]);
  });

  test('reports a missing comma but still finds the fields after it', () => {
    const [entry] = scanBibtex('@misc{a,\n  title = {T}\n  year = {2020}\n}').entries;
    assert.equal(entry.missingComma, true);
    assert.deepEqual(entry.fields.map((field) => field.name), ['title', 'year']);
  });

  test('skips entries behind a % and mail addresses in plain text', () => {
    const { entries, parts } = scanBibtex('% @misc{gone, x = {1}}\nmail me@home.org\n@misc{a, x = {50% off}} @misc{b, x = "a@b.c {"} "}\n@misc{, x = 1}\n@misc{ x = 1}');
    assert.deepEqual(entries.map((entry) => entry.key), ['a', 'b', '', '']);
    assert.deepEqual(parts, []);
  });
});

describe('fields', () => {
  test('a changed value keeps its braces, quotes or bare form', () => {
    assert.equal(edited(PAPERS, { action: 'setField', entry: 0, field: 'TITLE', value: 'New' }), PAPERS.replace('Deep {GPU} Learning', 'New'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 0, field: 'year', value: '2025' }), PAPERS.replace('= 2024', '= 2025'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 0, field: 'year', value: 'to appear' }), PAPERS.replace('= 2024', '= {to appear}'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 'smith', field: 'title', value: 'A' }), PAPERS.replace('On ) braces', 'A'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 'smith', field: 'title', value: 'a "b"' }), PAPERS.replace('"On ) braces"', '{a "b"}'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 'smith', field: 'month', value: 'apr' }), PAPERS.replace('month=mar', 'month=apr'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 'smith', field: 'month', value: 'April' }), PAPERS.replace('month=mar', 'month={April}'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 0, field: 'publisher', value: 'acm', raw: true }), PAPERS.replace('acm # ", New York"', 'acm'));
  });

  test('a new field follows the layout of the entry', () => {
    assert.equal(edited(PAPERS, { action: 'setField', entry: 0, field: 'doi', value: '10.1/x' }), PAPERS.replace('", New York"\n', '", New York",\n  doi       = {10.1/x}\n'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 1, field: 'doi', value: 'x' }), PAPERS.replace('month=mar)', 'month=mar, doi="x")'));
    assert.equal(edited(PAPERS, { action: 'setField', entry: 2, field: 'doi', value: 'x' }), PAPERS.replace('{Same key},\n', '{Same key},\n\tdoi = {x},\n'));
    assert.equal(edited('@misc{a}\n', { action: 'setField', entry: 0, field: 'doi', value: 'x' }), '@misc{a,\n  doi = {x}\n}\n');
  });

  test('a removed field takes its line along, but not the comment above it', () => {
    assert.equal(edited(PAPERS, { action: 'removeField', entry: 0, field: 'title' }), PAPERS.replace('  title     = {Deep {GPU} Learning}, % short\n', ''));
    assert.equal(edited(PAPERS, { action: 'removeField', entry: 0, field: 'year' }), PAPERS.replace('  year      = 2024,\n', ''));
    assert.equal(edited(PAPERS, { action: 'removeField', entry: 0, field: 'publisher' }), PAPERS.replace('2024,\n  publisher = acm # ", New York"', '2024'));
    assert.equal(edited(PAPERS, { action: 'removeField', entry: 1, field: 'title' }), PAPERS.replace('title="On ) braces", ', ''));
  });

  test('a field that appears twice is found by position only', () => {
    const source = '@misc{a, note = {1}, Note = {2}}\n';
    assert.equal(refusal(source, { action: 'setField', entry: 0, field: 'note', value: '3' }), 'ambiguous');
    assert.equal(edited(source, { action: 'setField', entry: 0, field: 1, value: '3' }), '@misc{a, note = {1}, Note = {3}}\n');
    assert.equal(edited(source, { action: 'removeField', entry: 0, field: 0 }), '@misc{a, Note = {2}}\n');
  });

  test('values with braces that do not match are refused', () => {
    for (const value of ['{', '}', '}{', 'a \\{ b', 'ends with \\']) {
      assert.equal(refusal(PAPERS, { action: 'setField', entry: 0, field: 'title', value }), 'unbalanced-value', value);
    }
    for (const value of ['{a}, b = {c}', 'a #', '"a', '']) {
      assert.equal(refusal(PAPERS, { action: 'setField', entry: 0, field: 'title', value, raw: true }), 'unbalanced-value', value);
    }
    assert.equal(refusal(PAPERS, { action: 'setField', entry: 0, field: 'a b', value: 'x' }), 'invalid-name');
    assert.equal(refusal(PAPERS, { action: 'removeField', entry: 0, field: 'doi' }), 'not-found');
  });
});

describe('entries', () => {
  test('a new entry looks like the others and stands where it is wanted', () => {
    const entry = { type: 'online', key: 'new', fields: { title: 'A', year: '2026' } };
    assert.equal(edited(PAPERS, { action: 'add', entry }), `${PAPERS}\n@online{new,\n\ttitle = {A},\n\tyear = {2026},\n}\n`);
    assert.equal(edited(PAPERS, { action: 'add', entry, at: 0 }), PAPERS.replace('% best', '@online{new,\n\ttitle = {A},\n\tyear = {2026},\n}\n\n% best'));
    assert.equal(edited('', { action: 'add', entry }), '@online{new,\n  title = {A},\n  year = {2026}\n}\n');
    assert.equal(edited('% Mine', { action: 'add', entry }), '% Mine\n\n@online{new,\n  title = {A},\n  year = {2026}\n}');
    assert.equal(edited('% Mine\r\n', { action: 'add', entry }), '% Mine\r\n\r\n@online{new,\r\n  title = {A},\r\n  year = {2026}\r\n}\r\n');
  });

  test('a removed entry leaves the comments above it, which can be a heading', () => {
    const [first] = scanBibtex(PAPERS).entries;
    assert.equal(edited(PAPERS, { action: 'remove', entry: 0 }), PAPERS.replace(`${PAPERS.slice(first.start, first.end)}\n\n`, ''));
    const headed = '@misc{a, x = {1}}\n\n%% ---- Books ----\n@book{b, x = {1}} % mine\n\n@book{c, x = {1}}\n';
    assert.equal(edited(headed, { action: 'remove', entry: 'b' }), headed.replace('@book{b, x = {1}} % mine\n\n', ''));
    assert.equal(edited('@misc{a} @misc{b}\n', { action: 'remove', entry: 'a' }), '@misc{b}\n');
  });

  test('a paper that is switched off with % stays where it is', () => {
    const [first, off, last] = ['@misc{a, x = {1}}\n', '% @misc{off,\n%   x = {2}\n% }\n', '@misc{b, x = {3}}\n'];
    assert.equal(edited(first + off + last, { action: 'remove', entry: 'b' }), first + off);
    assert.equal(edited(first + off + last, { action: 'remove', entry: 'a' }), off + last);
  });

  test('a note in brackets moves with the paper below it', () => {
    const [first, note, last] = ['@misc{a, x = {1}}\n', '% [1] accepted, wait for the DOI\n%\n', '@misc{b, x = {3}}\n'];
    assert.equal(edited(first + note + last, { action: 'move', entry: 'b', to: 0 }), note + last + first);
  });

  test('a moved entry keeps its text', () => {
    const text = edited(PAPERS, { action: 'move', entry: 0, to: 1 });
    const [first] = scanBibtex(PAPERS).entries;
    const block = `% best paper\n${PAPERS.slice(first.start, first.end)}\n\n`;
    assert.equal(text, PAPERS.replace(block, '').replace('month=mar)\n\n', `month=mar)\n\n${block}`));
  });

  test('an entry does not move above the @string that it uses', () => {
    const source = '@misc{a, x = {1}}\n@misc{b, x = {1}}\n@string{s = "S"}\n@misc{c, x = s}\n';
    assert.equal(refusal(source, { action: 'move', entry: 'c', to: 0 }), 'string-order');
    assert.equal(refusal(source, { action: 'setField', entry: 'a', field: 'x', value: 's', raw: true }), 'string-order');
  });

  test('keys and types change in place', () => {
    assert.equal(edited(PAPERS, { action: 'setKey', entry: 0, key: 'liu2024a' }), PAPERS.replace('{liu2024,', '{liu2024a,'));
    assert.equal(edited(PAPERS, { action: 'setType', entry: 'smith', type: 'online' }), PAPERS.replace('@misc(', '@online('));
    assert.equal(edited('@misc{ x = {1}}\n', { action: 'setKey', entry: 0, key: 'k' }), '@misc{ k, x = {1}}\n');
  });

  test('a key that is taken, shared or not allowed is refused', () => {
    assert.equal(refusal(PAPERS, { action: 'setKey', entry: 0, key: 'smith' }), 'duplicate-key');
    assert.equal(refusal(PAPERS, { action: 'add', entry: { type: 'misc', key: 'smith', fields: {} } }), 'duplicate-key');
    assert.equal(refusal(PAPERS, { action: 'remove', entry: 'liu2024' }), 'ambiguous');
    assert.equal(refusal(PAPERS, { action: 'remove', entry: 'nobody' }), 'not-found');
    assert.equal(refusal(PAPERS, { action: 'remove', entry: 3 }), 'not-found');
    assert.equal(refusal(PAPERS, { action: 'setKey', entry: 0, key: 'a b' }), 'invalid-name');
    assert.equal(refusal(PAPERS, { action: 'setType', entry: 0, type: 'string' }), 'invalid-name');
  });

  test('a file without changes stays the same, whatever its line endings', () => {
    const source = '\uFEFF@misc{a,\r\n  title = {T}\n}';
    assert.deepEqual(editBibtex(source, { action: 'setField', entry: 0, field: 'title', value: 'T' }), { ok: true, text: source });
    assert.equal(edited(source, { action: 'setField', entry: 0, field: 'year', value: '1' }), '\uFEFF@misc{a,\r\n  title = {T},\r\n  year = {1}\n}');
  });
});
