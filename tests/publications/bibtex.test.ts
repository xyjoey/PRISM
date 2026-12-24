import assert from 'node:assert/strict';
import { test } from 'node:test';
import { config, drawPaper, drawSite, publicationsPage } from './site.ts';

const papersIn = (bib: string, files: Record<string, string> = {}) => drawSite({ 'content/publications.bib': bib, ...files }).papers();
const paperWith = (fields: string, type = 'misc') => papersIn(`@${type}{key, ${fields}}`)[0];
const title = (text: string) => paperWith(`title = {${text}}`).title;

test('LaTeX in titles becomes the characters it stands for', () => {
  const cases: Record<string, string> = {
    'Nordstr{\\"o}m, Nordstr\\"om, Nordstr\\"{o}m': 'Nordström, Nordström, Nordström',
    "{\\'e} \\'{\\i} \\v{r} {\\v s} \\c{c} \\H{o} \\~n \\^o \\`a \\=u \\.z \\k{a} \\r{u}": 'é í ř š ç ő ñ ô à ū ż ą ů',
    'S{\\o}ren, {\\O}rsted, Stra\\ss e, \\L{}ukasz, {\\AA}berg, \\ae, \\i': 'Søren, Ørsted, Straße, Łukasz, Åberg, æ, ı',
    '1996--2022 --- a ``quoted\'\' word~here': '1996–2022 — a “quoted” word here',
    'R\\&D, 50\\%, \\$5, C\\#, a\\_b, \\{x\\}': 'R&D, 50%, $5, C#, a_b, {x}',
    'The {GPU} and {{NASA}} Reports': 'The GPU and NASA Reports',
    '"Only a Method": A Study': '"Only a Method": A Study',
    '\\foo{bar} and \\texttt{code} \\LaTeX': 'bar and code LaTeX',
    'x\\cite{other} y': 'x y',
    '\\textbf{Bold} H\\textsubscript{2}O': 'Bold H₂O',
    'From $5 to $10': 'From $5 to $10',
    '{\\ensuremath{\\Lambda}}CDM and M$_{\\ensuremath{\\odot}}$ at z{\\ensuremath{\\sim}}6 with H{\\ensuremath{\\alpha}}': 'ΛCDM and M⊙ at z∼6 with Hα',
    '\\ensuremath{x^2}, \\ensuremath{\\begin{a}}, {\\raisebox{-0.5ex}\\textasciitilde}5, \\alpha particles': 'x², a, ~5, α particles',
  };
  for (const [written, shown] of Object.entries(cases)) assert.equal(title(written), shown, written);
});

test('short formulas become text, and others stay as they are', () => {
  const cases: Record<string, string> = {
    '$x^2$ and $H_2$': 'x² and H₂',
    '$\\beta$-VAE in $O(n \\log n)$': 'β-VAE in O(n log n)',
    '$\\nu = \\frac{1}{3}$ at $10^{-6}$': 'ν = 1/3 at 10⁻⁶',
    '$\\mathbb{R}^n$, $\\hat{H}$, $\\sqrt{2n}$': 'ℝⁿ, Ĥ, √(2n)',
    '$x_i$, $T_{opt}$, $e^{i\\pi}$, $n^{-1/2}$, $x^{(1)}$, 5\\textsuperscript{th}': 'xᵢ, T_opt, e^(iπ), n^(−1/2), x⁽¹⁾, 5th',
    '$\\begin{matrix}a\\end{matrix}$': '$\\begin{matrix}a\\end{matrix}$',
  };
  for (const [written, shown] of Object.entries(cases)) assert.equal(title(written), shown, written);

  const { list } = drawPaper('abstract = {plain}', { 'content/publications.bib': '@misc{key, title = {In $x^2$ time}, year = {2025}}' });
  assert.match(list, /In <em>x<\/em><sup>2<\/sup> time/);
});

test('fields are found in any letter case and under their BibLaTeX names', () => {
  const paper = paperWith('Title = {T}, AUTHOR = {Ada Lovelace}, Date = {2024-03-15}, JournalTitle = {Nature}, Selected = {True}', 'Article');
  assert.deepEqual([paper.title, paper.authors[0].name, paper.year, paper.month, paper.day, paper.journal, paper.selected], ['T', 'Ada Lovelace', 2024, 3, 15, 'Nature', true]);
  assert.equal(paperWith('title = {T}, year = {2024}, date = {2025-06}').year, 2024);
  assert.deepEqual(['thesis', 'report', 'online', 'patent', 'dataset', 'unheardof'].map((type) => paperWith('title = {T}', type).type), ['thesis', 'technical-report', 'preprint', 'patent', 'dataset', 'other']);
});

