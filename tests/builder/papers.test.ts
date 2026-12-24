import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { lookUp, LookupError, readReference } from '../../engine/builder/model/lookup.ts';
import { addButton, addPapers, findPerson, followPaper, isSamePaper, joinAuthors, readButtons, readCoauthors, readNames, readPapers, readPeople, removePapers, renameAuthor, setHomepage, setPaperField, setPaperSource, setPaperType, sourceOf, splitAuthors } from '../../engine/builder/model/papers.ts';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { EditRefused } from '../../engine/builder/model/toml.ts';
import { example, problemsIn } from './files.ts';

const BIB = 'content/publications.bib';
const papersOf = (files: ProjectFiles) => readPapers(files.texts[BIB]);

describe('an open paper is found again', () => {
  const entry = (key: string, title = key) => `@article{${key}, title = {${title}}}\n`;
  const [a, b, c, twin] = [entry('a'), entry('b'), entry('c'), entry('b', 'twin')];
  const cases: Array<[string, string, number, string, number | undefined]> = [
    ['when one is added above it', a + b + c, 1, entry('new') + a + b + c, 2],
    ['when one is added below it', a + b + c, 1, a + b + c + entry('new'), 1],
    ['when others are deleted', a + b + c, 2, c, 0],
    ['when the file is sorted', a + b + c, 0, c + b + a, 2],
    ['when it is changed, and one is added above it', a + b + c, 1, entry('new') + a + entry('b', 'better') + c, 2],
    ['when it gets another key', a + b + c, 1, a + entry('bb', 'b') + c, 1],
    ['next to another one with its key', a + b + twin, 2, entry('new') + a + b + twin, 3],
    ['when it is changed, although another one has its key', a + b + twin, 1, a + entry('b', 'twin') + twin, 1],
    ['unless it is gone', a + b + c, 1, a + c, undefined],
    ['unless the whole file is gone', a, 0, '', undefined],
  ];
  for (const [name, before, index, after, place] of cases) test(name, () => assert.equal(followPaper(before, after, index), place));
});

describe('a paper', () => {
  test('changes in one field only', () => {
    const [paper] = papersOf(example);
    const next = setPaperField(example, BIB, paper, 'status', 'accepted');
    assert.equal(papersOf(next)[0].fields.status, 'accepted');
    assert.ok(next.texts[BIB].includes('title = {Notes on the \\textit{Analytical Engine}}'));
    assert.deepEqual(problemsIn(next), []);
  });

  test('loses a field that is emptied', () => {
    const next = setPaperField(example, BIB, papersOf(example)[0], 'selected', '');
    assert.equal(papersOf(next)[0].fields.selected, undefined);
  });

  test('keeps the paragraphs of its abstract', () => {
    const next = setPaperField(example, BIB, papersOf(example)[0], 'abstract', 'One line\nand the next.\n\nAnother paragraph. ');
    assert.equal(papersOf(next)[0].fields.abstract, 'One line and the next.\n\nAnother paragraph.');
  });

  test('can be written as BibTeX, but only as one whole entry', () => {
    const source = sourceOf(example.texts[BIB], 0);
    const next = setPaperSource(example, BIB, 0, `${source.replace('Analytical Engine', 'Engine')}\n`);
    assert.match(papersOf(next)[0].fields.title, /Notes on the .*\{Engine\}/);
    assert.equal(papersOf(next).length, papersOf(example).length);
    for (const broken of [source.slice(0, -1), `${source} ${source}`, 'text', '']) {
      assert.throws(() => setPaperSource(example, BIB, 0, broken), (error) => error instanceof EditRefused && error.reason === 'incomplete-entry', broken);
    }
  });

  test('can become another kind', () => {
    assert.equal(papersOf(setPaperType(example, BIB, papersOf(example)[1], 'misc'))[1].type, 'misc');
  });

  test('gets a key of its own', () => {
    const entry = { type: 'article', key: 'ada1843notes', fields: { title: 'Another one', author: 'Ada Lovelace', year: '1845' } };
    const next = addPapers(example, BIB, [entry, { ...entry, key: '' }]);
    const keys = papersOf(next).map(({ key }) => key);
    assert.equal(keys.length, 4);
    assert.equal(new Set(keys).size, 4);
    assert.ok(keys.every(Boolean));
    assert.deepEqual(problemsIn(next), []);
  });

  test('can be deleted', () => {
    assert.deepEqual(papersOf(removePapers(example, BIB, [0])).map(({ key }) => key), ['ada1844music']);
  });
});

