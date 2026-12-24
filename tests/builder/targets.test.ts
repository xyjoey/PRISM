import assert from 'node:assert/strict';
import { test } from 'node:test';
import { languagesOf } from '../../engine/builder/model/site.ts';
import { compact, findTarget, targetsOf, type Spot } from '../../engine/builder/model/targets.ts';
import { example } from './files.ts';

const [english] = languagesOf(example);
const targets = targetsOf(example, 'about', english);
const spots = (...texts: string[]): Spot[] => texts.map((text) => ({ text: compact(text) }));
const placeOf = (list: Spot[], inMenu = false) => findTarget(targets, list, inMenu)?.place;

test('a name under the photo leads to the settings', () => {
  assert.deepEqual(placeOf(spots('Ada Lovelace', 'Ada Lovelace Researcher Analytical Society')), { file: 'content/config.toml', path: ['author', 'name'] });
});

test('the same text means another place in the menu', () => {
  assert.deepEqual(placeOf(spots('About'), true), { file: 'content/config.toml', path: ['navigation', 0, 'title'] });
  assert.deepEqual(placeOf(spots('About')), { file: 'content/about.toml', path: ['sections', 0, 'title'] });
});

test('a paragraph leads to its line', () => {
  assert.deepEqual(placeOf(spots('Analytical Engine', 'I write programs for the Analytical Engine.')), { file: 'content/bio.md', line: 0 });
});

test('an author leads to the right paper', () => {
  assert.deepEqual(placeOf(spots('Ada Lovelace', 'Ada Lovelace', 'Music by Machine Ada Lovelace Proceedings of the Royal Society')), { file: 'content/publications.bib', paper: 1, field: 'author' });
});

test('a picture is found by its address', () => {
  assert.deepEqual(placeOf([{ text: '', address: compact('/ada.jpg') }]), { file: 'content/config.toml', path: ['author', 'avatar'] });
});