test('papers are sorted by year and month, however they are written', () => {
  const months = ['dec', '{November}', '10', '"Sept."', '{1~Aug}', 'jul # "~4"', '{06}'];
  const bib = months.map((month, index) => `@misc{p${index}, title = {T}, year = {2024}, month = ${month}}`);
  assert.deepEqual(papersIn([...bib].reverse().join('\n')).map(({ month }) => month), [12, 11, 10, 9, 8, 7, 6]);
});

test('a paper without a year shows none', () => {
  const { list, papers } = drawSite({ 'content/publications.bib': '@article{key, title = {T}, author = {A}, journal = {Nature}, year = {in press}}' });
  assert.equal(papers()[0].year, undefined);
  assert.doesNotMatch(list, new RegExp(String(new Date().getFullYear())));
});

test('all kinds of names are put in reading order', () => {
  const names = paperWith(
    'title = {T}, author = {King, Jr., Martin Luther and van Beethoven, Ludwig and {Barnes and Noble} and family=Neumann, given=John, prefix=von and Doe, Jane$^{*}$ and Li, Wei\\textsuperscript{1,2} and others}',
  );
  assert.deepEqual(names.authors.map(({ name }) => name), ['Martin Luther King Jr.', 'Ludwig van Beethoven', 'Barnes and Noble', 'John von Neumann', 'Jane Doe', 'Wei¹,² Li']);
  assert.equal(names.authors[4].isCorresponding, true);
  assert.equal(names.moreAuthors, true);

  const more = paperWith('title = {T}, author = {张, 三 and Li, Xi and Ada Lovelace, PhD and Jiale Liu et al.}');
  assert.deepEqual([more.authors.map(({ name }) => name), more.moreAuthors], [['张三', 'Xi Li', 'Ada Lovelace PhD', 'Jiale Liu'], true]);
});

test('a paper that cannot be read is left out with a warning, and stops nothing', () => {
  const { papers, warnings } = drawSite({ 'content/publications.bib': '@article{good, title = {Good}}\n@article{bad title = {Bad}}\n@article{fine, title = {Fine}}' });
  assert.deepEqual(papers().map(({ title: name }) => name), ['Good', 'Fine']);
  assert.deepEqual(warnings.filter((warning) => /line 2: the paper "bad" .* left out/.test(warning)).length, 1);
});

test('each call of the engine gives all of its warnings, but each only once', () => {
  const broken = { 'content/publications.bib': '@article{bad title = {Bad}}' };
  assert.equal(drawSite(broken).warnings.length, 1);
  assert.equal(drawSite(broken).warnings.length, 1);
  assert.deepEqual(drawSite({}).warnings.filter((warning) => /left out/.test(warning)), []);
});

test('papers with the same key or none are still told apart', () => {
  const ids = papersIn('@misc{a, title = {1}}\n@misc{a, title = {2}}\n@misc{title = {3}}').map(({ id }) => id);
  assert.deepEqual(ids, ['a', 'a-2', 'paper-3']);
});

