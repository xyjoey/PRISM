import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paperAddresses } from '../../engine/site/lib/paperAddress.ts';
import { checkContent } from '../../engine/schema/index.ts';
import { config, drawSite, publicationsPage, site } from './site.ts';

const BIB = `@article{DBLP:journals/x/Li24, title = {On $x^2$ & More}, author = {Lovelace, Ada# and Jiale Liu*}, journal = {Nature}, year = {2024}, month = mar,
  volume = {5}, number = {2}, pages = {12-34}, doi = {10.1000/182}, pdf = {a b.pdf}, abstract = {We square "things".}, keywords = {Squares, C++}, selected = {true}}
@misc{plain, title = {No Abstract}, author = {Jane Doe}, year = {2020}}`;
const PATH = 'publications/DBLP-journals-x-Li24/index.html';

const draw = (files: Record<string, string> = {}) => drawSite({ 'content/publications.bib': BIB, 'content/publications.toml': `${publicationsPage}paper_pages = true\nfilters = ["search", "keywords"]\n`, ...files });
const tags = (html: string) => [...html.matchAll(/<meta name="(citation_\w+)" content="([^"]*)"/g)].map(([, name, content]) => [name, content]);

test('papers only have pages of their own if the owner wants them', () => {
  assert.deepEqual(Object.keys(draw().pages).filter((page) => page.startsWith('publications/')).sort(), [PATH, 'publications/index.html', 'publications/plain/index.html']);

  const without = draw({ 'content/publications.toml': publicationsPage });
  assert.deepEqual(Object.keys(without.pages).filter((page) => page.startsWith('publications/')), ['publications/index.html']);
  assert.doesNotMatch(without.list, /<h3[^>]*><a/);
});

test('the check knows the pages of the papers', () => {
  const page = `${publicationsPage}paper_pages = true\n`;
  const bib = `${BIB}\n@misc{plain, title = {The Same Key}, author = {Jane Doe}, year = {2019}}\n@misc{, title = {No Key}, author = {Jane Doe}, year = {2018}}`;
  const { pages } = draw({ 'content/publications.bib': bib });
  const links = Object.keys(pages).filter((name) => /^(zh\/)?publications\/./.test(name)).map((name) => `/${name.replace(/index\.html$/, '')}`);
  assert.ok(links.length > 8);

  const missing = (publications: string) => {
    const files = { ...site, 'content/publications.bib': bib, 'content/publications.toml': publications, 'content/cv.toml': 'type = "text"\ntitle = "CV"\nsource = "cv.md"\n', 'content/config.toml': `${config}\n[[navigation]]\ntitle = "CV"\ntype = "page"\ntarget = "cv"\nhref = "/cv"\n`, 'content/cv.md': [...links, '/publications/other'].map((link) => `[A](${link})`).join('\n') };
    return checkContent(files, { publicFiles: {} }).filter(({ code, file }) => /^public-/.test(code) && file === 'content/cv.md').map(({ params }) => params?.value);
  };
  assert.deepEqual(missing(page), ['/publications/other']);
  assert.ok(missing(publicationsPage).length > 6);
});

test('titles lead to the page, from the list and from the homepage', () => {
  const { list, home } = draw();
  assert.match(list, /<h3[^>]*><a class="[^"]*" href="\.\.\/publications\/DBLP-journals-x-Li24\/">On /);
  assert.match(home, /<h3[^>]*><a class="[^"]*" href="\.\/publications\/DBLP-journals-x-Li24\/">On /);
});

test('the page shows everything about the paper', () => {
  const html = draw().pages[PATH];
  const body = html.split('<script id="prism-data"')[0];
  assert.match(html, /<title>On x² &amp; More \| Example<\/title>/);
  assert.match(html, /<meta property="og:title" content="On x² &amp; More"\/>/);
  for (const piece of ['We square', '5(2), 12–34', 'href="../../pdf/a%20b.pdf"', 'href="https://doi.org/10.1000/182"', 'DBLP:journals/x/Li24', 'href="../../publications/"', 'href="../../publications/?keyword=C%2B%2B"']) {
    assert.ok(body.includes(piece), piece);
  }
});

