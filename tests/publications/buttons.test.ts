import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Publication } from '../../engine/site/types/publication.ts';
import { config, drawPaper, publicationsPage } from './site.ts';

const urls = (paper: Publication) => Object.fromEntries(paper.links.map(({ field, url }) => [field, url]));
const labels = (paper: Publication) => paper.links.map(({ label }) => label);

/** The address behind the only button of a paper with this field. */
function address(field: string, value: string): string | undefined {
  const { paper } = drawPaper(`${field} = {${value}}`);
  assert.ok(paper.links.length <= 1);
  return paper.links[0]?.url;
}

const ALL = `video = {v.mp4}, slides = {s.pdf}, code = {https://c.org}, arxiv = {2401.00001}, url = {https://u.org}, doi = {10.1000/182}, pdf = {p.pdf}`;

test('the buttons of PRISM have a fixed order and are translated', () => {
  const { paper, paperZh } = drawPaper(ALL);
  assert.deepEqual(labels(paper), ['PDF', 'DOI', 'Paper', 'arXiv', 'Code', 'Slides', 'Video']);
  assert.deepEqual(labels(paperZh), ['PDF', 'DOI', '论文', 'arXiv', '代码', '幻灯片', '视频']);
  assert.ok(paper.links.every((link) => !('icon' in link)));
});

test('values become addresses', () => {
  const cases: Array<[field: string, value: string, url: string]> = [
    ['pdf', 'paper.pdf', '/pdf/paper.pdf'],
    ['pdf', 'My paper #2 (100%).pdf', '/pdf/My%20paper%20%232%20(100%25).pdf'],
    ['pdf', '论文.pdf', `/pdf/${encodeURIComponent('论文')}.pdf`],
    ['pdf', '2025/paper.pdf', '/pdf/2025/paper.pdf'],
    ['pdf', 'pdf/paper.pdf', '/pdf/paper.pdf'],
    ['pdf', 'public/pdf/paper.pdf', '/pdf/paper.pdf'],
    ['pdf', '/public/files/paper.pdf', '/files/paper.pdf'],
    ['pdf', '/pdf/2025.acl/paper.pdf', '/pdf/2025.acl/paper.pdf'],
    ['pdf', '2025.acl/paper.pdf', '/pdf/2025.acl/paper.pdf'],
    ['pdf', 'v1.final/paper.pdf', '/pdf/v1.final/paper.pdf'],
    ['pdf', 'mysite.top/paper.pdf', 'https://mysite.top/paper.pdf'],
    ['pdf', '163.com/paper.pdf', 'https://163.com/paper.pdf'],
    ['pdf', 'v1.final/paper.pdf', '/pdf/v1.final/paper.pdf'],
    ['pdf', '2024.emnlp.org/paper.pdf', 'https://2024.emnlp.org/paper.pdf'],
    ['pdf', 'example.ai/paper.pdf', 'https://example.ai/paper.pdf'],
    ['pdfUrl', 'paper.pdf', '/pdf/paper.pdf'],
    ['pdf', '/files/my paper.pdf', '/files/my%20paper.pdf'],
    ['pdf', '/files/my%20paper.pdf#page=2', '/files/my%20paper.pdf#page=2'],
    ['pdf', 'https://example.com/a?b=c&d', 'https://example.com/a?b=c&d'],
    ['PDF', 'HTTPS://example.com/a', 'HTTPS://example.com/a'],
    ['Slides', 'talk.pptx', '/slides/talk.pptx'],
    ['video', 'talk.mp4', '/video/talk.mp4'],
    ['code', 'github.com/me/repo', 'https://github.com/me/repo'],
    ['code', 'me.github.io', 'https://me.github.io'],
    ['code', 'www.example.de', 'https://www.example.de'],
    ['code', 'data.uni-example.de', 'https://data.uni-example.de'],
    ['code', 'myproject.page', 'https://myproject.page'],
    ['code', 'example.edu.ps/code.zip', 'https://example.edu.ps/code.zip'],
    ['code', 'example.com:8080/@me', 'https://example.com:8080/@me'],
    ['code', 'münchen.example', 'https://münchen.example'],
    ['code', 'analysis.v2.tar.gz', '/code/analysis.v2.tar.gz'],
    ['code', 'https://example.com/a https://example.com/b', 'https://example.com/a'],
    ['code', '\\url{https://example.com/a};\n \\url{https://example.com/b}', 'https://example.com/a'],
    ['code', 'https://example.com/a\n  /b', 'https://example.com/a/b'],
    ['code', '//example.com/a', 'https://example.com/a'],
    ['code', '\\url{https://example.com/a\\_b}', 'https://example.com/a_b'],
    ['doi', '10.1000/182', 'https://doi.org/10.1000/182'],
    ['doi', 'https://doi.org/10.1000/182', 'https://doi.org/10.1000/182'],
    ['doi', 'http://dx.doi.org/10.1000/182', 'https://doi.org/10.1000/182'],
    ['doi', 'doi:10.1000/182', 'https://doi.org/10.1000/182'],
    ['doi', 'https://example.com/paper', 'https://example.com/paper'],
    ['arxiv', '2401.00001v2', 'https://arxiv.org/abs/2401.00001v2'],
    ['arxiv', 'arXiv:2401.00001 [cs.LG]', 'https://arxiv.org/abs/2401.00001'],
    ['arxiv', 'math.GT/0309136', 'https://arxiv.org/abs/math.GT/0309136'],
    ['arxiv', 'arxiv.org/abs/2401.00001', 'https://arxiv.org/abs/2401.00001'],
  ];
  for (const [field, value, url] of cases) assert.equal(address(field, value), url, `${field} = {${value}}`);
});

