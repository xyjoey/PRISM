import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { splitNames, unclearName } from '../../engine/schema/bibtex-names.ts';
import { readBibtex, valuesOf } from '../../engine/schema/bibtex-reader.ts';
import { files } from './example-site.ts';

const only = (text: string) => {
  const { entries, problems } = readBibtex(text);
  assert.deepEqual([entries.length, problems], [1, []]);
  return valuesOf(entries[0]);
};

const lostIn = (text: string) => readBibtex(text).problems.filter(({ lost }) => lost).map(({ code, entry, line }) => [code, entry, line]);

describe('the BibTeX reader', () => {
  test('knows the values of all ways to write them', () => {
    assert.deepEqual(
      only(`@Article{key,
        TITLE = {A {GPU} study}, Author="M{\\"u}ller, Jan", year=2024, month = JUN,
        note = "a" # { b} # "c", abstract = {50\\% of \\{x\\}
          and more}, empty = {},
      }`),
      { title: 'A {GPU} study', author: 'M{\\"u}ller, Jan', year: '2024', month: 'jun', note: 'a bc', abstract: '50\\% of \\{x\\}\n          and more', empty: '' },
    );
    assert.equal(only('@article(key, title = {T}, year = 2020)').title, 'T');
    assert.equal(only('@article { key , title = {T} }').title, 'T');
  });

  test('writes out @string abbreviations, wherever they are defined', () => {
    const { journal, month } = only(`@string{acm = "ACM"}
@STRING(tog = acm # " Transactions")
@article{a, journal = ToG # { on Graphics}, month = may # "~5"}`);
    assert.deepEqual([journal, month], ['ACM Transactions on Graphics', 'may~5']);
    assert.equal(only('@article{a, journal = jcp}\n@string{jcp = "Journal of Physics"}').journal, 'Journal of Physics');
  });

  test('keeps a word without braces, and reports it', () => {
    const { entries, problems } = readBibtex('@article{a, title = {T}, month = September}');
    assert.equal(valuesOf(entries[0]).month, 'September');
    assert.deepEqual(problems.map(({ code, lost }) => [code, lost]), [['bib-bare-value', undefined]]);
  });

  test('skips comments, other blocks and text between entries', () => {
    const text = `Mail me@example.org for more. 100% free.
@comment{jabref-meta: databaseType:bibtex;}
@preamble{"\\newcommand{\\x}{y}"}
% @article{old, title = {Old}}
@article{a, % a note
  title = {T}, % another one
  % year = {1999},
  year = {2020}
}
% the end`;
    assert.deepEqual(only(text), { title: 'T', year: '2020' });
  });

  test('gives entries what they lack from the one in crossref', () => {
    const { entries } = readBibtex(`@inproceedings{a, title = {Paper}, CrossRef = {Conf}, volume = {2}}
@inproceedings{b, title = {Other}, crossref = {conf}, year = {2020}, booktitle = {Own}}
@proceedings{conf, title = {Proceedings of X}, year = {2021}, month = jun, volume = {1}, doi = {10.1/2}}`);
    assert.deepEqual(valuesOf(entries[0]), { title: 'Paper', crossref: 'Conf', booktitle: 'Proceedings of X', volume: '2', year: '2021', month: 'jun' });
    assert.deepEqual(valuesOf(entries[1]), { title: 'Other', crossref: 'conf', booktitle: 'Own', volume: '1', year: '2020' });
  });

  test('counts lines in the same way for all line ends', () => {
    const windows = files['content/publications.bib'].replaceAll('\n', '\r\n');
    assert.deepEqual(readBibtex(windows), readBibtex(files['content/publications.bib']));
    assert.deepEqual(readBibtex(windows).entries.map(({ line }) => line), [1, 20]);
  });
});

describe('after a mistake', () => {
  test('the other papers are still read, and each mistake is reported once', () => {
    const text = `@article{one,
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
`;
    assert.deepEqual(readBibtex(text).entries.map(({ key }) => key), ['one', 'four']);
    assert.deepEqual(lostIn(text), [['bib-key-comma', 'two', 5], ['bib-unclosed-value', 'three', 10]]);
  });

  test('a field that hides whole papers does not take them along', () => {
    const text = '@article{a,\n  title = {A,\n}\n\n@article{b,\n  title = {B},\n}\n\n@article{c,\n  title = {C}},\n}\n\n@article{d,\n  title = {D},\n}\n';
    assert.deepEqual(readBibtex(text).entries.map(({ key }) => key), ['b', 'c', 'd']);
    assert.deepEqual(lostIn(text).map(([, key]) => key), ['a']);
  });

  test('a missing comma between two fields loses nothing', () => {
    const { entries, problems } = readBibtex('@article{a,\n  title = {T}\n  year = {2020},\n}');
    assert.deepEqual(valuesOf(entries[0]), { title: 'T', year: '2020' });
    assert.deepEqual(problems.map(({ code, line }) => [code, line]), [['bib-comma', 2]]);
  });
});

