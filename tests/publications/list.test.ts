import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressWith, everything, filterPapers, groupPapers, orderPapers, readChoice } from '../../engine/site/lib/paperList.ts';
import type { Publication } from '../../engine/site/types/publication.ts';
import { drawPaper, drawSite, publicationsPage } from './site.ts';

const BIB = `
@article{a, title = {Étude of Quantum Chaos}, author = {Ada Lovelace and Jiale Liu}, journal = {Nature Physics}, year = {2023}, month = jan, keywords = {Chaos, Physics}, badges = {Best Paper}}
@inproceedings{b, title = {Graphs}, author = {Kurt Nordstr{\\"o}m}, booktitle = {Conference on Learning}, series = {ICLR '24}, year = {2024}, keywords = {Graphs}}
@article{c, title = {Water: H$_2$O}, author = {A One and B Two and C Three and Jiale Liu and E Five}, venue_short = {PRL}, journal = {Physical Review Letters}, year = {2023}, month = dec}
@misc{d, title = {Draft}, author = {Jane Doe}, status = {draft}}
`;

const draw = (options = '', files: Record<string, string> = {}) => drawSite({ 'content/publications.bib': BIB, 'content/publications.toml': `${publicationsPage}${options}`, ...files });
const papers = draw().papers();
const keys = (list: Publication[]) => list.map(({ id }) => id).join('');
const titles = (html: string) => [...html.matchAll(/<h([23])[^>]*>(.*?)<\/h\1>/g)].map((match) => match[2].replace(/<[^>]*>/g, ''));

test('the search looks at title, authors, venue, year, keywords and badges', () => {
  const found = (query: string) => keys(filterPapers(papers, { ...everything, query }));
  assert.equal(found(''), 'dbca');
  assert.deepEqual(['etude', 'LOVELACE', 'nordstrom', 'nature phys', 'iclr', '2023', 'best paper', 'h2o', 'liu 2023 chaos', 'nothing here'].map(found), ['a', 'a', 'b', 'a', 'b', 'ca', 'a', 'c', 'a', '']);
});

test('the search does not need special letters, dashes and quotes', () => {
  const { papers: list } = drawSite({ 'content/publications.bib': '@misc{a, title = {The Fokker--Planck Equation and Maxwell’s “Demon”}, author = {Łukasz Weiß and Søren Kjær}}' });
  for (const query of ['lukasz', 'Łukasz', 'weiss', 'soren kjaer', 'fokker-planck', 'fokker–planck', "maxwell's", '"demon"']) assert.equal(keys(filterPapers(list(), { ...everything, query })), 'a', query);
});

test('the search finds words of the summary and the abstract', () => {
  const { papers: list } = drawSite({ 'content/publications.bib': '@misc{a, title = {A}, description = {About Lindblad equations}, abstract = {Matrices of low rank}}\n@misc{b, title = {B}, note = {Talk in Rome}}' });
  assert.deepEqual(['lindblad', 'low rank', 'rome'].map((query) => keys(filterPapers(list(), { ...everything, query }))), ['a', 'a', 'b']);
});

test('filters work together, and a paper without a year belongs to no year', () => {
  const found = (choice: object) => keys(filterPapers(papers, { ...everything, ...choice }));
  assert.equal(found({ year: '2023' }), 'ca');
  assert.equal(found({ year: '2023', keyword: 'chaos' }), 'a');
  assert.equal(found({ type: 'conference' }), 'b');
  assert.equal(found({ year: String(new Date().getFullYear()) }), '');
});

test('the address keeps the choice, but only for filters that the page has', () => {
  const choice = { ...everything, query: 'ada & bob', keyword: 'C++' };
  const address = addressWith('https://me.example/publications/?year=2020&x=1#top', choice);
  assert.equal(address, 'https://me.example/publications/?x=1&q=ada+%26+bob&keyword=C%2B%2B#top');
  assert.deepEqual(readChoice(new URL(address).search, ['search', 'keywords']), choice);
  assert.deepEqual(readChoice('?q=ada&year=2020&type=book', ['search']), { ...everything, query: 'ada' });
  assert.deepEqual(readChoice('?year=2020', []), everything);
});

test('papers without a year always come before the newest', () => {
  const { papers: list } = drawSite({ 'content/publications.bib': '@misc{a, title = {A}, year = {2010}}\n@misc{b, title = {B}}\n@misc{c, title = {C}, year = {2999}}' });
  assert.equal(keys(list()), 'bca');
  assert.equal(keys(orderPapers(list(), 'oldest')), 'acb');
});

test('papers can have another order and headings', () => {
  assert.deepEqual(['newest', 'oldest', 'file'].map((order) => keys(orderPapers(papers, order as 'newest'))), ['dbca', 'acbd', 'abcd']);
  const groups = (options: object) => groupPapers(papers, options).map(({ name, papers: members }) => `${name}:${keys(members)}`);
  assert.deepEqual(groups({ group_by: 'year' }), ['undated:d', '2024:b', '2023:ca']);
  assert.deepEqual(groups({ group_by: 'type' }), ['journal:ca', 'conference:b', 'preprint:d']);
  assert.deepEqual(titles(draw('group_by = "year"\n').list), ['Without a year', 'Draft', '2024', 'Graphs', '2023', 'Water: H2O', 'Étude of Quantum Chaos']);
});

