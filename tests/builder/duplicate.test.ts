import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duplicateItem, duplicatePage, duplicateSection } from '../../engine/builder/model/duplicate.ts';
import { changePapers, duplicatePaper, readPapers, removePapers } from '../../engine/builder/model/papers.ts';
import { arrangeSections, languagesOf, listOf, pagesOf, removeSection } from '../../engine/builder/model/site.ts';
import { readTable } from '../../engine/builder/model/toml.ts';
import { example, problemsIn } from './files.ts';

const [english] = languagesOf(example);
const copy = (title: string) => `${title} (copy)`;
const BIB = 'content/publications.bib';

test('a page is copied with its texts in all languages, and hidden behind the first one', () => {
  const { files, name } = duplicatePage(example, pagesOf(example, english)[3], copy);
  const pages = pagesOf(files, english);
  assert.equal(name, 'cv-2');
  assert.deepEqual(pages.map(({ title, hidden }) => [title, hidden]).slice(3, 5), [['CV', false], ['CV (copy)', true]]);
  assert.equal(readTable(files, 'content/cv-2.toml')?.source, 'cv-2.md');
  assert.equal(files.texts['content/cv-2.md'], example.texts['content/cv.md']);
  assert.equal(files.texts['content/cv.toml'], example.texts['content/cv.toml']);
  assert.deepEqual(problemsIn(files), []);
});

test('a section is copied with a text and a name of its own', () => {
  const files = duplicateSection(example, 'about', 'content', 0, copy);
  assert.deepEqual(listOf(readTable(files, 'content/about.toml')?.sections).map(({ id, title, source }) => [id, title, source]).slice(0, 3), [
    ['about', 'About', 'bio.md'], ['about-2', 'About (copy)', 'bio-2.md'], ['papers', 'Selected papers', undefined],
  ]);
  assert.equal(files.texts['content_zh/bio-2.md'], example.texts['content_zh/bio.md']);
  assert.deepEqual(problemsIn(files), []);
});

test('sections without an id are copied, moved and deleted in all languages, or only in one', () => {
  const page = (first: string, second: string, more = '') => `[[sections]]\ntype = "markdown"\ntitle = "${first}"\nsource = "bio.md"\n\n[[sections]]\ntype = "publications"\ntitle = "${second}"\n${more}`;
  const withPages = (english: string, chinese: string) => ({ ...example, texts: { ...example.texts, 'content/about.toml': english, 'content_zh/about.toml': chinese } });
  const titles = (files: typeof example) => ['content', 'content_zh'].map((folder) => listOf(readTable(files, `${folder}/about.toml`)?.sections).map(({ title }) => title));

  const alike = withPages(page('One', 'Two'), page('一', '二'));
  assert.deepEqual(titles(duplicateSection(alike, 'about', 'content', 0, copy)), [['One', 'One (copy)', 'Two'], ['一', '一 (copy)', '二']]);
  assert.deepEqual(titles(arrangeSections(alike, 'about', 'content', [1, 0])), [['Two', 'One'], ['二', '一']]);
  assert.deepEqual(titles(removeSection(alike, 'about', 'content', 1)), [['One'], ['一']]);

  const different = withPages(page('One', 'Two'), page('一', '二', '\n[[sections]]\ntype = "gallery"\ntitle = "三"\n'));
  const files = duplicateSection(different, 'about', 'content', 0, copy);
  assert.deepEqual(titles(files), [['One', 'One (copy)', 'Two'], ['一', '二', '三']]);
  assert.ok(files.texts['content/bio-2.md'] && !files.texts['content_zh/bio-2.md']);
  assert.deepEqual(titles(arrangeSections(different, 'about', 'content', [1, 0])), [['Two', 'One'], ['一', '二', '三']]);
});

test('a card and a paper are copied behind the first ones', () => {
  const items = listOf(readTable(example, 'content/awards.toml')?.items);
  const files = duplicateItem(example, 'content/awards.toml', ['items'], 0, items);
  assert.deepEqual(readTable(files, 'content/awards.toml')?.items, [items[0], items[0]]);

  const papers = readPapers(duplicatePaper(example, BIB, 0).texts[BIB]);
  assert.deepEqual(papers.map(({ key }) => key), ['ada1843notes', 'ada1843notes-2', 'ada1844music']);
  assert.deepEqual(papers[1].fields, papers[0].fields);
});

test('several papers are changed and deleted, and the others stay as they are', () => {
  const papers = readPapers(example.texts[BIB]);
  const { files, skipped } = changePapers(example, BIB, papers.map((paper) => ({ paper, field: 'badges', value: 'Oral' })));
  assert.deepEqual(skipped, []);
  assert.deepEqual(readPapers(files.texts[BIB]).map(({ fields }) => fields.badges), ['Oral', 'Oral']);
  const left = removePapers(example, BIB, [0]).texts[BIB];
  assert.ok(example.texts[BIB].endsWith(left.trimStart()));
});

test('a paper that cannot be changed stays, and the others change', () => {
  const papers = readPapers(example.texts[BIB]);
  const { files, skipped } = changePapers(example, BIB, [{ paper: papers[0], field: 'note', value: 'an open { brace' }, { paper: papers[1], field: 'note', value: 'Fine' }]);
  assert.equal(skipped.length, 1);
  assert.deepEqual(readPapers(files.texts[BIB]).map(({ fields }) => fields.note), [undefined, 'Fine']);
});
