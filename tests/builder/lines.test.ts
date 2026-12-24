import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksOf } from '../../engine/builder/model/blocks.ts';
import { postOn, postsOf, publicIn } from '../../engine/builder/model/posts.ts';
import { languagesOf } from '../../engine/builder/model/site.ts';
import { compact, findTarget, targetsOf, textsOn } from '../../engine/builder/model/targets.ts';
import { fromAddress, toAddress } from '../../engine/builder/model/view-address.ts';
import { blogSite, withTexts } from './big-changes.ts';

const [english, chinese] = languagesOf(blogSite);

test('paragraphs know their lines, below the settings and the heading that is the title', () => {
  const text = '---\ndate: 2025-01-01\n---\n\n# The title\n\nWith $x^2$ in it.\n\n- one\n- two\n\n[link]: https://example.org\n\n```\ncode\n```\n';
  assert.deepEqual(blocksOf(text, true).map(({ line, parts }) => [line, parts]), [[6, undefined], [8, [8, 9]], [13, undefined]]);
  assert.deepEqual(blocksOf('One.\n\nTwo.\n', false).map(({ line, text: words }) => [line, words]), [[0, 'one'], [2, 'two']]);
});

test('a click on the head of a post leads to its settings', () => {
  assert.equal(postOn(blogSite, 'blog/engine'), 'blog/engine.md');
  assert.equal(postOn(blogSite, 'about'), undefined);
  assert.deepEqual(textsOn(blogSite, 'blog/engine', chinese), [{ file: 'content_zh/blog/engine.md', isPost: true }]);
  const placeOf = (text: string) => findTarget(targetsOf(blogSite, 'blog/engine', english), [{ text: compact(text) }], false)?.place;
  assert.deepEqual(placeOf('March 1, 2025'), { file: 'content/blog/engine.md', path: ['date'] });
  assert.deepEqual(placeOf('Machines'), { file: 'content/blog/engine.md', path: ['tags'] });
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
