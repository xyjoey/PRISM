import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesOf } from '../../engine/builder/model/blocks.ts';
import { readPapers } from '../../engine/builder/model/papers.ts';
import { postOn, postsOf, publicIn, removePost } from '../../engine/builder/model/posts.ts';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { languagesOf } from '../../engine/builder/model/site.ts';
import { textsOn } from '../../engine/builder/model/places.ts';
import { renamePageAddress, renamePaper, renamePost } from '../../engine/builder/model/rename.ts';
import { followOpened, fromAddress, toAddress, type OnDisplay } from '../../engine/builder/model/view-address.ts';
import { findWord } from '../../engine/builder/ui/cursor.ts';
import { blogSite, withTexts } from './big-changes.ts';

const [english, chinese] = languagesOf(blogSite);

test('paragraphs know their lines, below the settings and the heading that is the title', () => {
  const text = '---\ndate: 2025-01-01\n---\n\n# The title\n\nWith $x^2$ in it.\n\n- one\n- two\n\n[link]: https://example.org\n\n```\ncode\n```\n';
  assert.deepEqual(linesOf(text, true).blocks.map(({ line, end, parts }) => [line, end, parts?.map((part) => part.line)]), [[6, 6, undefined], [8, 9, [8, 9]], [13, 15, undefined]]);
  assert.deepEqual(linesOf('One.\n\nTwo.\n', false).blocks.map(({ line, text: words }) => [line, words]), [[0, 'one'], [2, 'two']]);
  assert.deepEqual(linesOf('---\ntitle: T\n---\n\nOne[^Own] and[^2].\n\n[^2]: Second.\n[^Own]: First.\n', true).notes, { 2: { line: 6, end: 6 }, own: { line: 7, end: 7 } });
  const tables = 'Table 1: Above\n\n| a |\n|---|\n| 1 |\n\nText.\n\n| b |\n|---|\n| 2 |\n\nTable 2: Below\n';
  assert.deepEqual(linesOf(tables, false).blocks.map(({ line, parts }) => [line, parts?.map((part) => part.line)]), [[0, undefined], [2, [2, 4]], [6, undefined], [12, undefined], [8, [8, 10]]]);
});

test('blocks with empty lines in them end where they end', () => {
  const spansOf = (text: string) => linesOf(text, false).blocks.map(({ line, end, parts }) => [line, end, ...(parts ?? []).map((part) => `${part.line}-${part.end}`)]);
  assert.deepEqual(spansOf('One.\n\n```python\na\n\nb\n```\n\n- one\n\n  more\n- two\n\nLast.'), [[0, 0], [2, 6], [8, 11, '8-10', '11-11'], [13, 13]]);
  assert.deepEqual(spansOf('$$x\n+ y$$\n\n```\na\n\nb\n```'), [[0, 1], [3, 7]]);
  assert.deepEqual(spansOf('One.\n\n<details>\n<summary>More</summary>\n\nTwo.\n\n- three\n\n</details>\n\nLast.'), [[0, 0], [2, 9, '7-7'], [11, 11]]);
  assert.deepEqual(spansOf('One.\n\n<details><summary>More</summary>Two\nthree</details>\n\nLast.'), [[0, 0], [2, 3], [5, 5]]);
});

test('the cursor stands behind a word, or in front of a Chinese phrase that was clicked at its start', () => {
  assert.equal(findWord('a word, a word', { word: 'word', before: 1 }), 14);
  assert.equal(findWord('此前，我在同一所大学', { word: '我在同一', inFront: true }), 3);
  assert.equal(findWord('a word', { word: 'other' }), undefined);
});

test('the texts of a page are known by the language on display', () => {
  assert.equal(postOn(blogSite, 'blog/engine'), 'blog/engine.md');
  assert.equal(postOn(blogSite, 'about'), undefined);
  assert.deepEqual(textsOn(blogSite, 'blog/engine', chinese), [{ file: 'content_zh/blog/engine.md', isPost: true }]);
  assert.deepEqual(textsOn(blogSite, 'about', english), [{ file: 'content/bio.md', isPost: false }]);
});

test('the list has the order of the website', () => {
  const site = withTexts({ ...blogSite.texts, 'content/blog/old.md': '---\ntitle: Old\ndate: 2020-01\npinned: true\n---\n' });
  assert.deepEqual(postsOf(site, 'blog', english).map(({ slug }) => slug), ['old', 'notes-2', 'notes', 'engine', 'broken']);
});

test('a post is public in each language on its own', () => {
  const site = withTexts({ ...blogSite.texts, 'content_zh/blog/notes.md': '---\ntitle: 笔记\ndraft: false\n---\n' });
  assert.deepEqual(publicIn(site, 'blog/notes.md'), ['content_zh']);
  assert.deepEqual(publicIn(blogSite, 'blog/notes.md'), []);
  assert.deepEqual(publicIn(blogSite, 'blog/engine.md').sort(), ['content', 'content_zh']);
});

test('what is open stands in the address', () => {
  const opened = { view: { kind: 'page' as const, page: 'blog' }, post: 'content_zh/blog/雪.md', language: 'zh' };
  assert.deepEqual(fromAddress(blogSite, toAddress(blogSite, opened)), opened);
  assert.deepEqual(fromAddress(blogSite, toAddress(blogSite, { view: { kind: 'look' } })), { view: { kind: 'look' }, post: undefined, language: undefined });
  assert.equal(fromAddress(blogSite, '#key=abc'), undefined);
});

