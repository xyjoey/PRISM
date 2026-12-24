// Papers without buttons of their own, co-author pages or a status keep the exact HTML of PRISM 1.3.4.
// The two .html files were written by the engine of commit 631389d from unchanged/publications.bib.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { drawSite } from './site.ts';

const read = (name: string) => fs.readFileSync(path.join(import.meta.dirname, 'unchanged', name), 'utf8');
const site = drawSite({ 'content/publications.bib': read('publications.bib') });

test('the list of papers is the same', () => assert.equal(site.list, read('list.html').trimEnd()));
test('the selected papers on the homepage are the same', () => assert.equal(site.home, read('home.html').trimEnd()));
test('a site without the new files gets no warnings', () => assert.deepEqual(site.warnings, []));

test('the BibTeX for visitors is the same', () => {
  assert.equal(
    site.papers()[0].bibtex,
    `@article{journal,
  title = {A {Title} with \\textit{Italics}},
  author = {Jiale Liu and Smith, John and Sarah O'Connor},
  year = {2025},
  month = {jun},
  journal = {Annals of Examples},
  doi = {10.1000/182},
  abstract = {Abstract.}
}`,
  );
});