test('a volume that only gives data to its papers is not listed', () => {
  const papers = papersIn('@inproceedings{a, title = {Paper}, author = {A}, crossref = {b}}\n@proceedings{b, title = {Proc. of X}, year = {2020}}');
  assert.deepEqual(papers.map(({ title: name, conference, year }) => [name, conference, year]), [['Paper', 'Proc. of X', 2020]]);
  assert.match(papers[0].bibtex!, /^@inproceedings\{a, title[^]*\n\n@proceedings\{b, title = \{Proc/);
});

test('a volume that the owner edited or selected is a book of its own', () => {
  const chapter = '@incollection{c, title = {Chapter}, author = {Jiale Liu}, crossref = {b}}\n';
  const volume = (fields: string) => drawSite({ 'content/publications.bib': `${chapter}@book{b, title = {Book}, year = {2019}, ${fields}}` });
  const titles = (fields: string) => volume(fields).papers().map(({ title: name }) => name);

  assert.deepEqual(titles('editor = {Jane Doe}'), ['Chapter']);
  assert.deepEqual(titles('selected = {true}'), ['Chapter', 'Book']);
  assert.deepEqual(titles('editor = {Doe, Jane and Liu, Jiale}'), ['Chapter', 'Book']);
  assert.match(volume('editor = {Doe, Jane and Liu, Jiale}').list, /Edited by .*Jane Doe.*Jiale Liu/);
});

test('notes and paths of reference managers stay private', () => {
  const { pages } = drawPaper('file = {:C$\\backslash$:/Users/secret/x.pdf:pdf}, annote = {weak paper}, Mendeley-Groups = {To read}, owner = {secret}, bdsk-url-1 = {secret}, issn = {1234}', { 'content/publications.toml': `${publicationsPage}paper_pages = true\n` });
  for (const html of Object.values(pages)) assert.doesNotMatch(html, /secret|weak paper|To read/);
  assert.match(pages['publications/index.html'], /issn = \{1234\}/);
});

test('visitors copy the text of the author, without the fields and marks of PRISM', () => {
  const bib = `@string{jcp = "Journal of Physics"}
@Article{Key:1,
  selected   = {true},
  title      = "A {GPU} Study of Stra{\\ss}en",
  Author     = {Ada Lovelace#* and Alan Turing},  % ask him first
  % year = {1999},
  journal    = jcp,
  year       = 2024, month = jun,
  poster     = {a.pdf},
  badges     = {Oral}
}`;
  const [paper] = papersIn(bib, { 'content/publications.toml': `${publicationsPage}[[buttons]]\nfield = "poster"\n` });
  assert.equal(paper.bibtex, `@Article{Key:1,
  title      = "A {GPU} Study of Stra{\\ss}en",
  Author     = {Ada Lovelace and Alan Turing},
  journal = {Journal of Physics},
  year       = 2024, month = jun
}`);
});

test('the pictures of papers are files in public/papers/ or have an address', () => {
  const preview = (value: string) => paperWith(`title = {T}, preview = {${value}}`).preview;
  assert.deepEqual(['a.png', '{a b.png}', '/img/a.png', 'https://example.com/a.png', '2025/a.png', ''].map(preview), ['/papers/a.png', '/papers/a%20b.png', '/img/a.png', 'https://example.com/a.png', '/papers/2025/a.png', undefined]);
});

const highlighted = (author: string, files: Record<string, string> = {}) => papersIn(`@misc{key, title = {T}, author = {${author}}}`, files)[0].authors[0].isHighlighted;
const named = (name: string, more = '') => ({ 'content/config.toml': config.replace('name = "Jiale Liu"', `name = "${name}"\n${more}`) });

test('the owner is found by the whole name only', () => {
  for (const name of ['Jiale Liu', 'Liu, Jiale', 'JIALE LIU*#', 'Liu Jiale', 'Jiale Liu\\textsuperscript{1}', '{Jiale Liu}', '\\textbf{Jiale Liu}', 'Jiale Liu (co-first)']) assert.ok(highlighted(name), name);
  for (const name of ['Jiale Liuming', 'Xu Jiale Liu', 'J. Liu', 'Jiale']) assert.ok(!highlighted(name), name);
  assert.ok(!highlighted('Li Weiming', named('Li Wei')));
  assert.ok(!highlighted('Yasheng Wang', named('Sheng Wang')));
});

test('the owner is found by aliases, by both names in the title and by the entry in collaborators.toml', () => {
  const aliases = named('Jiale Liu', 'aliases = ["J. Liu", "刘嘉乐"]');
  for (const name of ['J. Liu', 'Liu, J.', '刘嘉乐', '刘 嘉乐', 'Jiale Liu']) assert.ok(highlighted(name, aliases), name);
  for (const own of ['San Zhang (张三)', '张三 San Zhang', 'San Zhang / 张三', 'Dr. San (Sam) Zhang 张三', 'San Zhang, Ph.D. | 张三']) {
    for (const name of ['San Zhang', 'Zhang, San', '张三', '张, 三']) assert.ok(highlighted(name, named(own)), `${name} is ${own}`);
    for (const name of ['Zhang', 'San Zhangsan', '张三丰']) assert.ok(!highlighted(name, named(own)), `${name} is not ${own}`);
  }
  assert.ok(highlighted('J. X. Liu', { 'content/collaborators.toml': '[[people]]\nname = "Jiale Liu"\naliases = ["J. X. Liu"]\n' }));
});
