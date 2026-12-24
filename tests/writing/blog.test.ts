import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { formatDate, readDate } from '../../engine/site/lib/dates.ts';
import { listPosts } from '../../engine/site/lib/postFiles.ts';
import { siteAddress } from '../../engine/site/lib/siteAddress.ts';
import { drawBlog, drawSite } from './site.ts';

const post = (settings: string, body = 'Text') => `---\n${settings}\n---\n${body}\n`;
const titles = (posts: Array<{ title: string }>) => posts.map(({ title }) => title);

describe('list of posts', () => {
  test('shows the newest first, pinned ones before them, and those without a date last', () => {
    const { list } = drawBlog({
      'a.md': post('title: A\ndate: 2024-05-01'),
      'b.md': post('title: B\ndate: 2025年3月2日'),
      'c.md': '# C *itself*\n\nText',
      'd.md': post('title: D\ndate: May 2, 2023\npinned: true'),
      '2024-06-01-e.md': post('title: E'),
    });
    assert.deepEqual(titles(list().posts), ['D', 'B', 'E', 'A', 'C itself']);
    assert.deepEqual(list().posts.map(({ date }) => date), ['May 2, 2023', 'March 2, 2025', 'June 1, 2024', 'May 1, 2024', undefined]);
  });

  test('has ten posts on each page', () => {
    const posts = Object.fromEntries(Array.from({ length: 21 }, (_, index) => [`p${index}.md`, post(`date: ${2000 + index}\ntags: [X]`)]));
    const { addresses, list } = drawBlog(posts);
    assert.deepEqual(addresses.filter((address) => !address.startsWith('p') || address.includes('page')), ['', 'page/2', 'page/3', 'tags/x', 'tags/x/page/2', 'tags/x/page/3']);
    assert.deepEqual([list().posts.length, list('page/3/').posts.length, list('page/2/').pages], [10, 1, ['/notes', '/notes/page/2', '/notes/page/3']]);
  });

  test('can be cards, or one line for each post below its year, and can have another length', () => {
    const page = (fields: string) => ({ 'content/notes.toml': `type = "blog"\nsource = "posts"\n${fields}\n` });
    const posts = Object.fromEntries(['2023-05-01', '2025-11-18', '2025-12-02', '2024'].map((date, index) => [`p${index}.md`, post(`title: ${date}\ndate: ${date}\npinned: ${index === 0}`)]));

    const years = drawBlog({ ...posts, 'z.md': post('title: Z') }, {}, page('layout = "years"\nper_page = 2')).list();
    assert.deepEqual(years.posts.map(({ year, date }) => [year, date]), [['2025', 'Dec 2'], ['2025', 'Nov 18'], ['2024', ''], ['2023', 'May 1'], [undefined, undefined]]);
    const cards = drawBlog(posts, {}, page('layout = "cards"\nper_page = 3')).list();
    assert.deepEqual([cards.layout, titles(cards.posts), cards.pages.length], ['cards', ['2023-05-01', '2025-12-02', '2025-11-18'], 2]);
    assert.equal(drawBlog(posts, {}, page('layout = "grid"\nper_page = 0')).list().layout, 'list');
  });

  test('has a title, a description and an address of its own for each page and each tag', () => {
    const posts = Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`p${index}.md`, post(`date: ${2000 + index}\ntags: [X${index ? '' : ', Y'}]`)]));
    const { pages } = drawBlog(posts);
    const headOf = (page: string) => [/<title>([^<]*)/, /og:title" content="([^"]*)/, /og:url" content="([^"]*)/, /name="description" content="([^"]*)/, /name="robots" content="([^"]*)/].map((tag) => page.match(tag)?.[1]);
    const home = 'https://ada.example.org/home/';
    assert.deepEqual(headOf(pages['notes/page/2/index.html']), ['Notes · Page 2 of 2 | Ada', 'Notes · Page 2 of 2', `${home}notes/page/2/`, undefined, undefined]);
    assert.deepEqual(headOf(pages['notes/tags/x/index.html']), ['X | Notes | Ada', 'X · Notes', `${home}notes/tags/x/`, 'Posts about X', undefined]);
    assert.equal(headOf(pages['notes/tags/y/index.html'])[4], 'noindex, follow', 'one post says it better itself');
    assert.doesNotMatch(pages['sitemap.xml'], /tags\/y/);
  });

  test('can be searched when it is long', () => {
    const posts = Object.fromEntries(Array.from({ length: 15 }, (_, index) => [`p${index}.md`, post(`title: Post ${index}\ndate: ${2000 + index}`)]));
    const { pages, list } = drawBlog({ ...posts, 'p0.md': post('title: A <b> & $x^2$\ndate: 2025-01-02\ntags: [Physics]\ndescription: "</script> R&D"', '## Méthode *one* & $y^2$'), 'zh:p0.md': post('title: 甲') });
    const [first, ...others] = JSON.parse(pages['notes/search.json']);
    assert.deepEqual([first.title, first.href, first.date, others.length], ['A <b> & x²', '/notes/p0', 'Jan 2, 2025', 14]);
    assert.equal(first.summary, '</script> R&D');
    assert.doesNotMatch(pages['notes/search.json'], /<\/script>/);
    assert.match(first.words, /Physics[^]*Méthode one & y²/);
    assert.equal(JSON.parse(pages['zh/notes/search.json'])[0].title, '甲');
    assert.match(list().search!, /^\/notes\/search\.json\?v=\w+$/);
    assert.match(list('', 'zh').search!, /^\/zh\/notes\/search\.json\?v=/);
    assert.notEqual(list().search, drawBlog({ ...posts, 'p1.md': post('title: Changed') }).list().search);

    const short = drawBlog(Object.fromEntries(Object.entries(posts).slice(1)));
    assert.deepEqual([short.list().search, short.pages['notes/search.json']], [undefined, undefined]);
  });

  test('shows a tag of another language in the language of the visitor', () => {
    const { list } = drawBlog({
      'a.md': post('title: A\ndate: 2025-01-02\ntags: [Physics, Notes]'),
      'zh:a.md': post('title: 甲\ntags: [物理, 随笔]'),
      'b.md': post('title: B\ndate: 2024\ntags: [Physics, Notes, X]'),
      'zh:b.md': post('title: 乙\ntags: [其他]'),
    });
    const { tag, posts, tags } = list('tags/physics/', 'zh');
    assert.deepEqual([tag, titles(posts), titles(tags)], [{ title: '物理', href: '/notes/tags/物理', count: 1 }, ['甲'], ['物理', '随笔', '其他']]);
    assert.equal(posts[0].date, '2025年1月2日');
    // Nothing takes the place of this one
    assert.deepEqual([list('tags/x/', 'zh').tag, titles(list('tags/x/', 'zh').posts)], [{ title: 'X', href: '/notes/tags/x', count: 1 }, ['乙']]);
  });

  test('leads to the other pages of a tag that only another language has', () => {
    const posts = Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`p${index}.md`, post(`title: ${index}\ndate: ${2000 + index}\ntags: [Diary]`)]));
    const { list, pages, addresses } = drawBlog({ ...posts, 'zh:p0.md': post('title: 甲\ntags: [日记]') });
    assert.deepEqual([list('tags/日记/').tag?.title, list('tags/日记/').posts.length, list('tags/日记/').pages], ['Diary', 10, ['/notes/tags/diary', '/notes/tags/diary/page/2']]);
    assert.deepEqual(addresses.filter((address) => address.startsWith('tags')), ['tags/diary', 'tags/diary/page/2', 'tags/日记']);
    assert.match(pages['notes/tags/日记/index.html'], /<link rel="canonical" href="https:\/\/ada\.example\.org\/home\/zh\/notes\/tags\/%E6%97%A5%E8%AE%B0\/"\/>/);
  });

  test('has pages in every language, also if a translation has shorter ones or its own tags', () => {
    const posts = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`p${index}.md`, post(`title: ${index}\ntags: [A, B, C]`)]));
    const own = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [`zh:p${index}.md`, post(`title: 第 ${index} 篇\ntags: [${index % 2 ? '奇' : '偶'}]`)]));
    const { pages, list } = drawBlog({ ...posts, ...own }, {}, { 'content_zh/notes.toml': 'per_page = 4\n' });
    assert.deepEqual([list('page/3/', 'zh').posts.length, list('page/3/').posts.length, list('tags/奇/page/2/', 'zh').posts.length], [4, 2, 2]);
    for (const [file, page] of Object.entries(pages)) if (file.endsWith('index.html') && !file.startsWith('404')) assert.match(page, /<link rel="canonical" href="https:/, file);
  });

  test('says so when it is empty', () => {
    assert.match(drawBlog({}).pages['notes/index.html'], /There are no posts yet\./);
  });

  test('takes the summary from the settings or the first paragraph', () => {
    const { list } = drawBlog({ 'a.md': post('date: 2025\ndescription: Short.', '## H\n\nLong'), 'b.md': post('date: 2024', `## H\n\n![x](/x.png)\n\n[One](/cv) $x$ ${'word '.repeat(80)}`) });
    assert.equal(list().posts[0].summary.html, 'Short.');
    assert.match(list().posts[1].summary.html, /^One <span class="katex">.+<\/span> (word ){30,40}word…$/);
  });

  test('draws formulas in summaries and in the table of contents, and writes them as signs for feeds and link previews', () => {
    const { list, text, pages } = drawBlog({
      'a.md': post('title: A\ndate: 2025', 'Let $\\hat\\tau_n$ be **the** estimator for $n$ [units](/cv).[^1]\n\n## Setup with $\\mathbb{R}^n$ and [`code`](/cv)\n\n[^1]: Note'),
      'b.md': post('title: B\ndate: 2024\ndescription: "2025. The rate $n^{-1/2}$ is **sharp**"'),
    });
    const [a, b] = list().posts.map(({ summary }) => summary.html);
    assert.match(a, /^Let <span class="katex">.+<\/span> be <strong>the<\/strong> estimator for <span class="katex">.+<\/span> units\.$/);
    assert.match(b, /^2025\. The rate <span class="katex">.+<\/span> is <strong>sharp<\/strong>$/);
    assert.match(text('a').headings[0].html, /^Setup with <span class="katex">.+<\/span> and <code>code<\/code>$/);
    assert.match(pages['notes/index.html'], /math\.css/);
    assert.match(pages['rss.xml'], /<description>Let τ̂ₙ be the estimator for n units\.<\/description>/);
    assert.match(pages['notes/a/index.html'], /<meta name="description" content="Let τ̂ₙ be the estimator for n units\."\/>/);
  });

  test('takes its title from the menu if it has none', () => {
    const { pages } = drawSite({ 'content/notes.toml': 'type = "blog"\n', 'content/notes/a.md': post('title: A') });
    assert.match(pages['notes/index.html'], /<title>Notes \| Ada<\/title>/);
    assert.match(pages['notes/a/index.html'], /← <!-- -->Notes<\/a>/);
  });

  test('is drawn once for all tags', () => {
    const posts = Object.fromEntries(Array.from({ length: 60 }, (_, index) => [`p${index}.md`, post(`date: 2025-01-01\ntags: [${index}, x]`)]));
    const { DateTimeFormat } = Intl;
    let count = 0;
    Intl.DateTimeFormat = new Proxy(DateTimeFormat, { construct: (target, args) => (count++, new target(...args)) });
    try {
      assert.equal(drawBlog(posts).addresses.length, 60 + 60 + 2 * 6);
    } finally {
      Intl.DateTimeFormat = DateTimeFormat;
    }
    assert.ok(count <= 60 * 2, `${count} dates for 60 posts in two languages`);
  });
});