test('anything else gives no button, but a warning', () => {
  const values = [
    'javascript:alert(1)', 'data:text/html,x', 'JavaScript:x.pdf', 'coming soon', 'mailto:me@example.com', 'me@example.com',
    'git@github.com:me/repo.git', '\\href{https://example.com/a.html}{link}', '../../talk.pdf', '/../talk.pdf', 'C:\\talks\\talk.pdf',
  ];
  for (const value of values) {
    const { paper, warnings } = drawPaper(`slides = {${value}}`);
    assert.deepEqual(paper.links, [], value);
    assert.match(warnings.join(), /slides = /);
  }
  assert.deepEqual(drawPaper('slides = {}').warnings, []);
});

test('eprint is an arXiv number only if the entry says so', () => {
  assert.equal(urls(drawPaper('eprint = {2401.00001}, archivePrefix = {arXiv}').paper).arxiv, 'https://arxiv.org/abs/2401.00001');
  assert.equal(urls(drawPaper('eprint = {2401.00001}, eprinttype = {arxiv}').paper).arxiv, 'https://arxiv.org/abs/2401.00001');
  assert.deepEqual(drawPaper('eprint = {123456}, eprinttype = {pubmed}').paper.links, []);
});

test('the url gets no button if another one leads to the same paper', () => {
  const same = [
    'doi = {10.1000/ABC}, url = {https://dx.doi.org/10.1000/abc}',
    'doi = {10.1016/S0140-6736(97)11096-0}, url = {https://doi.org/10.1016/S0140-6736%2897%2911096-0}',
    'doi = {10.1145/3}, url = {https://dl.acm.org/doi/10.1145/3}',
    'doi = {10.3389/fbioe.2024.1429574}, url = {https://www.frontiersin.org/articles/10.3389/fbioe.2024.1429574/full}',
    'doi = {10.1101/2020.01.01.123456}, url = {https://www.biorxiv.org/content/10.1101/2020.01.01.123456v1.full.pdf}',
    'doi = {10.48550/arXiv.2401.00001}, url = {https://arxiv.org/abs/2401.00001}',
    'arxiv = {2401.00001}, url = {http://arxiv.org/abs/2401.00001v3}',
    'eprint = {2401.00001}, archivePrefix = {arXiv}, url = {https://arxiv.org/pdf/2401.00001.pdf}',
    'pdf = {https://example.com/a.pdf}, url = {http://www.example.com/a.pdf}',
  ];
  for (const fields of same) assert.equal(urls(drawPaper(fields).paper).url, undefined, fields);

  const different = [
    'doi = {10.1145/3}, url = {https://dl.acm.org/doi/10.1145/33}',
    'doi = {10.1145/3}, url = {https://dl.acm.org/doi/10.1145/3.33}',
    'arxiv = {2401.00001}, url = {https://arxiv.org/abs/2401.00002}',
    'pdf = {https://openreview.net/pdf?id=a}, url = {https://openreview.net/forum?id=a}',
    'code = {https://example.com}, url = {https://example.com}',
  ];
  for (const fields of different) assert.ok(urls(drawPaper(fields).paper).url, fields);
});

const OWN = `${publicationsPage}
[[buttons]]
field = "Poster"
label = "Poster"
icon = "image"
[[buttons]]
field = "award"
icon = "🏆"
[[buttons]]
field = "code"
label = "Source"
icon = "/icons/my code.svg"
`;

test('own buttons follow, and the fields of the others can change', () => {
  const { paper } = drawPaper('award = {www.example.com}, POSTER = {a b.pdf}, video = {v.mp4}, code = {https://c.org}', { 'content/publications.toml': OWN });
  assert.deepEqual(
    paper.links.map(({ label, url, icon }) => [label, url, icon?.type]),
    [
      ['Source', 'https://c.org', 'image'],
      ['Video', '/video/v.mp4', undefined],
      ['Poster', '/poster/a%20b.pdf', 'svg'],
      ['Award', 'https://www.example.com', 'emoji'],
    ],
  );
});

