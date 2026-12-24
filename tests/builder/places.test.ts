import assert from 'node:assert/strict';
import { test } from 'node:test';
import { followId, followPath, originOf, placeOf, textsOn } from '../../engine/builder/model/places.ts';
import { languagesOf } from '../../engine/builder/model/site.ts';
import type { Origin } from '../../engine/site/lib/origin.ts';
import { blogSite, withTexts } from './big-changes.ts';
import { example } from './files.ts';

const [english] = languagesOf(example);
const chinese = { folder: 'content_zh' };

test('settings that a translation can have are edited there, and the others once for all languages', () => {
  assert.deepEqual(placeOf(blogSite, chinese, ['config.toml', 'author', 'name']), { file: 'content_zh/config.toml', path: ['author', 'name'] });
  for (const path of [['theme', 'accent'], ['site', 'favicon']]) assert.deepEqual(placeOf(blogSite, chinese, ['config.toml', ...path] as Origin), { file: 'content/config.toml', path });
  assert.deepEqual(placeOf(example, english, ['about.toml', 'sections', 0, 'title'], { word: 'About', before: 0 }), { file: 'content/about.toml', path: ['sections', 0, 'title'], word: 'About', before: 0 });
});

test('a file without a translation is edited where it is, and a post offers one', () => {
  assert.deepEqual(placeOf(example, chinese, ['news.toml', 'news', 0, 'date']), { file: 'content/news.toml', path: ['news', 0, 'date'] });
  assert.deepEqual(placeOf(blogSite, chinese, ['blog/notes.md', 'title']), { file: 'content_zh/blog/notes.md', path: ['title'] });
  assert.deepEqual(placeOf(example, english, ['bio.md'], { line: 2, word: 'write', before: 1 }), { file: 'content/bio.md', line: 2, word: 'write', before: 1 });
});

test('an empty file or list is no translation yet', () => {
  const files = withTexts({ ...example.texts, 'content/bio.md': '', 'content_zh/bio.md': '', 'content_zh/news.toml': 'news = []\n', 'content_zh/about.toml': 'title = "关于"\nsections = []\n' });
  assert.equal(placeOf(files, chinese, ['news.toml', 'news', 0, 'date']).file, 'content/news.toml');
  assert.equal(placeOf(files, chinese, ['about.toml', 'sections', 0, 'title']).file, 'content/about.toml');
  assert.equal(placeOf(files, chinese, ['about.toml', 'title']).file, 'content_zh/about.toml');
  // Any language can have the first text
  assert.equal(placeOf(files, chinese, ['bio.md']).file, 'content_zh/bio.md');
  assert.deepEqual(textsOn(files, 'about', { ...english, folder: 'content_zh' }), [{ file: 'content_zh/bio.md', isPost: false }]);
});

test('a paper is found by its key, and its fields by the names of the form', () => {
  const file = 'content/publications.bib';
  const papers = withTexts({
    ...example.texts,
    [file]: '@article{a/b, title={One}, author={Ada and Bob}, journal={Journal}, year={2024}, volume={4}, pages={12--18}, venue_short={JRNL}, note={Note}, eprint={2401.1}}\n@phdthesis{t, title={Two}, school={School}, year=2020}\n@misc{t, title={Three}, editor={Ada}, howpublished={x}}',
  });
  const fieldOf = (origin: Origin, word?: string) => {
    const { paper, field } = placeOf(papers, english, ['publications.bib', ...origin], { word });
    return [paper, field];
  };
  assert.deepEqual(fieldOf(['a/b', 0, 'title']), [0, 'title']);
  assert.deepEqual(fieldOf(['a/b', 0]), [0, 'title']);
  assert.deepEqual(fieldOf(['a/b', 0, 'venue'], 'Journal'), [0, 'journal']);
  assert.deepEqual(fieldOf(['a/b', 0, 'venue'], '2024'), [0, 'year']);
  assert.deepEqual(fieldOf(['a/b', 0, 'venue'], 'JRNL'), [0, 'venue_short']);
  assert.deepEqual(fieldOf(['a/b', 0, 'description']), [0, 'note']);
  assert.deepEqual(fieldOf(['a/b', 0, 'arxiv']), [0, 'eprint']);
  assert.deepEqual(fieldOf(['a/b', 0, 'volume'], '4'), [0, 'volume']);
  assert.deepEqual(fieldOf(['a/b', 0, 'volume'], '12'), [0, 'pages']);
  assert.deepEqual(fieldOf(['t', 0, 'venue']), [1, 'school']);
  assert.deepEqual(fieldOf(['t', 1, 'venue']), [2, 'year']);
  assert.deepEqual(fieldOf(['t', 1, 'author']), [2, 'editor']);
  assert.deepEqual(fieldOf(['a/b', 0, 'author', 1]), [0, 'author/1']);
  assert.deepEqual(originOf(papers, { file, paper: 0, field: 'author/1' }), ['publications.bib', 'a/b', 0, 'author', 1]);
  assert.deepEqual(placeOf(papers, english, ['publications.bib', 'gone', 0, 'title']), { file });
  assert.deepEqual(originOf(papers, { file, paper: 2, field: 'title' }), ['publications.bib', 't', 1, 'title']);
  assert.deepEqual(originOf(papers, { file: 'content/about.toml', path: ['sections', 0] }), ['about.toml', 'sections', 0]);
});