describe('a post', () => {
  test('draws the formulas and the emphasis of its title, and has words for places without them', () => {
    const { post: read, pages } = drawBlog({ 'a.md': post('title: "Deriving $\\\\nabla \\\\cdot E = \\\\rho$ in *three* lines"\ndate: 2025'), 'b.md': post('title: "A & <b> of $x^2$"') });
    assert.equal(read('a').title, 'Deriving ∇ · E = ρ in three lines');
    assert.match(read('a').titleHtml!, /^Deriving <span class="katex">.+<\/span> in <em>three<\/em> lines$/);
    assert.match(pages['notes/a/index.html'], /<title>Deriving ∇ · E = ρ in three lines \| Ada<\/title>/);
    assert.match(pages['rss.xml'], /<title>A &amp; &lt;b&gt; of x²<\/title>/);
    assert.equal(read('b').older, undefined);
    assert.match(read('b').newer!.titleHtml!, /katex/);
  });

  test('tells link previews and search engines what it is', () => {
    const { pages } = drawBlog({
      'a.md': post('title: A\ndate: 2025-01-02\nupdated: 2025-02-03\ntags: [X, Y]\ncover: /blog/a b.png\nauthors: [Ada Lovelace, "</script> Mary"]'),
      'b.md': post('title: B', 'Text\n\n![Picture](/b.png)'),
      'c.md': post('title: C'),
    }, {}, { 'content/config.toml': drawSite.site['content/config.toml'].replace('name = "Ada Lovelace"', 'name = "Ada Lovelace"\navatar = "/ada.jpg"') });
    const valuesOf = (page: string, name: string) => [...page.matchAll(new RegExp(`(?:name|property)="${name}" content="([^"]*)"`, 'g'))].map(([, value]) => value);
    const a = pages['notes/a/index.html'];
    assert.deepEqual(['og:type', 'article:published_time', 'article:modified_time', 'twitter:card', 'og:image'].flatMap((name) => valuesOf(a, name)), ['article', '2025-01-02', '2025-02-03', 'summary_large_image', 'https://ada.example.org/home/blog/a%20b.png']);
    assert.deepEqual(valuesOf(a, 'article:tag'), ['X', 'Y']);
    const data = JSON.parse(a.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)![1]);
    assert.deepEqual([data['@type'], data.headline, data.inLanguage, data.author.map(({ name }: { name: string }) => name)], ['BlogPosting', 'A', 'en', ['Ada Lovelace', '</script> Mary']]);
    assert.deepEqual([valuesOf(pages['notes/b/index.html'], 'og:image'), valuesOf(pages['notes/b/index.html'], 'twitter:card')], [['https://ada.example.org/home/b.png'], ['summary']]);
    assert.deepEqual(valuesOf(pages['notes/c/index.html'], 'og:image'), ['https://ada.example.org/home/ada.jpg']);
    assert.deepEqual(valuesOf(pages['cv/index.html'], 'og:type'), ['website']);
  });

  test('shows its papers, and they lead to it', () => {
    const others = {
      'content/cv.toml': 'type = "publication"\ntitle = "Papers"\nsource = "publications.bib"\n',
      'content/publications.bib': '@article{engine, title = {The Engine}, author = {Ada Lovelace}, year = {1843}}\n@article{other, title = {Other}, author = {Ada Lovelace}, year = {1842}}\n',
      // Shown by a section and not by a page of its own
      'content/drafts/early.bib': '@article{early, title = {Early}, author = {Ada Lovelace}, year = {1840}}\n',
    };
    const { post: read, pages } = drawBlog({ 'a.md': post('title: A\ndate: 2024\npapers: [engine, nowhere]'), 'b.md': post('title: B\ndate: 2025\npapers: engine, early\nauthors: Mary Somerville'), 'c.md': post('title: C\npapers: [other]\ndraft: true') }, {}, others);
    assert.deepEqual(read('a').papers.map(({ title, links }) => [title, links.map(({ label }) => label)]), [['The Engine', ['Blog 2']]]);
    assert.deepEqual(read('b').papers.map(({ title }) => title), ['The Engine', 'Early']);
    assert.deepEqual([read('a').owner?.name, read('b').owner, read('b').authors], ['Ada Lovelace', undefined, [{ name: 'Mary Somerville' }]]);
    assert.match(pages['cv/index.html'], /href="\.\.\/notes\/a\/">Blog<\/a><a [^>]*href="\.\.\/notes\/b\/">Blog 2<\/a>/);
    assert.doesNotMatch(pages['cv/index.html'], /notes\/c/, 'drafts are no secret address');
  });

  test('knows its neighbours, headings and tags', () => {
    const { post: read, text } = drawBlog({
      'a.md': post('title: A\ndate: 2023'),
      'b.md': post('title: B\ndate: 2024\ntags: C++, 机器 学习', '# B\n\n## One\n\n### Two\n\n#### Three'),
      'c.md': post('title: C\ndate: 2025'),
    });
    const { older, newer, tags } = read('b');
    const { headings, html } = text('b');
    assert.deepEqual([older, newer], [{ title: 'A', href: '/notes/a' }, { title: 'C', href: '/notes/c' }]);
    assert.deepEqual(headings.map(({ id, level }) => [id, level]), [['one', 2], ['two', 3]]);
    assert.deepEqual(tags, [{ title: 'C++', href: '/notes/tags/cplusplus' }, { title: '机器 学习', href: '/notes/tags/机器-学习' }]);
    assert.doesNotMatch(html, /<h1/, 'the title is not shown twice');
  });

  test('is a draft in the preview only', () => {
    const posts = { 'a.md': post('title: A\ndraft: true'), 'zh:a.md': post('title: 甲'), 'b.md': post('title: B\ndraft: "yes"') };
    const { addresses, pages } = drawBlog(posts);
    assert.deepEqual(addresses, ['']);
    assert.doesNotMatch(Object.values(pages).join(), /甲/);
    assert.deepEqual(drawBlog(posts, { drafts: true }).addresses, ['', 'a', 'b']);
  });

  test('takes what its translation leaves out from the original', () => {
    const { post: read, list, pages } = drawBlog({
      'a.md': post('title: A\ndescription: Original\ndate: 2025-01-02\ntags: [Music]\ncover: /a.png'),
      'zh:a.md': post('title: 甲', '正文。'),
      'zh:only.md': post('title: 只有中文\ndate: 2024'),
    });
    const { title, date, summary, tags, cover } = read('a', 'zh');
    assert.deepEqual([title, date, summary.html, tags[0].title, cover], ['甲', '2025年1月2日', '正文。', 'Music', '/a.png']);
    assert.deepEqual(list().posts.map(({ title, language }) => [title, language]), [['A', 'English'], ['只有中文', 'Chinese']]);
    assert.match(pages['notes/only/index.html'], /This post is only available in Chinese\./);
    assert.doesNotMatch(pages['zh/notes/only/index.html'], /本文暂无中文版/);
  });

  test('has everything but its text in the language of the visitor', () => {
    const { post: read } = drawBlog({ 'a.md': post('title: A\ndate: 2025-01-02\nupdated: 2025-02-03'), 'b.md': post('title: B\ndate: 2026'), 'zh:b.md': post('title: 乙') });
    const { title, date, updated, blog, newer, language } = read('a', 'zh');
    assert.deepEqual([title, date, updated, blog.title, newer?.title, language], ['A', '2025年1月2日', '2025年2月3日', 'Notes', '乙', '英语']);
  });

  test('may have empty fields, and words that YAML wants in quotes', () => {
    const { post: read, addresses } = drawBlog({
      'a.md': post('title: Causal inference: a "primer"\ndescription: [Draft] of 50% #1\ncover:\ntags:\nlinks:\n  -\n  - label: Code\n    url: https://example.org'),
      'b.md': `\n\n${post('title: Secret\ndraft: true')}`,
      'c.md': post('title: C\nauthors:\n  - name: Ada\n  - Mary Somerville\ntags: [2024]'),
    });
    const { title, summary, cover, tags, links } = read('a');
    assert.deepEqual([title, summary.html, cover, tags, links.map(({ label }) => label)], ['Causal inference: a "primer"', '[Draft] of 50% #1', undefined, [], ['Code']]);
    assert.deepEqual([read('c').authors, read('c').tags[0].title], [[{ name: 'Mary Somerville' }], '2024'], 'only words are names');
    assert.deepEqual(addresses, ['', 'a', 'c', 'tags/2024'], 'empty lines above the settings do not matter');
  });

  test('is left out when its settings cannot be read, because it could be a draft', () => {
    const unreadable = {
      'a.md': post('title: A\ndraft:true'), 'b.md': '---\ntitle: B\ndraft: true\n\nText', 'c.md': 'title: C\ndraft: true\n\nText',
      'd.md': post('title：D\ndraft：true'), 'e.md': '+++\ntitle = "E"\ndraft = true\n+++\nText',
    };
    const { addresses, warnings } = drawBlog({ ...unreadable, 'z.md': '---\n\nText below a line\n\n---\n' });
    assert.deepEqual(addresses, ['', 'z']);
    assert.match(warnings.join(), /content\/posts\/a\.md is left out, because line 3 cannot be read/);
  });
});

