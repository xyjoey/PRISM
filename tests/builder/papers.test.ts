import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { lookUp, lookUpAll, LookupError, readReference } from '../../engine/builder/model/lookup.ts';
import {
  addButton, addPapers, authorNames, findPerson, followPaper, followWithKey, fullSection, isSamePaper, isUnnamed, joinAuthors, listedPapers, monthOf, paperAt, readButtons, readCoauthors, readNames, readPapers, readPeople, removePapers, renameAuthor,
  setHomepage, setMonth, setPaperField, setPaperSource, setPaperType, setYear, sourceOf, splitAuthors, venueOfKind, withHomePapers, yearOf,
} from '../../engine/builder/model/papers.ts';
import { renamePaper, usesOfPapers } from '../../engine/builder/model/rename.ts';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { EditRefused, readTable } from '../../engine/builder/model/toml.ts';
import { checkContent } from '../../engine/schema/index.ts';
import { newestFirst } from '../../engine/schema/bibtex-reader.ts';
import { blogSite, withTexts } from './big-changes.ts';
import { example, problemsIn } from './files.ts';

const BIB = 'content/publications.bib';
const papersOf = (files: ProjectFiles) => readPapers(files.texts[BIB]);
const withPapers = (bib: string, more: Record<string, string> = {}) => withTexts({ ...example.texts, ...more, [BIB]: bib });
const titles = (files: ProjectFiles) => papersOf(files).map(({ fields }) => fields.title);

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
    ['when it gets a key that another one has', a + b + c, 1, a + entry('a', 'b') + c, 1],
    ['unless it is gone', a + b + c, 1, a + c, undefined],
    ['unless it is gone, and another one is added', a + b + c, 1, a + c + entry('new'), undefined],
    ['unless it is gone, and another one is added above it', a + b + c, 1, entry('new') + a + c, undefined],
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
  assert.equal(readCoauthors(files).find(({ name }) => name === 'José García')?.count, 2);
  assert.ok(!readCoauthors(files).some(({ name }) => name === 'Ada Lovelace'));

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
  // Windows has no folder with this name
  assert.equal(addButton(example, page, { label: 'Aux.', icon: '' }, []).field, 'aux2');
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

  test('keeps the paragraphs of an abstract, and turns HTML into LaTeX', () => {
    const reference = readReference('@article{a, title={<i>Ab\ninitio</i> R&amp;D}, abstract={One line\nand the next.\n\n  Another paragraph.}}');
    assert.ok(reference?.kind === 'bibtex');
    const [paper] = papersOf(addPapers({ ...example, texts: {} }, BIB, reference.entries));
    assert.deepEqual([paper.fields.title, paper.fields.abstract], ['\\textit{Ab initio} R\\&D', 'One line and the next.\n\nAnother paragraph.']);
  });

  test('writes abbreviations out', () => {
    const fields = fieldsOf('@string{jcp = "Journal of Computational Physics"} @string(icml={ICML}) @article{a, title={Issue \\# 1 {#}}, journal = JCP, booktitle = icml # " 2024", month = may}');
    assert.deepEqual(fields, { title: 'Issue \\# 1 {#}', journal: 'Journal of Computational Physics', booktitle: 'ICML 2024', month: 'may' });
  });

  test('takes HTML out of the answer of doi.org', async () => {
    globalThis.fetch = async () => new Response('@article{x, title={The <i>E. coli</i> cell for <mml:math xmlns:mml="http://www.w3.org/1998/Math/MathML">n</mml:math> &lt; 3 &amp; H<sub>2</sub>O}, year={2020}}');
    const [entry] = await lookUp('10.1234/html');
    assert.equal(entry.fields.title, 'The \\textit{E. coli} cell for n < 3 \\& H\\textsubscript{2}O');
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

  test('looks up several at once, and tells which are left', async () => {
    globalThis.fetch = async (address) => {
      const doi = decodeURIComponent(String(address)).slice('https://doi.org/'.length);
      return doi.endsWith('missing') ? new Response('', { status: 404 }) : new Response(`@article{x, title={About ${doi}}, year={2020}}`);
    };
    const titles = async (input: string) => {
      const { entries, left, problem } = await lookUpAll(input);
      return [entries.map(({ fields }) => fields.title), left, problem];
    };
    assert.deepEqual(await titles('10.1234/a, https://doi.org/10.1234/missing\narXiv:1706.03762'), [['About 10.1234/a', 'About 10.48550/arXiv.1706.03762'], 'https://doi.org/10.1234/missing', 'not-found']);
    assert.deepEqual(await titles('Ada Lovelace, Notes. doi: 10.1234/a.'), [['About 10.1234/a'], '', undefined]);
    assert.deepEqual(await titles('some words'), [[], 'some words', 'not-understood']);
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

test('a paper has the full name of its venue, in the list and in its form', () => {
  const text = '@string{nips = "Advances in Neural Information Processing Systems"}\n@inproceedings{a, title={A}, booktitle = nips}\n@inproceedings{b, title={B}, crossref={v}}\n@proceedings{v, title={The Volume}}\n';
  const [a, b] = readPapers(text);
  assert.deepEqual([a.venue, a.fields.booktitle, b.venue], ['Advances in Neural Information Processing Systems', 'Advances in Neural Information Processing Systems', 'The Volume']);

  // What nobody touches keeps the abbreviation, and what changes gets the name
  const files = withPapers(text);
  assert.ok(setPaperField(files, BIB, a, 'title', 'Another').texts[BIB].includes('booktitle = nips}'));
  assert.ok(setPaperField(files, BIB, a, 'booktitle', `${a.fields.booktitle} 2024`).texts[BIB].includes('{Advances in Neural Information Processing Systems 2024}'));
});

test('an author gets another name in the order in which the file has it', () => {
  const rename = (raw: string, name: string) => joinAuthors(splitAuthors(raw).flatMap((author) => renameAuthor(author, name)));
  assert.equal(rename('Ada Lovelace#*', 'Ada King'), 'Ada King#*');
  assert.equal(rename('Lovelace, Ada', 'Augusta Ada Lovelace'), 'Lovelace, Augusta Ada');
  assert.equal(rename('Garcia, Gabriel', 'Gabriel García Márquez'), 'García Márquez, Gabriel');
  assert.equal(rename('Lovelace, Ada', 'Turing, Alan'), 'Turing, Alan');
  assert.equal(rename('刘嘉乐', '刘 嘉'), '刘 嘉');
  // Several names, and what is typed on the way to them
  const steps = ['', '  ', 'Ada Kin', 'Ada King and', 'Ada King and ', 'Ada King and Alan', 'Ada King and Turing, Alan', 'Ada King; Alan Turing', 'Ada King and others'];
  assert.deepEqual(steps.map((text) => rename('Lovelace, Ada#', text)), ['', '', 'Kin, Ada#', 'King, Ada#', 'King, Ada#', 'King, Ada# and Alan', 'King, Ada# and Turing, Alan', 'King, Ada# and Alan Turing', 'King, Ada# and others']);
  const together = ['{', '{Institute', '{Institute for Science and Art', '{Institute for Science and Art}', '{Institute for Science and Art} and Ann Lee'];
  assert.deepEqual(together.map((text) => rename('Ada Lovelace*', text)), ['', '{Institute}*', '{Institute for Science and Art}*', '{Institute for Science and Art}*', '{Institute for Science and Art}* and Ann Lee']);
});

describe('files of other programs', () => {
  const importOf = (text: string) => {
    const reference = readReference(text);
    assert.ok(reference?.kind === 'bibtex');
    return reference.entries;
  };
  const zotero = (year: string, more = '') => `@article{a${year.slice(0, 4)}, title = {Of ${year}}, author = {Ann Lee}, journaltitle = {Physica A}, date = {${year}}${more}}`;

  test('with the date and the journal of BibLaTeX are read like the website reads them', () => {
    const files = addPapers(withPapers(''), BIB, withHomePapers(0, importOf(['2009-06', '2011-03-01', '2013', '2025-11-02', '2024-07'].map((date) => zotero(date)).join('\n'))));
    const papers = papersOf(files);
    assert.deepEqual([...papers].sort(newestFirst).map(({ year, month, venue, fields }) => [year, month, venue, fields.selected]), [
      [2025, 11, 'Physica A', 'true'], [2024, 7, 'Physica A', 'true'], [2013, undefined, 'Physica A', 'true'], [2011, 3, 'Physica A', undefined], [2009, 6, 'Physica A', undefined],
    ]);
  });

  test('get what changes into the field that they have', () => {
    const start = withPapers(zotero('2011-03-01'));
    const now = (files: ProjectFiles) => papersOf(files)[0].fields;
    const [paper] = papersOf(start);
    assert.deepEqual([yearOf(paper), monthOf(paper), venueOfKind(paper.type, paper.fields)], ['2011', 'mar', 'journaltitle']);
    assert.equal(now(setYear(start, BIB, paper, '2012')).date, '2012-03-01');
    assert.equal(now(setMonth(start, BIB, paper, 'nov')).date, '2011-11');
    assert.equal(now(setMonth(start, BIB, paper, '')).date, '2011');
    assert.equal(now(setYear(start, BIB, paper, '')).year, undefined);
    // Letter by letter
    const typed = ['', '2', '20', '201', '2014'].reduce((all, text) => setYear(all, BIB, papersOf(all)[0], text), start);
    assert.deepEqual([now(typed).date, papersOf(typed)[0].year, papersOf(typed)[0].month], ['2014-03-01', 2014, 3]);

    const usual = withPapers('@article{a, title = {A}, year = {in press}, month = {12 March}}');
    assert.deepEqual([yearOf(papersOf(usual)[0]), papersOf(usual)[0].year, monthOf(papersOf(usual)[0])], ['in press', undefined, 'mar']);
    assert.deepEqual([now(setYear(usual, BIB, papersOf(usual)[0], '2025')).year, now(setMonth(usual, BIB, papersOf(usual)[0], 'jun')).month], ['2025', 'jun']);
  });

  test('keep a month that is more than a name', () => {
    const entries = importOf('@misc{a, title={A}, month = {10 July}}\n@misc{b, title={B}, month = "8~" # jan}\n@misc{c, title={C}, month = {Summer}}');
    assert.deepEqual(entries.map(({ fields }) => fields.month), ['10 July', '8~jan', 'Summer']);
    assert.deepEqual(papersOf(addPapers(withPapers(''), BIB, entries)).map(({ month }) => month), [7, 1, undefined]);
  });

  test('put papers without a year on the home page last', () => {
    const papers = withHomePapers(0, ['', 'year = {forthcoming}', 'year = 2001', 'date = {2003-02}', 'year = 2002'].map((date, index) => importOf(`@misc{p${index}, title = {P}, ${date}}`)[0]));
    assert.deepEqual(papers.map(({ fields }) => Boolean(fields.selected)), [false, false, true, true, true]);
  });

  const volume = '@inproceedings{DBLP:conf/icml/Lee18, author = {Ann Lee}, title = {On Convergence}, pages = {1--2}, crossref = {DBLP:conf/icml/2018}}\n@proceedings{DBLP:conf/icml/2018, editor = {Jennifer Dy}, title = {Proceedings of ICML}, year = {2018}, volume = {80}, url = {https://icml.cc}}';
  test('have papers that take year and venue from a volume, which is no paper itself', () => {
    const [paper, proceedings] = importOf(volume);
    assert.deepEqual(paper.fields, { author: 'Ann Lee', title: 'On Convergence', pages: '1--2', editor: 'Jennifer Dy', booktitle: 'Proceedings of ICML', year: '2018', volume: '80' });
    assert.deepEqual([paper.isVolume, proceedings.isVolume], [undefined, true]);

    // By hand, both are in the file
    const files = withPapers(volume);
    const [listed, ...others] = listedPapers(files, BIB);
    assert.deepEqual([listed.year, listed.venue, listed.fields.year, others.length], [2018, 'Proceedings of ICML', undefined, 0]);
    // The owner of the example has edited this one
    const edited = withPapers(volume.replace('Jennifer Dy', 'Lovelace, Ada'));
    assert.equal(listedPapers(edited, BIB).length, 2);
    assert.deepEqual(usesOfPapers(edited, 'publications', BIB, [papersOf(edited)[1]]), [{ file: BIB, paper: 0 }]);
  });
});

test('papers are added to a file in which two have the same key', () => {
  const twins = '@article{lee2020, title = {One}, year = {2020}}\n@article{lee2020, title = {Two}, year = {2020}, month = {Summer}}\n';
  const files = addPapers(withPapers(twins), BIB, [{ type: 'misc', key: 'lee2020', fields: { title: 'Three', author: 'Ann Lee' } }]);
  assert.deepEqual(papersOf(files).map(({ key }) => key), ['lee2020', 'lee2020', 'lee2020-2']);

  // Each problem belongs to one of the two
  const issues = checkContent(files.texts).filter(({ file, entry }) => file === BIB && entry === 'lee2020');
  const about = (code: string) => issues.filter((issue) => issue.code === code).map((issue) => paperAt(papersOf(files), issue)?.fields.title);
  assert.deepEqual([about('bib-duplicate-key'), about('bib-month')], [['Two'], ['Two']]);
  assert.deepEqual(papersOf(renamePaper(files, BIB, papersOf(files)[1], 'lee2020b').files).map(({ key }) => key), ['lee2020', 'lee2020b', 'lee2020-2']);
});

test('what names a paper follows when its key changes', () => {
  const post = 'content/blog/engine.md';
  const files = withPapers('@misc{one, title = {One}, crossref = {book}}\n@misc{book, title = {Two}, selected = {true}}\n', {
    ...blogSite.texts,
    'content/publications.toml': 'type = "publication"\ntitle = "Papers"\nsource = "publications.bib"\npaper_pages = true\n',
    [post]: '---\ntitle: Engine\npapers: [one, book]\n---\n\nSee [this](/publications/book/).\n',
  });
  const { files: next, skipped } = renamePaper(files, BIB, papersOf(files)[1], 'volume2');
  assert.deepEqual(skipped, []);
  assert.deepEqual(papersOf(next).map(({ key, fields }) => [key, fields.crossref]), [['one', 'volume2'], ['volume2', undefined]]);
  assert.deepEqual(readTable(next, post)?.papers, ['one', 'volume2']);
  assert.match(next.texts[post], /\(\/publications\/volume2\/\)/);

  // Whoever deletes it hears of the same places
  const uses = (papers: number[], all = files) => usesOfPapers(all, 'publications', BIB, papers.map((index) => papersOf(all)[index]));
  assert.deepEqual(uses([0]), [{ file: post }]);
  assert.deepEqual(uses([1]).map(({ file, paper }) => [file, paper]), [[post, undefined], [post, undefined], [BIB, 0]]);
  // The post goes on with another paper of the same key
  const twins = withTexts({ ...files.texts, 'content/preprints.bib': '@misc{one, title = {One}}\n' });
  assert.deepEqual(uses([0], twins), []);
});

test('a paper that is written by hand gets its key from what is typed', () => {
  const start = addPapers(withPapers('@misc{lovelace2026notes, title = {X}}\n'), BIB, [{ type: 'article', key: '', fields: { title: '', author: '', year: '2026' } }]);
  const type = (files: ProjectFiles, field: string, value: string) => {
    const paper = papersOf(files)[1];
    return followWithKey(setPaperField(files, BIB, paper, field, value), BIB, paper);
  };
  const keyOf = (files: ProjectFiles) => papersOf(files)[1].key;
  assert.equal(keyOf(start), 'paper2026');
  assert.ok(isUnnamed(papersOf(start)[1]));
  const titled = ['N', 'Note', 'Notes on Engines'].reduce((files, text) => type(files, 'title', text), start);
  assert.equal(keyOf(titled), 'paper2026notes');
  const complete = type(titled, 'author', 'Lovelace, Ada');
  assert.equal(keyOf(complete), 'lovelace2026notes-2');
  assert.ok(!isUnnamed(papersOf(complete)[1]));
  // A key of somebody's own stays
  const own = type(renamePaper(complete, BIB, papersOf(complete)[1], 'mine').files, 'title', 'Something Else');
  assert.equal(keyOf(own), 'mine');
});

test('the home page says when it has no room for a paper with a star', () => {
  const papers = (count: number) => Array.from({ length: count }, (_, index) => `@misc{p${index}, title = {P${index}}, selected = {true}}`).join('\n');
  const home = (section: string) => ({ 'content/about.toml': `[[sections]]\ntype = "markdown"\n\n[[sections]]\ntype = "publications"\nfilter = "selected"\n${section}` });
  assert.deepEqual(fullSection(withPapers(papers(8), home('limit = 6')), 'content', BIB), { count: 8, limit: 6, place: { file: 'content/about.toml', path: ['sections', 1, 'limit'] } });
  assert.equal(fullSection(withPapers(papers(6), home('')), 'content_zh', BIB)?.limit, 5);
  assert.equal(fullSection(withPapers(papers(6), home('view = "full"')), 'content', BIB), undefined);
  assert.equal(fullSection(withPapers(papers(5), home('')), 'content', BIB), undefined);
});

test('organisations, "and others" and other spellings of the owner are no co-authors', () => {
  const text = '{World Health Organization} and {Institute for Science and Technology} and Schäfer, Jörg and others';
  const authors = splitAuthors(text);
  assert.deepEqual(authors.map(({ name, isRest }) => [name, isRest]), [['World Health Organization', false], ['Institute for Science and Technology', false], ['Jörg Schäfer', false], ['others', true]]);
  assert.equal(joinAuthors(authors), text);
  assert.equal(joinAuthors([...authors, ...readNames('Lee, Ann')]), `${text} and Lee, Ann`);
  assert.deepEqual(authorNames('Ann Lee and others and Bo Li et al.'), ['Ann Lee', 'Bo Li']);
  // The name in braces stays one while somebody types
  assert.deepEqual(renameAuthor(authors[1], 'Institute for Art and').map(({ raw }) => raw), ['{Institute for Art and}']);
  assert.deepEqual(readNames('{Institute for Science and Technology}; Ada Lovelace').map(({ raw }) => raw), ['{Institute for Science and Technology}', 'Ada Lovelace']);

  const files = withPapers(`@misc{a, title = {A}, author = {${text}}}\n@misc{b, title = {B}, author = {Joerg Schaefer and J. Schäfer and Ann Lee}}`, {
    'content/config.toml': example.texts['content/config.toml'].replace(/^name = .*$/m, 'name = "Jörg Schäfer"\naliases = ["J. Schäfer", "Joerg Schaefer"]'),
  });
  assert.deepEqual(readCoauthors(files).map(({ name }) => name).sort(), ['Ann Lee', 'Institute for Science and Technology', 'World Health Organization']);
});

test('a deleted paper leaves the heading above it', () => {
  const files = withPapers('%% ---- Books ----\n@book{a, title = {A}}\n\n@book{b, title = {B}}\n');
  const next = removePapers(files, BIB, [0]);
  assert.deepEqual([next.texts[BIB], titles(next)], ['%% ---- Books ----\n@book{b, title = {B}}\n', ['B']]);
});

test('each kind of paper has a field for where it appeared', () => {
  const kinds: Array<[string, Record<string, string>, string]> = [
    ['article', {}, 'journal'], ['article', { journaltitle: 'N' }, 'journaltitle'], ['inbook', {}, 'booktitle'], ['thesis', { school: 'U' }, 'school'], ['thesis', { institution: 'U' }, 'institution'], ['phdthesis', {}, 'school'], ['report', {}, 'institution'], ['misc', {}, 'journal'],
  ];
  for (const [type, fields, field] of kinds) assert.equal(venueOfKind(type, fields), field, type);
});