test('the address of an open paper leads to it after others came and went, and in each language', () => {
  const entry = (key: string, title: string) => `@misc{${key}, title = {${title}}}\n`;
  const [a, b, twin, unnamed] = [entry('a', 'A'), entry('DBLP:conf/x/B&C+D', 'B'), entry('a', 'Twin'), entry('', 'Unnamed')];
  const site = (bib: string, more: Record<string, string> = {}) => withTexts({ 'content/publications.bib': bib, ...more });
  const titleAt = (files: ProjectFiles, address: string) => {
    const { view } = fromAddress(files, address)!;
    return view.kind === 'page' && view.paper !== undefined ? readPapers(files.texts[view.bib!])[view.paper].fields.title : undefined;
  };
  const before = site(a + b + twin + unnamed);
  const addresses = [0, 1, 2, 3].map((paper) => toAddress(before, { view: { kind: 'page', page: 'publications', paper }, language: 'en' }));
  assert.equal(addresses[0], '#page=publications&paper=a&language=en');
  const seen = (files: ProjectFiles) => addresses.map((address) => titleAt(files, address));
  assert.deepEqual(seen(before), ['A', 'B', 'Twin', 'Unnamed']);
  assert.deepEqual(seen(site(entry('new', 'New') + unnamed + a + twin + b)), ['A', 'B', 'Twin', 'Unnamed']);
  assert.deepEqual(seen(site(a + twin)), ['A', undefined, 'Twin', undefined]);

  const translated = site(a + b, { 'content_zh/publications.bib': entry('DBLP:conf/x/B&C+D', '乙') + entry('a', '甲') });
  assert.deepEqual(['en', 'zh'].map((language) => titleAt(translated, addresses[0].replace('=en', `=${language}`))), ['A', '甲']);
});

test('what is open goes along when it gets another address, and so does the preview', () => {
  const follow = (before: ProjectFiles, after: ProjectFiles, given: OnDisplay, folder = 'content') => {
    const { view, post, shown } = followOpened(before, after, given, folder);
    return view.kind === 'page' ? [view.page, view.paper, post, shown] : [];
  };
  const bib = 'content/publications.bib';
  const paper = (index: number, shown: string) => ({ view: { kind: 'page' as const, page: 'publications', paper: index, bib }, shown });
  const [{ key }] = readPapers(blogSite.texts[bib]);
  const renamed = renamePaper(blogSite, bib, readPapers(blogSite.texts[bib])[0], 'new2026key').files;
  assert.deepEqual(follow(blogSite, renamed, paper(0, `publications/${key}`)), ['publications', 0, undefined, 'publications/new2026key']);
  assert.deepEqual(follow(renamed, blogSite, paper(0, 'publications/new2026key')), ['publications', 0, undefined, `publications/${key}`]);
  assert.deepEqual(follow(blogSite, renamed, paper(0, 'cv')), ['publications', 0, undefined, 'cv']);
  assert.deepEqual(follow(blogSite, withTexts({ ...blogSite.texts, [bib]: '' }), paper(0, `publications/${key}`)), ['publications', undefined, undefined, 'publications']);

  const post = (name: string, shown: string, page = 'blog') => ({ view: { kind: 'page' as const, page }, post: name, shown });
  const moved = renamePost(blogSite, 'blog/engine.md', 'blog/machine.md').files;
  assert.deepEqual(follow(blogSite, moved, post('blog/engine.md', 'blog/engine')), ['blog', undefined, 'blog/machine.md', 'blog/machine']);
  assert.deepEqual(follow(moved, blogSite, post('blog/machine.md', 'blog/machine')), ['blog', undefined, 'blog/engine.md', 'blog/engine']);
  assert.deepEqual(follow(blogSite, removePost(blogSite, 'blog/engine.md'), post('blog/engine.md', 'blog/engine')), ['blog', undefined, undefined, 'blog']);

  const journal = renamePageAddress(blogSite, 'blog', 'journal').files;
  assert.deepEqual(follow(journal, blogSite, post('blog/engine.md', 'journal/engine', 'journal')), ['blog', undefined, 'blog/engine.md', 'blog/engine']);
  assert.deepEqual(follow(blogSite, journal, { view: { kind: 'page', page: 'blog' }, shown: 'blog' }), ['journal', undefined, undefined, 'journal']);
});

test('another language with papers in another order shows the same paper', () => {
  const [english, chinese] = ['content/publications.bib', 'content_zh/publications.bib'];
  const site = withTexts({ [english]: '@misc{a, title = {A}}\n@misc{b, title = {B}}\n@misc{c, title = {C}}\n', [chinese]: '@misc{b, title = {乙}}\n@misc{a, title = {甲}}\n' });
  const open = (paper: number, bib: string) => ({ view: { kind: 'page' as const, page: 'publications', paper, bib }, shown: 'publications' });
  assert.deepEqual(followOpened(site, site, open(0, english), 'content_zh').view, open(1, chinese).view);
  assert.deepEqual(followOpened(site, site, open(0, chinese), 'content').view, open(1, english).view);
  assert.deepEqual(followOpened(site, site, open(2, english), 'content_zh').view, { kind: 'page', page: 'publications' });
});