const words = fc.constantFrom('one', 'two', 'M{\\"u}ller', '{GPU}', '50\\%', 'a, b', 'x = y', '中文', '\\{', 'and', '#', '$x^2$', 'me@example.org');
const value = fc.array(words, { minLength: 1, maxLength: 5 }).map((list) => list.join(' '));
const fieldNames = ['title', 'author', 'Journal', 'YEAR', 'x-note'];
const entry = fc.record({
  type: fc.constantFrom('article', 'InProceedings', 'misc'),
  values: fc.array(value, { minLength: 1, maxLength: fieldNames.length }),
  quoted: fc.boolean(),
  space: fc.constantFrom('', ' ', '\n  '),
  comma: fc.constantFrom('', ','),
  between: fc.constantFrom('', '\n', '\n% a comment\n', '\nsome words\n'),
});

test('whatever is written correctly is read as it was meant', () => {
  fc.assert(fc.property(fc.array(entry, { maxLength: 5 }), (list) => {
    const text = list.map(({ type, values, quoted, space, comma, between }, index) => {
      const fields = values.map((text, field) => `${space}${fieldNames[field]}${space}=${space}${quoted ? `"${text.replace('\\"', "\\'")}"` : `{${text}}`}`);
      return `@${type}{key${index},${fields.join(',')}${comma}\n}${between}`;
    }).join('\n');
    const { entries, problems } = readBibtex(text);

    assert.deepEqual(problems, []);
    assert.deepEqual(
      entries.map((found) => [found.key, Object.values(valuesOf(found))]),
      list.map(({ values, quoted }, index) => [`key${index}`, values.map((text) => (quoted ? text.replace('\\"', "\\'") : text))]),
    );
  }), { numRuns: 1000 });
});

test('every paper is read or reported, however broken the file is', () => {
  const pieces = ['{', '}', '"', ',', '=', '#', '%', '\\', '(', ')', '\n', '@', ' ', 'title = {T},\n', 'year = 2020,\n', '@string{a = "b"}\n', 'x'];
  const broken = fc.tuple(fc.array(fc.constantFrom(...pieces), { maxLength: 8 }), fc.array(fc.constantFrom(...pieces), { maxLength: 8 }));

  fc.assert(fc.property(fc.array(broken, { minLength: 1, maxLength: 4 }), (list) => {
    const text = list.map(([before, after], index) => `\n@article{key${index}, title = {T} ${before.join('')}\n${after.join('')}`).join('\n');
    const { entries, problems } = readBibtex(text);
    const known = new Set([...entries.map(({ key }) => key), ...problems.map((problem) => problem.entry)]);
    // A quote or an open brace can hide the start of an entry in a field, and then that field is reported
    for (const index of list.keys()) assert.ok(known.has(`key${index}`), `key${index} is gone without a word:\n${text}`);
  }), { numRuns: 3000 });
});

test('names are separated by "and", but not inside of braces', () => {
  assert.deepEqual(splitNames('Ada Lovelace and\n  {Barnes and Noble} AND Turing, Alan'), ['Ada Lovelace', '{Barnes and Noble}', 'Turing, Alan']);
  assert.deepEqual(splitNames('King, Jr., Martin Luther and Anderson, Lee'), ['King, Jr., Martin Luther', 'Anderson, Lee']);
});

test('lists of names in other forms are read too', () => {
  const lists: Record<string, string[]> = {
    'Ada Lovelace, Alan Turing, Jane Doe': ['Ada Lovelace', 'Alan Turing', 'Jane Doe'],
    'Wei Li, Jiale Liu, and Ada Lovelace': ['Wei Li', 'Jiale Liu', 'Ada Lovelace'],
    'Wei Li; Liu, Jiale；A B': ['Wei Li', 'Liu, Jiale', 'A B'],
    'Wei Li, Jiale Liu, A B \\& C D': ['Wei Li', 'Jiale Liu', 'A B', 'C D'],
    'Ernst \\& Young and A B &amp; C D': ['Ernst \\& Young', 'A B', 'C D'],
    'Lovelace, A., Turing, A. M., and Doe, J.': ['Lovelace, A.', 'Turing, A. M.', 'Doe, J.'],
    'Ada Lovelace, Alan Turing, et al.': ['Ada Lovelace, Alan Turing', 'others'],
    '张三*, 李四#, 王五': ['张三*', '李四#', '王五'],
    '张三，李四': ['张三', '李四'],
    '张三、李四 and 王五': ['张三', '李四', '王五'],
    '张, 三 and 李, 四': ['张, 三', '李, 四'],
    '山田, 太郎 and 鈴木, 一郎': ['山田, 太郎', '鈴木, 一郎'],
  };
  for (const [written, names] of Object.entries(lists)) assert.deepEqual(splitNames(written), names, written);
});

test('names that may be several people are found', () => {
  assert.equal(unclearName('Ada Lovelace, Alan Turing'), 'Ada Lovelace, Alan Turing');
  assert.equal(unclearName('Ada Lovelace, Alan Turing, Plato and Jane Doe'), 'Ada Lovelace, Alan Turing, Plato');
  assert.equal(unclearName('Ada Lovelace, PhD, Alan Turing, PhD'), 'Ada Lovelace, PhD, Alan Turing, PhD');
  for (const clear of ['Al Rahman, Md and Lovelace, Ada', 'Lovelace, Ada', 'García Márquez, Gabriel José and Lovelace, Ada', 'van der Berg, Jan Peter', 'King, Jr., Martin Luther', 'Ada Lovelace, Ph. D.', 'family=van Beethoven, given=Ludwig Maria', '{Barnes, Noble, Sons}']) {
    assert.equal(unclearName(clear), undefined, clear);
  }
});
