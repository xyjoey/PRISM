import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config, drawPaper } from './site.ts';

const VENUE = 'journal = {Nature}, selected = {true}';

/** Text of the line with venue, year and status. */
const line = (html: string, before: string) => html.slice(html.indexOf(before)).split('</p>')[0].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const inList = (html: string) => line(html, '<p class="text-sm font-medium');
const onHome = (html: string) => line(html, '<p class="text-sm text-neutral-600 dark:text-neutral-500 mb-2"');

test('a status can be written in many ways', () => {
  const cases: Record<string, string[]> = {
    published: ['published', 'Published', ''],
    accepted: ['accepted', 'ACCEPTED', 'in press', 'In-Press'],
    'under-review': ['under-review', 'Under Review', 'under_review'],
    submitted: ['submitted'],
    'in-preparation': ['in-preparation', 'In preparation', 'IN_PREPARATION'],
    draft: ['Draft'],
    'Accepted with minor revisions': ['Accepted with minor revisions'],
    constructor: ['constructor'],
  };
  for (const [status, spellings] of Object.entries(cases)) {
    for (const spelling of spellings) assert.equal(drawPaper(`Status = {${spelling}}`).paper.status, status, spelling);
  }
});

test('the status follows the venue in the list and on the homepage', () => {
  const { list, home } = drawPaper(`${VENUE}, status = {under review}`);
  assert.equal(inList(list), 'Nature 2025 · Under review');
  assert.equal(onHome(home), 'Nature · Under review');
});

test('a published paper has no status line', () => {
  const { list, home } = drawPaper(`${VENUE}, status = {published}`);
  const without = drawPaper(VENUE);
  assert.deepEqual([list, home], [without.list, without.home]);
});

test('venue and year only show if the author gave them', () => {
  const noYear = (fields: string) => inList(drawPaper('', { 'content/publications.bib': `@misc{key, title = {T}, author = {A}, ${fields}}` }).list);
  assert.equal(noYear('status = {draft}'), 'Draft');
  assert.equal(noYear('status = {draft}, booktitle = {ICEX}'), 'ICEX · Draft');
  assert.equal(noYear('status = {draft}, year = {2026}'), '2026 · Draft');
});

test('a status that stands in place of the venue is not repeated', () => {
  assert.equal(inList(drawPaper('journal = {Under review}, status = {under-review}').list), 'Under review 2025');
});

test('the status is translated', () => {
  const chinese = { 'content/config.toml': config.replace('default_locale = "en"', 'default_locale = "zh"') };
  const labels = { accepted: '已录用', 'under-review': '审稿中', submitted: '已投稿', 'in-preparation': '准备中', draft: '草稿' };
  for (const [status, label] of Object.entries(labels)) {
    assert.equal(inList(drawPaper(`${VENUE}, status = {${status}}`, chinese).list), `Nature 2025 · ${label}`);
  }
});
