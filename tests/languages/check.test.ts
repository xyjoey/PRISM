import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkContent } from '../../engine/schema/index.ts';
import { edit, files, publicFiles, type Files } from '../schema/example-site.ts';

const codes = (files: Files) => checkContent(files, { publicFiles }).filter(({ severity }) => severity !== 'hint').map(({ code }) => code);
const cv = (text: string) => edit('content/cv.md', 'Taught at home', text);

test('a translation can say that it has nothing, and the original cannot', () => {
  const file = (name: string, text: string) => codes({ ...files, [name]: text });
  assert.deepEqual(file('content_zh/about.toml', '[profile]\nresearch_interests = false\n'), []);
  assert.deepEqual(file('content_zh/news.toml', 'news = false\n'), []);
  assert.deepEqual(codes(edit('content_zh/config.toml', '[author]', '[social]\nlinkedin = false\n\n[author]')), []);
  assert.deepEqual(file('content/news.toml', 'news = false\n'), ['expects-blocks']);
  // An entry of a list has no original
  assert.deepEqual(file('content_zh/news.toml', '[[news]]\ncontent = "新"\nlinks = false\n'), ['expects-blocks']);
});

test('links can name a language of the site', () => {
  assert.deepEqual(codes(cv('[a](/zh/publications) [b](/zh/) [c](/en/awards) [d](../slides.pdf)')), []);
  assert.deepEqual(codes(cv('[a](/zh/books)')), ['public-missing']);
  assert.deepEqual(codes(cv('[a](/fr/publications)')), ['public-missing']);
  assert.deepEqual(codes(edit('content_zh/config.toml', 'href = "/publications"', 'href = "/zh/publications"')), []);

  const oneLanguage = edit('content/config.toml', '"en", "zh"', '"en"');
  assert.ok(codes({ ...oneLanguage, 'content/cv.md': '[a](/en/publications)' }).includes('public-missing'));
});