test('a click finds the input also where the entry has the fields of BibLaTeX or takes them from a volume', () => {
  const file = 'content/publications.bib';
  const papers = withTexts({
    ...example.texts,
    [file]: '@article{a, title={One}, journaltitle={Physica A}, date={2011-03}}\n@inproceedings{b, title={Two}, crossref={vol}}\n@proceedings{vol, title={Volume}, year={2018}}\n@thesis{c, title={Three}, institution={University}, year={2020}}',
  });
  const fieldOf = (key: string, word: string) => {
    const { paper, field } = placeOf(papers, english, ['publications.bib', key, 0, 'venue'], { word });
    return [paper, field];
  };
  assert.deepEqual([fieldOf('a', 'Physica'), fieldOf('a', '2011')], [[0, 'journaltitle'], [0, 'year']]);
  assert.deepEqual([fieldOf('b', 'Volume'), fieldOf('b', '2018')], [[1, 'booktitle'], [1, 'year']]);
  assert.deepEqual([fieldOf('c', 'University'), fieldOf('c', '2020')], [[3, 'institution'], [3, 'year']]);
});

test('a field is found again after a wait, whatever has come, gone or moved', () => {
  const cards = 'content/projects.toml';
  const items = (...titles: string[]) => `type = "card"\n${titles.map((title) => `[[items]]\ntitle = "${title}"\n[[items.links]]\nlabel = "Code"\nurl = "/${title}"\n`).join('')}`;
  const papers = 'content/publications.bib';
  const entries = (...keys: string[]) => keys.map((key) => `@misc{${key}, title = {About ${key}}, year = 2020}\n`).join('');
  const site = (titles: string[], keys: string[], more = {}) => withTexts({ ...example.texts, [cards]: items(...titles), [papers]: entries(...keys), ...more });
  const before = site(['one', 'two'], ['a', 'b']);
  const after = site(['', 'two', 'one'], ['x', 'b']);
  assert.deepEqual(followPath(before, after, cards, ['items', 0, 'image']), ['items', 2, 'image']);
  assert.deepEqual(followPath(before, after, cards, ['items', 1, 'links', 0, 'url']), ['items', 1, 'links', 0, 'url']);
  assert.deepEqual(followPath(before, after, 'content/config.toml', ['author', 'avatar']), ['author', 'avatar']);
  assert.equal(followPath(after, before, cards, ['items', 0, 'image']), undefined);
  assert.equal(followId(before, after, `${papers}/1/author/0`), `${papers}/1/author/0`);
  assert.equal(followId(before, site([], ['x', 'a', 'b']), `${papers}/0/title`), `${papers}/1/title`);
  assert.equal(followId(before, site([], ['b']), `${papers}/0/title`), undefined);
  assert.equal(followId(before, after, 'content/blog/my.post.md/title'), 'content/blog/my.post.md/title');
  assert.equal(followId(before, after, 'menu/3'), 'menu/3');

  // A translation shows the list of the main language until it has its own
  const chinese = 'content_zh/projects.toml';
  const own = site(['one', 'two'], [], { [chinese]: items('zero', 'one', 'two') });
  assert.deepEqual(followPath(before, own, chinese, ['items', 1, 'image']), ['items', 2, 'image']);
});
