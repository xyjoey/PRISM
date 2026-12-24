import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinBadges, knownBadges, setBadgeColour, splitBadges, toggleBadge } from '../../engine/builder/model/badges.ts';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';

const files: ProjectFiles = {
  assets: {},
  texts: {
    'content/config.toml': '[site]\ntitle = "Ada"\n\n# My badges\n[[badges]]\nname = "Oral"\ncolor = "green" # calm\n',
    'content/publications.toml': 'type = "publication"\n\n[[badges]]\nname = "best"\nlabel = "Best Paper"\n',
    'content/publications.bib': '@article{a,\n  title = {A},\n  badges = {oral, {Demo, live}}\n}\n',
    'content/talks.toml': 'type = "card"\n\n[[items]]\ntitle = "Talk"\nbadges = ["Invited"]\n',
    'content/blog/a.md': '---\ntitle: A\nbadges: [Series]\n---\nText\n',
  },
};

test('every badge of the website can be chosen, wherever it is used', () => {
  assert.deepEqual(knownBadges(files).map(({ name, label, colour }) => [name, label, colour]), [
    ['Oral', undefined, 'green'], ['best', 'Best Paper', undefined], ['Demo, live', undefined, undefined], ['Invited', undefined, undefined], ['Series', undefined, undefined],
  ]);
});

test('a badge of another language is not offered', () => {
  const site: ProjectFiles = { ...files, texts: { ...files.texts, 'content_zh/talks.toml': 'type = "card"\n\n[[items]]\ntitle = "报告"\nbadges = ["特邀"]\n' } };
  const offered = (folder: string) => knownBadges(site, folder).map(({ name }) => name).slice(2);
  assert.deepEqual(offered('content'), ['Demo, live', 'Invited', 'Series']);
  assert.deepEqual(offered('content_zh'), ['Demo, live', 'Series', '特邀']);
  // A translation without badges has those of the original
  const untold = { ...site, texts: { ...site.texts, 'content_zh/talks.toml': 'type = "card"\n' } };
  assert.deepEqual(knownBadges(untold, 'content_zh').map(({ name }) => name).slice(2), ['Demo, live', 'Invited', 'Series']);
});

test('a badge gets its colour where it is defined, or a new block in the settings', () => {
  const [oral, demo] = [setBadgeColour(files, 'ORAL', '#aa0000'), setBadgeColour(files, 'Demo, live', '#0000aa')].map(({ texts }) => texts['content/config.toml']);
  assert.match(oral, /# My badges\n\[\[badges\]\]\nname = "Oral"\ncolor = "#aa0000" # calm/);
  assert.match(demo, /# calm\n+\[\[badges\]\]\nname = "Demo, live"\ncolor = "#0000aa"/);
});

test('the text in a paper keeps names with commas together', () => {
  assert.deepEqual(splitBadges('Oral, {Demo, live}；最佳论文'), ['Oral', 'Demo, live', '最佳论文']);
  assert.equal(joinBadges(['Oral', 'Demo, live']), 'Oral, {Demo, live}');
  assert.deepEqual(toggleBadge(['Oral', 'Best'], 'oral'), ['Best']);
});
