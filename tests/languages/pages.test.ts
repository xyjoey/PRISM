import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parse } from 'smol-toml';
import { getRuntimeI18nConfig } from '../../engine/site/lib/i18n/config.ts';
import { drawSite } from '../writing/site.ts';

const HOME = 'https://ada.example.org/home/';
const { 'content/config.toml': config } = drawSite.site;
const chinese = { 'content_zh/config.toml': '[site]\ntitle = "阿达"\ndescription = "笔记"\n', 'content_zh/cv.toml': 'title = "简历"\ndescription = "经历"\n' };

const headOf = (html: string) => html.split('</head>')[0];
const mainOf = (html: string) => html.match(/<main[^]*<\/main>/)![0];
const dataOf = (html: string) => JSON.parse(html.match(/<script id="prism-data" type="application\/json">([^<]*)</)![1]);
const linksOf = (html: string) => [...html.matchAll(/<a(?: [^>]*?)? href="([^"]*)"/g)].map(([, address]) => address);
const canonical = (html: string) => html.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
const alternates = (html: string) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]*)" href="([^"]*)"/g)].map(([, language, url]) => [language, url.replace(HOME, '/')]));

describe('a site in two languages', () => {
  const { pages } = drawSite(chinese);

  test('has every page at an address of its own in each language', () => {
    for (const page of ['index.html', 'cv/index.html', 'notes/index.html', '404.html', 'rss.xml']) {
      assert.ok(pages[page], page);
      assert.ok(pages[`zh/${page}`], `zh/${page}`);
    }
    assert.ok(!Object.keys(pages).some((file) => file.startsWith('en/')));
  });

  test('says everything about a page in its language', () => {
    const head = headOf(pages['zh/cv/index.html']);
    for (const piece of ['<html lang="zh"', '<title>简历 | 阿达</title>', '<meta name="description" content="经历"/>', '<meta property="og:locale" content="zh_CN"/>', '<meta property="og:title" content="简历"/>', '<meta property="og:site_name" content="阿达"/>']) {
      assert.ok(head.includes(piece), piece);
    }
    assert.match(headOf(pages['cv/index.html']), /<html lang="en"[^]*<title>CV \| Ada<\/title>[^]*content="en_US"/);
    assert.match(pages['zh/404.html'], /<title>404: 页面不存在。<\/title>/);
  });

  test('carries only one language in each page', () => {
    assert.doesNotMatch(pages['cv/index.html'], /简历|阿达/);
    assert.equal(dataOf(pages['zh/cv/index.html']).props.title, '简历');
    assert.equal(dataOf(pages['zh/cv/index.html']).path, '/cv/', 'the path is the same in all languages');
  });

  test('tells search engines about the other language', () => {
    assert.equal(canonical(pages['zh/cv/index.html']), `${HOME}zh/cv/`);
    for (const page of ['cv/index.html', 'zh/cv/index.html']) assert.deepEqual(alternates(pages[page]), { en: '/cv/', zh: '/zh/cv/', 'x-default': '/cv/' }, page);
    assert.ok(pages['sitemap.xml'].includes(
      `<url><loc>${HOME}zh/cv/</loc><xhtml:link rel="alternate" hreflang="en" href="${HOME}cv/"/><xhtml:link rel="alternate" hreflang="zh" href="${HOME}zh/cv/"/></url>`,
    ));

    const withoutAddress = drawSite({ ...chinese, 'content/config.toml': config.replace(/url = .*/, '') }).pages;
    assert.doesNotMatch(withoutAddress['zh/cv/index.html'], /canonical|hreflang=/, 'relative addresses are not valid there');
    assert.match(linksOf(withoutAddress['zh/cv/index.html']).join(' '), /\.\.\/\.\.\/cv\//);
  });

  test('has a feed for each language', () => {
    const { pages } = drawSite({ ...chinese, 'content/posts/a.md': '---\ntitle: A\n---\nText', 'content_zh/posts/a.md': '---\ntitle: 甲\n---\n正文' });
    assert.match(pages['rss.xml'], /<title>A<\/title>\n<link>https:\/\/ada\.example\.org\/home\/notes\/a\/</);
    assert.match(pages['zh/rss.xml'], /<title>阿达<\/title>\n<link>https:\/\/ada\.example\.org\/home\/zh\/<[^]*<title>甲<\/title>\n<link>https:\/\/ada\.example\.org\/home\/zh\/notes\/a\/</);
    assert.match(headOf(pages['zh/notes/a/index.html']), /type="application\/rss\+xml" title="阿达" href="\.\.\/\.\.\/\.\.\/zh\/rss\.xml"/);
    assert.ok(linksOf(pages['zh/notes/index.html']).includes('../../zh/rss.xml'));
  });

  test('sends visitors to their language only from the home page of the default one', () => {
    assert.deepEqual(Object.keys(pages).filter((file) => pages[file].includes('location.replace(')), ['index.html']);
  });
});

test('what is written in one language only shows in the other one too, and names the original', () => {
  const { pages } = drawSite({
    ...chinese,
    'content/about.toml': 'type = "about"\n[[sections]]\ntype = "posts"\n',
    'content/config.toml': `${config}[[navigation]]\ntitle = "Lab"\ntype = "page"\ntarget = "lab"\n`,
    'content/lab.toml': 'type = "text"\ntitle = "Lab"\nsource = "lab.md"\n',
    'content/lab.md': 'Our lab',
    'content/posts/en.md': '---\ntitle: English\n---\nText',
    'content_zh/posts/zh.md': '---\ntitle: 中文\n---\n正文',
  });

  for (const [copy, original] of [['zh/lab', 'lab'], ['zh/notes/en', 'notes/en'], ['notes/zh', 'zh/notes/zh']]) {
    assert.equal(canonical(pages[`${copy}/index.html`]), encodeURI(`${HOME}${original}/`), copy);
    assert.deepEqual(alternates(pages[`${copy}/index.html`]), {}, copy);
    assert.equal(canonical(pages[`${original}/index.html`]), encodeURI(`${HOME}${original}/`), original);
    assert.ok(!pages['sitemap.xml'].includes(`<loc>${encodeURI(`${HOME}${copy}/`)}</loc>`) && pages['sitemap.xml'].includes(`<loc>${encodeURI(`${HOME}${original}/`)}</loc>`), copy);
  }
  assert.match(mainOf(pages['zh/lab/index.html']), /Our lab/);

  const translated = drawSite({ 'content_zh/cv.md': '正文' }).pages;
  assert.equal(canonical(translated['zh/cv/index.html']), `${HOME}zh/cv/`, 'the text of a page can be translated alone');
});

describe('what is empty in a translation is not translated yet', () => {
  const english = {
    'content/config.toml': `${config.replace('[social]', 'title = "Mathematician"\n[social]\nlinkedin = "ada"\n[[links]]\nlabel = "Our group"\nurl = "https://example.org/group"\n[footer]\ntext = "All mine"\n')}[[navigation]]\ntitle = "Talks"\ntype = "page"\ntarget = "talks"\n`,
    'content/about.toml': 'type = "about"\n[profile]\nresearch_interests = ["Engines"]\n[[sections]]\ntype = "markdown"\nsource = "bio.md"\n[[sections]]\ntype = "list"\nsource = "news.toml"\n[[sections]]\ntype = "cards"\nsource = "talks.toml"\n',
    'content/bio.md': 'I like engines.', 'content/news.toml': '[[news]]\ncontent = "A new engine"\n',
    'content/talks.toml': 'type = "card"\ntitle = "Talks"\n[[items]]\ntitle = "On engines"\n',
    'content/posts/a.md': '---\ntitle: A\n---\nText',
  };
  const everything = ['I like engines.', 'Engines</', 'A new engine', 'On engines', 'Mathematician', 'aria-label="LinkedIn"', 'Our group', 'All mine'];
  const isIn = (html: string, pieces: string[]) => pieces.filter((piece) => html.split('<script id="prism-data"')[0].includes(piece));

  for (const [name, chinese] of Object.entries<Record<string, string>>({
    files: { 'content_zh/bio.md': '\n', 'content_zh/news.toml': '# later\n', 'content_zh/about.toml': '', 'content_zh/talks.toml': '', 'content_zh/config.toml': '', 'content_zh/posts/a.md': '' },
    lists: { 'content_zh/news.toml': 'news = []\n', 'content_zh/about.toml': 'sections = []\n[profile]\nresearch_interests = []\n', 'content_zh/talks.toml': 'title = "报告"\nitems = []\n', 'content_zh/config.toml': 'links = []\nnavigation = []\n[author]\ntitle = ""\n[social]\nlinkedin = ""\n[footer]\ntext = ""\n' },
  })) {
    test(name, () => {
      const { pages } = drawSite({ ...english, ...chinese });
      assert.deepEqual(isIn(pages['index.html'], everything), everything);
      assert.deepEqual(isIn(pages['zh/index.html'], everything), everything);
      assert.deepEqual(isIn(pages['zh/talks/index.html'], ['On engines']), ['On engines']);
      assert.match(pages['zh/notes/a/index.html'], /Text/);
      if (name === 'files') for (const page of ['talks', 'notes/a']) assert.equal(canonical(pages[`zh/${page}/index.html`]), `${HOME}${page}/`, page);
    });
  }

  test('but what is written there counts', () => {
    const words = ['我喜欢机器。', '论机器', '新机器'];
    // A list can have either name
    for (const [talks, news] of [['items', 'items'], ['news', 'news']]) {
      const { pages } = drawSite({ ...english, 'content_zh/bio.md': '我喜欢机器。', 'content_zh/talks.toml': `[[${talks}]]\ncontent = "论机器"\n`, 'content_zh/news.toml': `[[${news}]]\ncontent = "新机器"\n` });
      assert.deepEqual(isIn(pages['zh/index.html'], [...words, 'On engines', 'A new engine']), words);
    }
  });

  test('also in a post, which can have its title and its settings in one language and its text in another', () => {
    const { pages } = drawSite({
      ...english,
      'content/posts/a.md': '---\ntitle: A\ndescription: Short\ntags: [Engines]\n---\n# A heading\n\nText', 'content_zh/posts/a.md': '---\ntitle: 甲\n---\n\n',
      'content/posts/b.md': '---\ntitle: B\n---\nText', 'content_zh/posts/b.md': '---\ntitle: ""\n---\n正文',
    });
    const [a, b] = ['a', 'b'].map((name) => mainOf(pages[`zh/notes/${name}/index.html`]));
    const expected = ['甲</h1>', 'lang="zh"', '以下为英语原文', 'Short', '<div lang="en"', '>A heading<', '<p>Text</p>'];
    assert.deepEqual(isIn(a, expected), expected);
    assert.deepEqual(isIn(b, ['B</h1>', '<div lang="zh"', '正文', '暂无中文版']), ['B</h1>', '<div lang="zh"', '正文']);
    assert.match(mainOf(pages['zh/notes/index.html']), /<li>英语<\/li>/);
  });

  test('also in a badge', () => {
    const badge = (label: string) => `[[badges]]\nname = "Oral"\nlabel = "${label}"\ncolor = "green"\n`;
    const shown = (own: string, chinese: string) => {
      const { pages } = drawSite({ ...english, 'content/config.toml': english['content/config.toml'] + badge(own), 'content_zh/config.toml': badge(chinese).replace('green', ''), 'content/talks.toml': 'type = "card"\ntitle = "Talks"\n[[items]]\ntitle = "On engines"\nbadges = ["Oral"]\n' });
      return ['talks', 'zh/talks'].map((page) => pages[`${page}/index.html`].match(/--badge:green[^>]*>([^<]*)</)?.[1]);
    };
    assert.deepEqual(shown('Spoken', '口头报告'), ['Spoken', '口头报告']);
    assert.deepEqual(shown('Spoken', ''), ['Spoken', 'Spoken']);
    assert.deepEqual(shown('', ''), ['Oral', 'Oral']);
  });

  test('and `false` says that there is nothing', () => {
    const { pages } = drawSite({
      ...english,
      'content_zh/config.toml': 'links = false\n[author]\ntitle = false\n[social]\nlinkedin = false\n[footer]\ntext = false\n',
      'content_zh/about.toml': '[profile]\nresearch_interests = false\n',
      'content_zh/news.toml': 'news = false\n',
      'content_zh/talks.toml': 'title = false\nitems = false\n',
      'content/posts/b.md': '---\ntitle: B\ntags: [Steam]\n---\nText', 'content_zh/posts/b.md': '---\ntitle: 乙\ntags: false\n---\n正文',
      'content/posts/c.md': '---\ntitle: C\ntags: [Steam]\n---\nText', 'content_zh/posts/c.md': '---\ntitle: 丙\ntags: []\n---\n正文',
    });
    assert.deepEqual(isIn(pages['index.html'], everything), everything);
    assert.deepEqual(isIn(pages['zh/index.html'], everything), ['I like engines.']);
    assert.deepEqual(isIn(pages['zh/talks/index.html'], ['On engines', 'Talks</h1>', 'false']), []);
    assert.deepEqual(['b', 'c'].map((name) => mainOf(pages[`zh/notes/${name}/index.html`]).includes('Steam')), [false, true]);
  });

  test('also in the text and colour of buttons and badges', () => {
    const files = {
      'content/cv.toml': 'type = "publication"\ntitle = "CV"\nsource = "a.bib"\n[[buttons]]\nfield = "poster"\nlabel = "Poster"\n[[badges]]\nname = "Oral"\ncolor = "green"\n',
      'content/a.bib': '@misc{a, title={A}, year={2020}, code={https://example.org/a}, poster={a.pdf}, badges={Oral, Demo}}',
      'content/config.toml': `${config}[[badges]]\nname = "Demo"\nlabel = "Shown live"\ncolor = "red"\n`,
    };
    const paper = (chinese: Record<string, string>) => {
      const { links, badges } = dataOf(drawSite({ ...files, ...chinese }).pages['zh/cv/index.html']).props.blocks[0].publications[0];
      return [links.map(({ label }: { label: string }) => label), badges.map(({ label, color }: { label: string; color: string }) => `${label} ${color}`)];
    };
    assert.deepEqual(paper({}), [['代码', 'Poster'], ['Oral green', 'Shown live red']]);
    assert.deepEqual(paper({ 'content_zh/cv.toml': 'buttons = false\n' }), [['代码'], ['Oral green', 'Shown live red']]);
    assert.deepEqual(paper({ 'content_zh/cv.toml': 'badges = false\n' }), [['代码', 'Poster'], ['Oral var(--accent)', 'Shown live red']]);
    assert.deepEqual(paper({ 'content_zh/config.toml': 'badges = false\n' }), [['代码', 'Poster'], ['Oral green', 'Demo var(--accent)']]);
  });

  test('and no filter at all is a choice', () => {
    const list = (filters = '') => ({ 'content/cv.toml': 'type = "publication"\ntitle = "CV"\nsource = "a.bib"\n', 'content/a.bib': '@misc{a, title={A}, year={2020}}\n@misc{b, title={B}, year={2021}}', 'content_zh/cv.toml': `title = "论文"\n${filters}` });
    const filtersIn = (files: Record<string, string>) => dataOf(drawSite(files).pages['zh/cv/index.html']).props.blocks[0].options.filters;
    assert.deepEqual([filtersIn(list()), filtersIn(list('filters = []\n'))], [undefined, []]);
    const withYears = (filters = '') => ({ ...list(filters), 'content/cv.toml': 'type = "publication"\ntitle = "CV"\nsource = "a.bib"\nfilters = ["year"]\n' });
    assert.deepEqual([filtersIn(withYears()), filtersIn(withYears('filters = false\n'))], [['year'], []]);
  });
});

test('an entry of the menu without a name shows the title of its page', () => {
  const menu = '[[navigation]]\ntitle = ""\ntype = "page"\ntarget = "cv"\nhref = "/cv"\n[[navigation]]\ntitle = ""\ntype = "link"\nhref = "/slides.pdf"\n';
  const { pages } = drawSite({ 'content/config.toml': config.replaceAll('title = "CV"', 'title = ""'), 'content_zh/config.toml': menu, 'content_zh/cv.toml': 'title = "简历"\n' });
  const titles = (page: string) => dataOf(pages[page]).layout.menu.map(({ title }: { title: string }) => title);
  assert.deepEqual([titles('index.html'), titles('zh/index.html')], [['CV', 'Notes'], ['简历', '/slides.pdf']]);
});

test('a page without a heading has its name in the menu in the browser tab, and on links to it', () => {
  const papers = { 'content/cv.toml': 'type = "publication"\ntitle = "CV"\nsource = "a.bib"\npaper_pages = true\n', 'content/a.bib': '@misc{a, title={A}, year={2020}}' };
  const { pages } = drawSite({ ...papers, 'content/notes.toml': 'type = "blog"\ntitle = ""\n', 'content_zh/config.toml': '[[navigation]]\ntitle = "简历"\ntype = "page"\ntarget = "cv"\nhref = "/cv"\n', 'content_zh/cv.toml': 'title = false\n' });
  const titles = ['cv', 'zh/cv', 'notes', 'zh/notes'].map((page) => pages[`${page}/index.html`].match(/<title>([^<]*)</)?.[1]);
  assert.deepEqual(titles, ['CV | Ada', '简历 | Ada', 'Notes | Ada', 'notes | Ada']);
  assert.ok(headOf(pages['zh/cv/index.html']).includes('<meta property="og:title" content="简历"/>'));
  assert.doesNotMatch(mainOf(pages['zh/cv/index.html']), /<h1/);
  assert.equal(dataOf(pages['zh/cv/a/index.html']).props.list.title, '简历');
});

test('the address and the icon of a website are the same in all languages', () => {
  const { pages } = drawSite({ ...chinese, 'content_zh/config.toml': '[site]\nurl = "https://other.example"\nfavicon = "/other.svg"\n' });
  assert.doesNotMatch(Object.values(pages).join(), /other\./);
});

describe('links', () => {
  const draw = (text: string, files = {}) => {
    const { pages } = drawSite({ ...chinese, 'content/cv.md': text, ...files });
    const of = (file: string) => [...mainOf(pages[file]).matchAll(/(?:href|src)="([^"]*)"/g)].map(([, address]) => address);
    return { en: of('cv/index.html'), zh: of('zh/cv/index.html') };
  };

  test('stay in the language of the reader, unless they name one', () => {
    const { en, zh } = draw('[a](/notes) [b](/notes/x/?q=1&r=2#top) [c](/) [d](/zh/notes) [e](/en/notes) [f](/zh) [g](#x) [h](https://example.org/notes)', { 'content/posts/x.md': 'Text' });
    assert.deepEqual(en, ['../notes/', '../notes/x/?q=1&#x26;r=2#top', '../', '../zh/notes/', '../notes/', '../zh/', '#x', 'https://example.org/notes']);
    assert.deepEqual(zh, ['../../zh/notes/', '../../zh/notes/x/?q=1&#x26;r=2#top', '../../zh/', '../../zh/notes/', '../../notes/', '../../zh/', '#x', 'https://example.org/notes']);
  });

  test('to files lead to the one that there is, also when they are written from the page itself', () => {
    const { en, zh } = draw('[a](/R&D.pdf) [b](/demo) ![c](/c.png) [d](../d.pdf#page=2) ![e](../img/e.png) [f](../notes/)');
    assert.deepEqual(zh, ['../../R&#x26;D.pdf', '../../demo/', '../../c.png', '../../d.pdf#page=2', '../../img/e.png', '../../zh/notes/']);
    assert.deepEqual(en, ['../R&#x26;D.pdf', '../demo/', '../c.png', '../d.pdf#page=2', '../img/e.png', '../notes/']);
  });

  test('to files and folders below a page do so too', () => {
    const { en, zh } = draw('[a](/cv/cv.pdf) [b](cv.pdf) ![c](/notes/c.jpg) [d](/notes/demo/) [e](../notes/demo) [f](/zh/notes/tags/a)', { 'content/posts/x.md': '---\ntags: [a]\n---\n![](x.jpg)' });
    assert.deepEqual(zh, ['../../cv/cv.pdf', '../../cv/cv.pdf', '../../notes/c.jpg', '../../notes/demo/', '../../notes/demo', '../../zh/notes/tags/a/']);
    assert.deepEqual(en, ['../cv/cv.pdf', '../cv/cv.pdf', '../notes/c.jpg', '../notes/demo/', '../notes/demo', '../zh/notes/tags/a/']);

    const { pages } = drawSite({ 'content/posts/x.md': '![](x.jpg)', 'content/cv.toml': `type = "card"\ntitle = "CV"\nitems = [{ title = "A", link = "/notes/demo" }, { title = "B", link = "/notes/x" }]\n` });
    assert.match(mainOf(pages['zh/notes/x/index.html']), /src="\.\.\/\.\.\/\.\.\/notes\/x\/x\.jpg"/);
    assert.deepEqual(linksOf(mainOf(pages['zh/cv/index.html'])).sort(), ['../../notes/demo/', '../../zh/notes/x/']);
  });

  test('in HTML of the owner do so too', () => {
    const html = `<iframe src="../map.html"></iframe><img src='/notes/a.png' data-src="a1"><a class="x" href="/notes?q=1">A</a><a href="#b">B</a><script>f(\`<img src="${'${url}'}">\`)</script>`;
    const { pages } = drawSite({ 'content/cv.toml': 'title = "CV"\n[[sections]]\ntype = "embed"\nsource = "map.html"\n', 'content/map.html': html });
    assert.ok(mainOf(pages['zh/cv/index.html']).includes(html.replace('../map', '../../map').replace('/notes/a', '../../notes/a').replace('/notes?', '../../zh/notes/?')));
    assert.ok(mainOf(pages['cv/index.html']).includes(html.replace('/notes/a', '../notes/a').replace('/notes?', '../notes/?')));
  });

  test('work for pages with a Chinese name', () => {
    const files = {
      'content/config.toml': `${config}[[navigation]]\ntitle = "论文"\ntype = "page"\ntarget = "论文"\n`, 'content/论文.toml': 'type = "text"\ntitle = "论文"\nsource = "cv.md"\n',
      'content/posts/你好.md': 'Text',
    };
    assert.deepEqual(draw('[a](/论文) [b](/notes/你好)', files).zh, ['../../zh/%E8%AE%BA%E6%96%87/', '../../zh/notes/%E4%BD%A0%E5%A5%BD/']);
  });

  test('of the menu and the switch lead to the same language and to the same page', () => {
    const { pages } = drawSite(chinese);
    const nav = (file: string) => linksOf(pages[file].match(/<nav[^]*?<\/nav>/)![0]);
    assert.deepEqual([...new Set(nav('zh/cv/index.html'))], ['../../zh/', '../../zh/cv/', '../../zh/notes/', '../../cv/']);
    assert.deepEqual([...new Set(nav('index.html'))], ['./', './cv/', './notes/', './zh/']);
  });
});

test('a third language has addresses of its own, too', () => {
  const { pages } = drawSite({ ...chinese, 'content/config.toml': config.replace('"en", "zh"', '"en", "zh", "de"'), 'content_de/cv.toml': 'title = "Lebenslauf"\n' });
  assert.match(headOf(pages['de/cv/index.html']), /<html lang="de"[^]*<title>Lebenslauf \| Ada<\/title>/);
  assert.deepEqual(alternates(pages['de/cv/index.html']), { en: '/cv/', zh: '/zh/cv/', de: '/de/cv/', 'x-default': '/cv/' });
  assert.equal(canonical(pages['de/notes/index.html']), `${HOME}notes/`, 'what is not translated names the original');
  assert.deepEqual(linksOf(pages['de/cv/index.html'].match(/<details[^]*?<\/details>/)![0]), ['../../cv/', '../../zh/cv/', '../../de/cv/']);
});

test('the switch calls each language by the name that it has for itself, unless the settings say another one', () => {
  const labelsFor = (i18n: string) => Object.values(getRuntimeI18nConfig(parse(i18n)).labels);
  const names = 'enabled = true\nlocales = ["en", "zh", "pt-BR", "zh_TW", "ka", "qaa"]\n';
  assert.deepEqual(labelsFor(names), ['English', '中文', 'Português', '中文（台灣）', 'ქართული', 'qaa']);
  assert.deepEqual(labelsFor(`${names}[labels]\nen = "EN"\npt-BR = "Brasileiro"\n`).slice(0, 3), ['EN', '中文', 'Brasileiro']);
});

test('a site in one language has no addresses for others', () => {
  const files = { ...chinese, 'content/config.toml': config.replace('enabled = true', 'enabled = false'), 'content/cv.md': '[a](/zh/cv) [b](../d.pdf)' };
  const { pages } = drawSite(files);
  assert.ok(!Object.keys(pages).some((file) => file.startsWith('zh/')));
  assert.doesNotMatch(Object.values(pages).join(), /hreflang|canonical|location\.replace\(|简历/);
  assert.match(mainOf(pages['cv/index.html']), /href="\.\.\/zh\/cv\/"[^]*href="\.\.\/d\.pdf"/);
});

test('all pages below each other have one address for each language', () => {
  const { pages } = drawSite({ ...chinese, 'content/config.toml': config.replace('[features]', '[features]\nenable_one_page_mode = true') });
  assert.match(mainOf(pages['zh/index.html']), /<section id="cv"[^]*简历/);
  assert.ok(linksOf(pages['zh/index.html']).includes('../zh/#cv'));
});
