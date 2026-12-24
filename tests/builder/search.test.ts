import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findEntries, isLarge, searchable } from '../../engine/builder/model/search.ts';
import { languagesOf } from '../../engine/builder/model/site.ts';
import { blogSite, withTexts } from './big-changes.ts';
import { example } from './files.ts';

const [english, chinese] = languagesOf(example);

test('the search finds everything, without accents and in both languages', () => {
  const entries = searchable(blogSite, english, 'en');
  const first = (query: string, all = entries) => {
    const [found] = findEntries(all, query);
    return found && [found.kind, found.title];
  };
  assert.deepEqual(first('论文'), ['page', 'Papers']);
  assert.deepEqual(first('分析机'), ['post', 'The engine']);
  assert.deepEqual(first('MENABREA luigi'), ['person', 'Luigi Menabrea']);
  assert.deepEqual(first('music mach'), ['paper', 'Music by Machine']);
  assert.deepEqual(first('ada.jpg'), ['file', 'ada.jpg']);
  assert.deepEqual(first('头像'), first('photo'));
  assert.deepEqual(first('first programmer'), ['entry', 'First Programmer']);
  assert.deepEqual(first('machines'), ['tag', 'Machines']);
  assert.equal(first('no such thing'), undefined);
  assert.deepEqual(first('papers', searchable(blogSite, chinese, 'zh')), ['page', '论文']);
});

test('settings have words that people understand', () => {
  for (const locale of ['en', 'zh'] as const) {
    const names = searchable(example, english, locale).filter(({ kind }) => kind === 'setting').flatMap(({ title, detail }) => [title, detail]);
    assert.deepEqual(names.filter((name) => /^(blog|notFound|types|markdown|status|buttons)$/.test(name)), []);
    assert.ok(names.includes(locale === 'zh' ? '已录用' : 'Accepted'));
  }
});

test('only a website with a lot in it shows the search by itself', () => {
  assert.equal(isLarge(blogSite), false);
  assert.equal(isLarge(withTexts({}, Object.fromEntries(Array.from({ length: 40 }, (_, number) => [`images/${number}.png`, 1])))), true);
});
