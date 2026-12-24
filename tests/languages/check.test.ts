import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkContent } from '../../engine/schema/index.ts';
import { edit, publicFiles, type Files } from '../schema/example-site.ts';

const codes = (files: Files) => checkContent(files, { publicFiles }).filter(({ severity }) => severity !== 'hint').map(({ code }) => code);
const cv = (text: string) => edit('content/cv.md', 'Taught at home', text);

test('links can name a language of the site', () => {
  assert.deepEqual(codes(cv('[a](/zh/publications) [b](/zh/) [c](/en/awards) [d](../slides.pdf)')), []);
  assert.deepEqual(codes(cv('[a](/zh/books)')), ['public-missing']);
  assert.deepEqual(codes(cv('[a](/fr/publications)')), ['public-missing']);
  assert.deepEqual(codes(edit('content_zh/config.toml', 'href = "/publications"', 'href = "/zh/publications"')), []);

  const oneLanguage = edit('content/config.toml', '"en", "zh"', '"en"');
  assert.ok(codes({ ...oneLanguage, 'content/cv.md': '[a](/en/publications)' }).includes('public-missing'));
});