describe('authors', () => {
  test('keep the way they are written', () => {
    const text = 'Lovelace, Ada#* and Menabrea, Luigi and {The Engine Group}';
    const authors = splitAuthors(text);
    assert.deepEqual(authors.map(({ name, equal, corresponding }) => [name, equal, corresponding]), [['Ada Lovelace', true, true], ['Luigi Menabrea', false, false], ['The Engine Group', false, false]]);
    assert.equal(joinAuthors(authors), text);
  });

  const typed: Array<[string, string[]]> = [
    ['Ada Lovelace, Alan Turing and 林小雨', ['Ada Lovelace', 'Alan Turing', '林小雨']],
    ['Lovelace, Ada; Turing, Alan', ['Ada Lovelace', 'Alan Turing']],
    ['张三,李四', ['张三', '李四']],
    ['张三, 李四，王五、赵六', ['张三', '李四', '王五', '赵六']],
    ['Ada Lovelace, 林小雨', ['Ada Lovelace', '林小雨']],
    ['van der Berg, Jan', ['Jan van der Berg']],
    ['de la Cruz, Juana Inés', ['Juana Inés de la Cruz']],
    ['García Márquez, Gabriel', ['Gabriel García Márquez']],
    ['Smith, J., Doe, K. L., & Lee, M.-J.', ['J. Smith', 'K. L. Doe', 'M.-J. Lee']],
  ];
  for (const [text, names] of typed) test(`can be typed as "${text}"`, () => assert.deepEqual(readNames(text).map(({ name }) => name), names));

  test('have one homepage for all papers', () => {
    const next = setHomepage(example, 'Luigi Menabrea', 'https://menabrea.example.org');
    assert.equal(findPerson(readPeople(next), 'Menabrea, Luigi')?.homepage, 'https://menabrea.example.org');
    const cleared = setHomepage(next, 'Luigi Menabrea', '');
    assert.ok(!findPerson(readPeople(cleared), 'Luigi Menabrea')?.homepage);
  });
});

test('a person is the same with and without accents, as on the website', () => {
  const people = setHomepage(example, 'Jose Garcia', 'https://old.example.org');
  const files = addPapers(people, BIB, [{ type: 'misc', key: 'a', fields: { title: 'A', author: 'José García and Ada Lovelace' } }, { type: 'misc', key: 'b', fields: { title: 'B', author: 'Garcia, Jose' } }]);
  assert.equal(readCoauthors(files, ['Ada Lovelace']).find(({ name }) => name === 'José García')?.count, 2);
  assert.ok(!readCoauthors(files, ['Ada Lovelace']).some(({ name }) => name === 'Ada Lovelace'));

  const next = setHomepage(files, 'José García', 'https://new.example.org');
  assert.equal(readPeople(next).length, readPeople(files).length);
  assert.equal(findPerson(readPeople(next), 'García, José')?.homepage, 'https://new.example.org');
});

test('own buttons get a field name that no other field has', () => {
  const page = 'content/publications.toml';
  const first = addButton(example, page, { label: 'Data', icon: 'database' }, ['title', 'data']);
  assert.notEqual(first.field, 'data');
  const second = addButton(first.files, page, { label: '海报', icon: '' }, ['title', 'data']);
  assert.notEqual(second.field, first.field);
  assert.deepEqual(readButtons(second.files, page).map(({ label }) => label), ['Data', '海报']);
  assert.deepEqual(problemsIn(second.files), []);
});