test('file names become addresses that work everywhere', () => {
  const files = ['content/blog/Hello World!.md', 'content/blog/hello-world.md', 'content_zh/blog/v1.2 发布.md', 'content/blog/2024/trip/index.md', 'content/blog/???.md', 'content/blog/README.md', 'content/other.md', 'content/blog/page/2.md'];
  assert.deepEqual(Object.fromEntries(listPosts(files, 'blog').map(({ name, slug }) => [name.slice(5), slug])), {
    '2024/trip/index.md': '2024/trip', '???.md': 'post', 'page/2.md': 'page-2', 'Hello World!.md': 'hello-world', 'hello-world.md': 'hello-world-2', 'v1.2 发布.md': 'v1-2-发布',
  });
});

test('dates are read in all common forms and shown in the words of the language', () => {
  for (const text of ['2025-01-05', '2025/1/5', '2025.1.5', '2025年1月5日', '20250105', 20250105, 'Jan 5, 2025', 'January 5 2025', '5 Jan 2025', '5th January 2025', '2025-01-05 10:30', '2025-01-05T10:30:00+08:00']) {
    assert.equal(readDate(text), '2025-01-05', String(text));
  }
  assert.deepEqual(['2025-01', 'Jan 2025', 2025].map(readDate), ['2025-01', '2025-01', '2025']);
  for (const text of ['', 'Fall 2025', '2025-13-01', '2025-02-30', 'soon', undefined, true]) assert.equal(readDate(text), undefined, String(text));
  assert.deepEqual([formatDate('2025-01-05', 'en'), formatDate('2025-01', 'zh'), formatDate('2025', 'en')], ['January 5, 2025', '2025年1月', '2025']);
});