test('a translation only names what it changes', () => {
  const fields = 'poster = {a.pdf}, award = {www.example.com}, code = {https://c.org}';
  const translated = drawPaper(fields, {
    'content/publications.toml': OWN,
    'content_zh/publications.toml':
      `${publicationsPage}[[buttons]]\nfield = "poster"\nlabel = "海报"\n[[buttons]]\nfield = "award"\nicon = "star"\n`,
  });
  assert.deepEqual(labels(translated.paper), ['Source', 'Poster', 'Award']);
  assert.deepEqual(labels(translated.paperZh), ['Source', '海报', 'Award']);
  assert.deepEqual(translated.paperZh.links.map(({ icon }) => icon?.type), ['image', 'svg', 'svg']);
  assert.deepEqual(translated.paperZh.links[1].icon, translated.paper.links[1].icon);

  const { paper, paperZh } = drawPaper(fields, { 'content/publications.toml': OWN });
  assert.deepEqual(paperZh.links, paper.links);
});

test('fields with another meaning cannot be buttons', () => {
  for (const field of ['title', 'Author', 'year', 'journal', 'abstract', 'selected', 'preview', 'status', 'eprint', 'two words', '']) {
    const { paper, warnings } = drawPaper('journal = {J}, abstract = {A}, note = {N}', { 'content/publications.toml': `${publicationsPage}[[buttons]]\nfield = "${field}"\n` });
    assert.deepEqual(paper.links, [], field);
    assert.equal(paper.journal, 'J');
    assert.match(warnings.join(), new RegExp(`"${field}"`));
  }
});

test('a button works on all pages with papers', () => {
  const menu = `${config}[[navigation]]\ntitle = "Preprints"\ntype = "page"\ntarget = "preprints"\nhref = "/preprints"\n`;
  const labelsWith = (preprints: string) => {
    const { papers } = drawPaper('poster = {a.pdf}', { 'content/config.toml': menu, 'content/publications.toml': OWN, 'content/preprints.toml': preprints });
    const both = [papers('en', 'publications')[0], papers('en', 'preprints')[0]];
    for (const { bibtex } of both) assert.doesNotMatch(bibtex!, /poster/);
    return both.map(labels);
  };
  assert.deepEqual(labelsWith(publicationsPage), [['Poster'], ['Poster']]);
  assert.deepEqual(labelsWith(`${publicationsPage}[[buttons]]\nfield = "poster"\nlabel = "Print"\n`), [['Poster'], ['Print']]);
});

test('values of the wrong kind do not stop the build', () => {
  const buttons = (text: string) => ({ 'content/publications.toml': `${publicationsPage}[[buttons]]\n${text}` });
  assert.deepEqual(drawPaper('poster = {a.pdf}', buttons('field = "poster"\nlabel = 5\nicon = false\n')).paper.links, [
    { field: 'poster', label: '5', url: '/poster/a.pdf' },
  ]);
  assert.deepEqual(labels(drawPaper('pdf = {a.pdf}', buttons('field = 3\n')).paper), ['PDF']);
  assert.deepEqual(labels(drawPaper('pdf = {a.pdf}', buttons('field = "constructor"\n')).paper), ['PDF']);
});

test('the BibTeX for visitors has no fields of PRISM', () => {
  const { paper } = drawPaper(
    `Pdf = {p.pdf}, pdfUrl = {p.pdf}, doi = {10.1000/182}, url = {https://u.org}, arxiv = {2401.00001}, eprint = {2401.00001},
     code = {https://c.org}, slides = {s.pdf}, video = {v.mp4}, status = {accepted}, POSTER = {a.pdf}, selected = {true}, volume = {1}`,
    { 'content/publications.toml': OWN },
  );
  const fields = [...paper.bibtex!.matchAll(/(\w+) = /g)].map((match) => match[1]);
  assert.deepEqual(fields, ['title', 'author', 'year', 'doi', 'url', 'arxiv', 'eprint', 'volume']);
});

test('files are found at the root of a domain and in a subfolder', () => {
  const { list } = drawPaper('pdf = {my paper.pdf}, poster = {a.pdf}', { 'content/publications.toml': OWN.replace('"image"', '"/icons/a b.png"') });
  const links = [...list.matchAll(/ (?:href|src)="([^"]+)"/g)].map((match) => match[1]);

  for (const root of ['https://example.com/', 'https://me.github.io/my-repo/']) {
    assert.deepEqual(
      links.map((link) => new URL(link, `${root}publications/`).href),
      ['pdf/my%20paper.pdf', 'poster/a.pdf', 'icons/a%20b.png'].map((file) => root + file),
    );
  }
  assert.equal(list.match(/<a /g)!.length, list.match(/target="_blank" rel="noopener noreferrer"/g)!.length);
});

test('buttons also work when the site is a single page', () => {
  const { pages } = drawPaper('poster = {a.pdf}', {
    'content/publications.toml': OWN,
    'content/config.toml': config.replace('one_page_mode = false', 'one_page_mode = true'),
  });
  assert.match(pages['index.html'], /href="\.\/poster\/a\.pdf"[^>]*><svg [^>]*aria-hidden="true".*?<\/svg>Poster<\/a>/);
});