describe('looking up a paper', () => {
  const { fetch } = globalThis;
  afterEach(() => {
    globalThis.fetch = fetch;
  });

  const inputs: Array<[string, unknown]> = [
    ['10.1038/nature14539', { kind: 'doi', id: '10.1038/nature14539' }],
    ['https://doi.org/10.1038/nature14539', { kind: 'doi', id: '10.1038/nature14539' }],
    ['arXiv:1706.03762v5', { kind: 'arxiv', id: '1706.03762' }],
    ['https://arxiv.org/pdf/1706.03762', { kind: 'arxiv', id: '1706.03762' }],
    ['arXiv:1706.03762 [cs.CL]', { kind: 'arxiv', id: '1706.03762' }],
    ['https://arxiv.org/abs/1706.03762?context=cs', { kind: 'arxiv', id: '1706.03762' }],
    ['https://www.frontiersin.org/articles/10.3389/fnins.2020.00001/full', { kind: 'doi', id: '10.3389/fnins.2020.00001' }],
    ['https://www.biorxiv.org/content/10.1101/2020.01.01.123456v2.full.pdf', { kind: 'doi', id: '10.1101/2020.01.01.123456' }],
    ['https://link.springer.com/article/10.1007/s11263-015-0816-y#Abs1', { kind: 'doi', id: '10.1007/s11263-015-0816-y' }],
    ['hello', undefined],
  ];
  for (const [input, expected] of inputs) test(`understands ${input}`, () => assert.deepEqual(readReference(input), expected));

  const fieldsOf = (text: string) => {
    const reference = readReference(text);
    return reference?.kind === 'bibtex' ? reference.entries[0].fields : undefined;
  };

  test('keeps what is pasted, comparisons too', () => {
    const fields = fieldsOf('@article{a, title={Bounds for $k<n$ and $m>1$}, author={A B}, abstract={We show that x<y whenever z>w holds, and a <b and c> d.}}');
    assert.equal(fields?.title, 'Bounds for $k<n$ and $m>1$');
    assert.equal(fields?.abstract, 'We show that x<y whenever z>w holds, and a <b and c> d.');
  });

  test('writes abbreviations out', () => {
    const fields = fieldsOf('@string{jcp = "Journal of Computational Physics"} @string(icml={ICML}) @article{a, title={Issue \\# 1 {#}}, journal = JCP, booktitle = icml # " 2024", month = may}');
    assert.deepEqual(fields, { title: 'Issue \\# 1 {#}', journal: 'Journal of Computational Physics', booktitle: 'ICML 2024', month: 'may' });
  });

  test('takes HTML out of the answer of doi.org', async () => {
    globalThis.fetch = async () => new Response('@article{x, title={The <i>E. coli</i> cell for <mml:math xmlns:mml="http://www.w3.org/1998/Math/MathML">n</mml:math> &lt; 3 &amp; H<sub>2</sub>O}, year={2020}}');
    const [entry] = await lookUp('10.1234/html');
    assert.equal(entry.fields.title, 'The \\textit{E. coli} cell for n < 3 \\& H2O');
  });

  test('reads the answer of doi.org', async () => {
    let asked = '';
    globalThis.fetch = async (address) => {
      asked = String(address);
      return new Response(' @article{LeCun_2015, title={Deep learning}, volume={521}, DOI={10.1038/nature14539}, journal={Nature}, author={LeCun, Yann and Bengio, Yoshua}, year={2015}, month=may }\n');
    };
    const [entry] = await lookUp('10.1038/nature14539');
    assert.ok(asked.startsWith('https://doi.org/10.1038'));
    assert.equal(entry.fields.doi, '10.1038/nature14539');
    assert.equal(entry.fields.title, 'Deep learning');
  });

  test('tells what went wrong', async () => {
    const problemOf = async (answer: () => Promise<Response>, input = '10.1/x') => {
      globalThis.fetch = answer;
      return lookUp(input).then(() => 'none', (error) => (error instanceof LookupError ? error.problem : 'other'));
    };
    assert.equal(await problemOf(async () => new Response('', { status: 404 }), '10.1234/missing'), 'not-found');
    assert.equal(await problemOf(async () => new Response('', { status: 429 }), '10.1234/busy'), 'busy');
    assert.equal(await problemOf(async () => Promise.reject(new TypeError('Failed to fetch')), '10.1234/offline'), 'offline');
    // Chinese DOIs lead to a web page that the browser does not let the Builder read
    let asked = 0;
    assert.equal(await problemOf(async () => (asked++ === 0 ? Promise.reject(new TypeError('Failed to fetch')) : new Response('{}')), '10.13328/j.cnki.jos.006112'), 'no-data');
    assert.equal(await problemOf(async () => new Response(''), 'hello'), 'not-understood');
  });
});