test('numbers count up or down', () => {
  const numbers = (options: string) => [...draw(options).list.matchAll(/tabular-nums">(\d+)<!-- -->\.<\/div>/g)].map((match) => match[1]).join('');
  assert.deepEqual(['', 'numbering = "up"\n', 'numbering = "down"\n'].map(numbers), ['', '1234', '4321']);
});

test('long author lists show the first names and the owner', () => {
  const authors = (options: string) => draw(options).list.match(/Water.*?<p[^>]*>(.*?)<\/p>/)![1].replace(/<[^>]*>/g, '');
  assert.equal(authors(''), 'A One, B Two, C Three, Jiale Liu, E Five');
  assert.equal(authors('max_authors = 2\n'), 'A One, B Two, …, Jiale Liu, +1 more'.replace('+1', '+2'));
  assert.equal(authors('max_authors = 5\n'), authors(''));

  const many = (options: string) => draw(options, { 'content/publications.bib': `@article{a, title = {T}, author = {${Array.from({ length: 100 }, (_, index) => `N${index} Name`).join(' and ')}}}` }).list.match(/N\d+ Name/g)!.length;
  assert.deepEqual(['', 'max_authors = 50\n', 'max_authors = 100\n'].map(many), [30, 50, 100]);
});

test('venues can be short, and pictures can be left out', () => {
  assert.doesNotMatch(draw().list, /PRL|ICLR/);
  const { list } = draw('short_venues = true\n');
  assert.match(list, /PRL/);
  assert.match(list, /ICLR &#x27;24/);
  assert.match(list, /Nature Physics/);

  const venue = (fields: string) => drawPaper(fields, { 'content/publications.toml': `${publicationsPage}short_venues = true\n` }, 'inproceedings').list.match(/mb-3">([^<]*)</)![1].trim();
  assert.equal(venue("booktitle = {Knowledge Discovery}, series = {KDD '25}"), 'KDD &#x27;25');
  assert.equal(venue('booktitle = {MICCAI 2025}, series = {Lecture Notes in Computer Science}'), 'MICCAI 2025');
  assert.equal(venue('booktitle = {Learning}, series = {LNCS 2}'), 'Learning 2025');

  const picture = { 'content/publications.bib': '@misc{a, title = {T}, preview = {a.png}}' };
  assert.deepEqual(['', 'previews = "square"\n', 'previews = "whole"\n', 'previews = "none"\n'].map((options) => draw(options, picture).list.match(/aspect-square|object-contain|object-cover/)?.[0]), ['object-cover', 'aspect-square', 'object-contain', undefined]);
});

test('a translated page has the options of the default language, unless it has its own', () => {
  const zh = (options: string) => draw('group_by = "year"\nnumbering = "up"\nfilters = []\n', { 'content_zh/publications.toml': `${publicationsPage}${options}` }).options('zh');
  assert.deepEqual([zh('').group_by, zh('').numbering, zh('').filters], ['year', 'up', []]);
  assert.deepEqual([zh('group_by = "type"\n').group_by, zh('group_by = "type"\n').numbering], ['type', 'up']);
});

test('the owner chooses what visitors can search and filter', () => {
  const page = (options: string) => draw(options).pages['publications/index.html'].split('<script id="prism-data"')[0];
  assert.match(page(''), /<input [^>]*placeholder="Search publications/);
  assert.doesNotMatch(page('filters = []\n'), /<input|Filters/);
  assert.doesNotMatch(page('filters = ["search"]\n'), /Filters/);
  assert.doesNotMatch(page(''), /#<!-- -->Chaos/);
  assert.match(page('filters = ["keywords"]\n'), /#<!-- -->Chaos/);
});

test('badges get text and colour from any page or config.toml, and a translation', () => {
  const badge = (label: string, color = '') => `[[badges]]\nname = "best  paper"\nlabel = "${label}"\n${color && `color = "${color}"\n`}`;
  const { papers: list, list: html, warnings } = draw(badge('Best Paper Award', 'gold'), { 'content_zh/config.toml': badge('最佳论文') });
  assert.deepEqual(list()[3].badges, [{ label: 'Best Paper Award', color: 'gold' }]);
  assert.deepEqual(list('zh')[3].badges, [{ label: '最佳论文', color: 'gold' }]);
  assert.match(html, /--badge:gold[^>]*>Best Paper Award</);
  assert.deepEqual(warnings, []);

  assert.deepEqual(papers[3].badges, [{ label: 'Best Paper', color: 'var(--accent)' }]);
  const { papers: wrong, warnings: about } = draw(badge('X', 'red; background: url(//example.com)'));
  assert.equal(wrong()[3].badges![0].color, 'var(--accent)');
  assert.match(about.join(), /colour "red; background/);
});
