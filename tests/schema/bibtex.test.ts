import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { describe, test } from 'node:test';
import vm from 'node:vm';
import fc from 'fast-check';
import { readBibtex } from '../../engine/schema/bibtex-reader.ts';
import { files } from './example-site.ts';

interface Parsed {
  entryType: string;
  citationKey?: string;
  entryTags?: Record<string, string>;
}

// The parser of the site can run forever, so it runs where it can be stopped
const context = vm.createContext({ exports: {}, text: '' });
vm.runInContext(fs.readFileSync(createRequire(import.meta.url).resolve('bibtex-parse-js'), 'utf8'), context);

/** What the site gets from a .bib file, or nothing if it cannot be built. */
function parse(text: string): Parsed[] | undefined {
  context.text = text;
  try {
    const entries: Parsed[] = JSON.parse(vm.runInContext('JSON.stringify(exports.toJSON(text))', context, { timeout: 1000 }));
    // The site reads the fields of every entry, and @comment has none
    return entries.every((entry) => entry.entryTags) ? entries : undefined;
  } catch {
    return undefined;
  }
}

function compare(text: string) {
  const { entries, problems } = readBibtex(text);
  // The parser never ends here, as a test of its own shows
  if (problems.some(({ code }) => code === 'bib-final-comment')) return;

  const parsed = parse(text);
  if (!parsed) return assert.ok(problems.length > 0, 'the site cannot read this, and nothing is reported');
  if (problems.length > 0) return;

  assert.deepEqual(
    // Without a key, the parser makes one from the author and the year
    entries.map(({ type, key, fields }, index) => ({ type, key: key || parsed[index]?.citationKey?.trim(), fields: Object.fromEntries(fields.map(({ name, value }) => [name, value.trim()])) })),
    parsed.map(({ entryType, citationKey = '', entryTags = {} }) => ({
      type: entryType, key: citationKey.trim(), fields: Object.fromEntries(Object.entries(entryTags).map(([name, value]) => [name, value.trim()])),
    })),
  );
}

const good = {
  values: ['{Deep Learning}', '{A {GPU} study}', '{M{\\"u}ller, Jan and Doe, Jane}', '"Deep Learning"', '"A {GPU} study"', '2020', 'jun', 'JUN', 'jan # { 5}', '"a" # "b"', '{two\n   lines}', '{50\\% of \\{x\\}}', '{}', '""', '{mail@example.org}', '{中文标题}'],
  keys: ['key1', 'Müller:2020', 'a-b_c/d.e'],
  commas: [',\n  ', ', ', ',', '\n, '],
  ends: ['\n}\n', '}', ',\n}\n', ',}\n'],
  between: ['', '\n', '% a comment\n', 'some words\n'],
};
const bad: typeof good = {
  values: ['June', '2020a', 'ieee', '"A {"}quoted{"} word"', '{never closed', '"never closed', '{closed twice}}', '{\\{}}', ''],
  keys: ['two words', 'key1 ', '', 'a=b'],
  commas: [' ', ' and '],
  ends: ['\n', ')\n', '', '}}\n'],
  between: ['me@example.org\n', '% @article{old, title = {Old}}\n', '@string{a = "b"}\n', '@comment{x}\n', '% the end'],
};

/** Mostly good parts, so that most files have a few mistakes at most. */
const part = (kind: keyof typeof good) => fc.oneof({ weight: 30, arbitrary: fc.constantFrom(...good[kind]) }, { weight: 1, arbitrary: fc.constantFrom(...bad[kind]) });
const field = fc.tuple(fc.constantFrom('title', 'author', 'Year', 'month', 'x-note'), fc.constantFrom(' = ', '=', '   ='), part('values'), part('commas'));
const entry = fc
  .tuple(part('between'), fc.constantFrom('article', 'InProceedings', 'misc'), part('keys'), part('commas'), fc.array(field, { minLength: 1, maxLength: 4 }), part('ends'))
  .map(([before, type, key, comma, fields, end]) => `${before}@${type}{${key}${comma}${fields.flat().slice(0, -1).join('')}${end}`);

const pieces = [
  '@article{', '@Book{', '@misc(', '@string{', '@comment{', '@preamble{', '}', '{', ')', '"', '%', '#', ',', '=', '\\', '@', ' ', '\n', '\n}\n', ',\n', '% note\n', 'key1', 'title', 'year', 'plain text\n',
  ...good.values.flatMap((value) => [value, ` title = ${value},\n`, `  year = ${value}\n}\n`]), ...bad.values,
];

describe('the BibTeX reader sees what the parser of the site sees', () => {
  test('in the example file', () => {
    const text = files['content/publications.bib'];
    assert.equal(parse(text)?.length, 2);
    assert.deepEqual(readBibtex(text).problems, []);
    compare(text);
  });

  test('when the last line is a comment, which stops the parser', () => {
    const text = `${files['content/publications.bib']}% the end`;
    assert.equal(parse(text), undefined);
    assert.deepEqual(readBibtex(text).problems.map(({ code }) => code), ['bib-final-comment']);
  });

  test('in files with all kinds of mistakes', () => {
    fc.assert(fc.property(fc.array(entry, { maxLength: 4 }), (parts) => compare(parts.join(''))), { numRuns: 3000 });
  });

  test('in files that are cut and mixed at random', () => {
    fc.assert(fc.property(fc.array(fc.constantFrom(...pieces), { maxLength: 14 }), (parts) => compare(parts.join(''))), { numRuns: 3000 });
  });
});

describe('after a mistake', () => {
  test('the other papers are still read, and each mistake is reported once', () => {
    const { entries, problems } = readBibtex(`@article{one,
  title = {One},
}

@article{two
  title = {Two},
}

@article{three,
  title = {Three,
  year = {2020}
}

@article{four,
  title = {Four},
}
`);
    assert.deepEqual(entries.map(({ key }) => key), ['one', 'four']);
    assert.deepEqual(problems.map(({ entry: key, line }) => [key, line]), [['two', 5], ['three', 10]]);
  });

  test('Windows line ends do not matter', () => {
    const windows = files['content/publications.bib'].replaceAll('\n', '\r\n');
    assert.deepEqual(readBibtex(windows).problems, []);
    assert.deepEqual(readBibtex(windows).entries.map(({ line }) => line), [1, 20]);
  });
});