test('a whole BibTeX file is added at once', () => {
  const start = '@string{jcp = {Journal of Computational Physics}}\n\n@article{own,\n    title   = {Mine},\n    year    = {2020},\n}\n% the end\n';
  const file = Array.from({ length: 300 }, (_, index) => `@article{paper${index % 200},\n  title = {Paper ${index}},\n  author = {Ada Lovelace},\n  year = {${1800 + index}}\n}`).join('\n');
  const reference = readReference(`${file}\n@article{broken, title = {No end\n`);
  assert.ok(reference?.kind === 'bibtex');
  assert.equal(reference.entries.length, 300);
  assert.deepEqual(reference.unreadable, [1501]);

  const { texts } = addPapers({ texts: { [BIB]: start }, assets: {} }, BIB, reference.entries);
  const papers = readPapers(texts[BIB]);
  assert.equal(texts[BIB].startsWith(start.slice(0, start.indexOf('% the end'))), true);
  assert.ok(texts[BIB].includes('% the end'));
  assert.equal(papers.length, 301);
  assert.equal(new Set(papers.map(({ key }) => key)).size, 301);
  assert.match(texts[BIB], /@article\{paper0-2,\n {4}title/);
});

test('a paper is recognised by its DOI or title', () => {
  assert.ok(isSamePaper({ doi: 'https://doi.org/10.1000/ABC', title: 'One' }, { doi: '10.1000/abc', title: 'Two' }));
  assert.ok(isSamePaper({ title: 'The {COBOL} Language' }, { title: 'The COBOL language' }));
  assert.ok(!isSamePaper({ doi: '10.1000/abc', title: 'One' }, { doi: '10.1000/abcd', title: 'Two' }));
});

test('a paper is listed with the full name of its venue', () => {
  const text = '@string{nips = "Advances in Neural Information Processing Systems"}\n@inproceedings{a, title={A}, booktitle = nips}\n@inproceedings{b, title={B}, crossref={v}}\n@proceedings{v, title={The Volume}}\n';
  const [a, b] = readPapers(text);
  assert.deepEqual([a.venue, a.fields.booktitle, b.venue], ['Advances in Neural Information Processing Systems', 'nips', 'The Volume']);
});

test('an author gets another name in the order in which the file has it', () => {
  const rename = (raw: string, name: string) => joinAuthors(splitAuthors(raw).map((author) => renameAuthor(author, name) ?? author));
  assert.equal(rename('Ada Lovelace#*', 'Ada King'), 'Ada King#*');
  assert.equal(rename('Lovelace, Ada', 'Augusta Ada Lovelace'), 'Lovelace, Augusta Ada');
  assert.equal(rename('Garcia, Gabriel', 'Gabriel García Márquez'), 'García Márquez, Gabriel');
  assert.equal(rename('Lovelace, Ada', 'Turing, Alan'), 'Turing, Alan');
  assert.equal(rename('刘嘉乐', '刘 嘉'), '刘 嘉');
  // On the way to another name, and more than one name
  for (const text of ['', '  ', 'Ada and ', 'Ada and Alan']) assert.equal(rename('Ada Lovelace', text), 'Ada Lovelace');
});
