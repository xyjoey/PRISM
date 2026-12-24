import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linesOf } from '../../engine/builder/model/blocks.ts';
import { postOn, postsOf, publicIn } from '../../engine/builder/model/posts.ts';
import { languagesOf } from '../../engine/builder/model/site.ts';
import { textsOn } from '../../engine/builder/model/places.ts';
import { fromAddress, toAddress } from '../../engine/builder/model/view-address.ts';
import { blogSite, withTexts } from './big-changes.ts';

const [english, chinese] = languagesOf(blogSite);

test('paragraphs know their lines, below the settings and the heading that is the title', () => {
  const text = '---\ndate: 2025-01-01\n---\n\n# The title\n\nWith $x^2$ in it.\n\n- one\n- two\n\n[link]: https://example.org\n\n```\ncode\n```\n';
  assert.deepEqual(linesOf(text, true).blocks.map(({ line, parts }) => [line, parts]), [[6, undefined], [8, [8, 9]], [13, undefined]]);
  assert.deepEqual(linesOf('One.\n\nTwo.\n', false).blocks.map(({ line, text: words }) => [line, words]), [[0, 'one'], [2, 'two']]);
  assert.deepEqual(linesOf('---\ntitle: T\n---\n\nOne[^Own] and[^2].\n\n[^2]: Second.\n[^Own]: First.\n', true).notes, { 2: 6, own: 7 });
  const tables = 'Table 1: Above\n\n| a |\n|---|\n| 1 |\n\nText.\n\n| b |\n|---|\n| 2 |\n\nTable 2: Below\n';
  assert.deepEqual(linesOf(tables, false).blocks.map(({ line, parts }) => [line, parts]), [[0, undefined], [2, [2, 4]], [6, undefined], [12, undefined], [8, [8, 10]]]);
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
  assert.deepEqual(fromAddress(toAddress(opened)), opened);
  assert.deepEqual(fromAddress(toAddress({ view: { kind: 'look' } })), { view: { kind: 'look' }, post: undefined, language: undefined });
  assert.equal(fromAddress('#key=abc'), undefined);
});
