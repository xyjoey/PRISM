import assert from 'node:assert/strict';
import { test } from 'node:test';
import { originOf, placeOf } from '../../engine/builder/model/places.ts';
import { languagesOf } from '../../engine/builder/model/site.ts';
import type { Origin } from '../../engine/site/lib/origin.ts';
import { blogSite, withTexts } from './big-changes.ts';
import { example } from './files.ts';

const [english] = languagesOf(example);
const chinese = { folder: 'content_zh' };

test('settings that a translation can have are edited there, and the others once for all languages', () => {
  assert.deepEqual(placeOf(blogSite, chinese, ['config.toml', 'author', 'name']), { file: 'content_zh/config.toml', path: ['author', 'name'] });
  assert.deepEqual(placeOf(blogSite, chinese, ['config.toml', 'theme', 'accent']), { file: 'content/config.toml', path: ['theme', 'accent'] });
  assert.deepEqual(placeOf(example, english, ['about.toml', 'sections', 0, 'title'], { word: 'About', before: 0 }), { file: 'content/about.toml', path: ['sections', 0, 'title'], word: 'About', before: 0 });
});

test('a file without a translation is edited where it is, and a post offers one', () => {
  assert.deepEqual(placeOf(example, chinese, ['news.toml', 'news', 0, 'date']), { file: 'content/news.toml', path: ['news', 0, 'date'] });
  assert.deepEqual(placeOf(blogSite, chinese, ['blog/notes.md', 'title']), { file: 'content_zh/blog/notes.md', path: ['title'] });
  assert.deepEqual(placeOf(example, english, ['bio.md'], { line: 2, word: 'write', before: 1 }), { file: 'content/bio.md', line: 2, word: 'write', before: 1 });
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