describe('feed and sitemap', () => {
  const posts = { 'content/posts/甲.md': post('title: "A & <b>"\ndate: 2025-01-05\nupdated: 2025-02-01\ntags: [X]') };

  test('have full addresses', () => {
    const { pages } = drawSite(posts);
    const address = 'https://ada.example.org/home/notes/%E7%94%B2/';
    assert.match(pages['rss.xml'], new RegExp(`<item>\n<title>A &amp; &lt;b&gt;</title>\n<link>${address}</link>[^]*<pubDate>Sun, 05 Jan 2025 00:00:00 GMT</pubDate>`));
    assert.ok(pages['sitemap.xml'].includes(`<url><loc>${address}</loc><lastmod>2025-02-01</lastmod></url>`));
    assert.ok(pages['sitemap.xml'].includes('<loc>https://ada.example.org/home/</loc>'));
    assert.doesNotMatch(pages['sitemap.xml'], /404/);
    assert.equal(pages['robots.txt'], undefined, 'nobody reads it in a subfolder');
    assert.match(pages['notes/index.html'], /<link rel="alternate" type="application\/rss\+xml" title="Ada" href="\.\.\/rss\.xml"\/>/);
  });

  test('have the whole text for feed readers', () => {
    const code = '<a href="#x" tabindex="0">';
    const text = `## One\n\n$x$ and [the CV](/cv), [a file](data.zip)[^1] ]]> end. \`${code}\`\n\n![Picture](/b.png)\n\n[^1]: Note`;
    const { pages } = drawBlog({ 'a.md': post('title: A\ndate: 2025-01-05\nupdated: 2025-02-01\nauthors: [Mary Somerville]\ncover: /a.png', text), 'zh:a.md': post('title: 甲', text), 'b.md': post('title: B', '') });
    const contentOf = (feed: string) => feed.match(/<content:encoded>([^]*?)<\/content:encoded>/)![1];
    const html = contentOf(pages['rss.xml']);
    const home = 'https://ada.example.org/home/';
    assert.deepEqual([...html.matchAll(/href="([^"]*)"/g)].map(([, address]) => address).slice(0, 2), [`${home}cv/`, `${home}notes/a/data.zip`]);
    assert.ok(contentOf(pages['zh/rss.xml']).includes(`href="${home}zh/cv/"`));
    assert.ok(html.includes(code.replace('<', '&#x3C;')), 'code stays as it is');
    assert.doesNotMatch(html, /katex-html|heading-link|\uE000|<[^>]*(?:href="#|loading=)/);
    assert.match(html, /<math[^]*<\/math><\/span><\/span> and /);
    assert.match(html, /]]]]><!\[CDATA\[> end\./);
    assert.match(pages['rss.xml'], /<atom:updated>2025-02-01T[^]*<dc:creator>Mary Somerville<[^]*<media:content url="https:\/\/ada\.example\.org\/home\/a\.png"/);
    assert.equal(pages['rss.xml'].match(/<description>/g)!.length, 2, 'a post without words has none');
    assert.match(pages['zh/rss.css'], /RSS 订阅源/);
  });

  test('are left out without the address of the site, and the feed without a blog', () => {
    const files = Object.keys(drawSite({ ...posts, 'content/config.toml': '[site]\ntitle = "A"\n[author]\nname = "A"\n[social]\n[features]\n[[navigation]]\ntitle = "N"\ntype = "page"\ntarget = "notes"\nhref = "/notes"\n' }).pages);
    assert.deepEqual(files.filter((file) => !file.endsWith('.html')), []);

    const { pages } = drawSite({ 'content/config.toml': '[site]\ntitle = "A"\nurl = "ada.example.org"\n[author]\nname = "A"\n[social]\n[features]\n[[navigation]]\ntitle = "CV"\ntype = "page"\ntarget = "cv"\nhref = "/cv"\n' });
    assert.deepEqual(Object.keys(pages).filter((file) => !file.endsWith('.html')).sort(), ['robots.txt', 'sitemap.xml']);
    assert.match(pages['robots.txt'], /Sitemap: https:\/\/ada\.example\.org\/sitemap\.xml/);
  });

  test('take the address of the site as people write it', () => {
    for (const url of ['https://me.github.io/repo', 'https://me.github.io/repo/', 'me.github.io/repo', ' https://me.github.io/repo// ']) assert.equal(siteAddress(url), 'https://me.github.io/repo/', url);
    for (const url of ['', undefined, 'not an address']) assert.equal(siteAddress(url), undefined);
  });
});