test('the page of a book names its series, and that of a paper keeps the paragraphs of its abstract', () => {
  const { pages } = draw({ 'content/publications.bib': `@book{a, title = {T}, publisher = {Springer}, series = {Graduate Texts}, volume = {252}, year = {2010}, note = {Second edition},
    abstract = {One line\nand the next.\n\nThe $x^2$ law.}}\n@inproceedings{b, title = {T}, booktitle = {ICML}, series = {PMLR}, volume = {5}, pages = {1-9}}\n@patent{c, title = {T}, number = {GB1}}` });
  const details = (key: string) => pages[`publications/${key}/index.html`].match(/<span class="block mt-1[^>]*>([^<]*)</)![1];
  assert.deepEqual(['a', 'b', 'c'].map(details), ['Graduate Texts, vol. 252', 'PMLR, vol. 5, 1–9', 'GB1']);
  assert.match(pages['zh/publications/a/index.html'], /Graduate Texts, 第 252 卷/);

  const book = pages['publications/a/index.html'];
  assert.match(book, /<p[^>]*>One line\sand the next\.<\/p><p[^>]*>The <em>x<\/em><sup>2<\/sup> law\.<\/p>/);
  assert.match(book, /<meta name="description" content="One line and the next\. The x² law\."\/>/);
});

test('Google Scholar gets its tags, but only from pages with an abstract', () => {
  const { pages } = draw({ 'content/config.toml': config.replace('[site]', '[site]\nurl = "https://me.example/home/"') });
  assert.deepEqual(tags(pages[PATH]), [
    ['citation_title', 'On x² &amp; More'],
    ['citation_author', 'Ada Lovelace'],
    ['citation_author', 'Jiale Liu'],
    ['citation_publication_date', '2024/3'],
    ['citation_journal_title', 'Nature'],
    ['citation_volume', '5'],
    ['citation_issue', '2'],
    ['citation_firstpage', '12'],
    ['citation_lastpage', '34'],
    ['citation_doi', '10.1000/182'],
    ['citation_pdf_url', 'https://me.example/home/pdf/a%20b.pdf'],
  ]);
  const pagesOf = (pages: string) => tags(draw({ 'content/publications.bib': `@article{a, title = {T}, abstract = {A}, pages = {${pages}}}` }).pages['publications/a/index.html']).filter(([name]) => /page$/.test(name)).map(([, content]) => content);
  assert.deepEqual(['12:1--12:20', 'S12-S15', '7', '1--2, 5--6'].map(pagesOf), [['12:1', '12:20'], ['S12', 'S15'], ['7'], []]);

  for (const page of ['publications/plain/index.html', 'publications/index.html', 'index.html']) assert.deepEqual(tags(pages[page]), [], page);
  assert.ok(!tags(draw().pages[PATH]).some(([name]) => name === 'citation_pdf_url'));
});

test('each citation key has a safe address that stays when other papers come', () => {
  const keys = ['li2024', 'smith.2024', 'Müller:2020', 'a/b', 'a:b', '张三2024', '李四2024', 'Li2024', 'c_d', '...', '../../etc'];
  const addresses = paperAddresses(keys);
  assert.deepEqual(['smith.2024', 'Müller:2020', 'c_d', '../../etc'].map((key) => addresses.get(key)), ['smith-2024', 'Muller-2020', 'c_d', 'etc']);
  assert.equal(new Set([...addresses.values()].map((address) => address.toLowerCase())).size, keys.length);
  for (const address of addresses.values()) assert.match(address, /^[\w-]+$/);
  assert.deepEqual(['张三2024', 'a/b'].map((key) => paperAddresses([...keys].reverse()).get(key)), ['张三2024', 'a/b'].map((key) => addresses.get(key)));
  assert.equal(paperAddresses(['张三2024']).get('张三2024'), addresses.get('张三2024'));
});
