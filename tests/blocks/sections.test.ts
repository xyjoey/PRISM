import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { config, drawFiles, drawPage, linksIn, textIn } from './pages.ts';

const section = (fields: string) => `title = "Extra"\n[[sections]]\n${fields}\n`;
const paper = (key: string, fields = '', type = 'article') => `@${type}{${key}, title = {Paper ${key}}, author = {Jiale Liu}, year = {2024}, ${fields}}\n`;

const news = `
[[news]]
date = "2025-02"
content = "A [paper](https://example.com) is **out**"
[[news]]
date = "2025-01"
content = "Hello"
[[news]]
date = "2024-12"
content = "Older"
`;

describe('every kind of section', () => {
  it('shows text from the page file or from a Markdown file', () => {
    assert.match(drawPage(section('type = "markdown"\ncontent = "Hello **you**"')).main, /Hello <strong[^>]*>you<\/strong>/);
    assert.match(drawPage(section('type = "markdown"\nsource = "me.md"'), { 'content/me.md': 'From a file' }).main, /From a file/);
  });

  it('shows cards with picture, title link, tags and buttons', () => {
    const { main } = drawPage(section(`
type = "cards"
columns = 2
items = [{ title = "Robot", subtitle = "Lead", date = 2024, content = "It *walks*.", image = "/robot.png", link = "/publications", tags = ["C++"], links = [{ label = "Code", url = "https://github.com/ada/robot", icon = "github" }] }]`));
    assert.match(textIn(main), /Robot 2024 Lead It walks . C\+\+ Code/);
    assert.match(main, /<img[^>]*src="\.\.\/robot\.png"/);
    assert.deepEqual(linksIn(main), ['../publications/', '../publications/', 'https://github.com/ada/robot']);
    assert.match(main, /col-span-3/, 'two in a row');
  });

  it('gives single cards and pictures another width than the columns say', () => {
    const widths = (html: string) => html.match(/(?<= )col-span-\d(?: @xl:col-span-\d)?(?: @2xl:col-span-\d)?|(?<=")col-span-\d(?: @xl:col-span-\d)?/g);
    const items = (type: string, columns: number) => `type = "${type}"\ncolumns = ${columns}\nitems = [{ title = "A", image = "/a.png", width = "full" }, { title = "B", image = "/b.png" }, { title = "C", image = "/c.png", width = "half" }, { title = "D", image = "/d.png", width = "wide" }]`;
    assert.deepEqual(widths(drawPage(section(items('cards', 2))).main), ['col-span-6', 'col-span-6 @xl:col-span-3', 'col-span-6 @xl:col-span-3', 'col-span-6 @xl:col-span-3']);
    assert.deepEqual(widths(drawPage(section(items('cards', 1))).main), ['col-span-6', 'col-span-6', 'col-span-6 @xl:col-span-3', 'col-span-6']);
    assert.deepEqual(widths(drawPage(section(items('gallery', 3))).main), ['col-span-6', 'col-span-3 @xl:col-span-2', 'col-span-3', 'col-span-3 @xl:col-span-2']);
    // One card below the other needs no grid
    assert.equal(widths(drawPage(section('type = "cards"\nitems = [{ title = "A" }, { title = "B" }]')).main), null);
  });

  it('puts two sections with half the width side by side', () => {
    const part = (title: string, width = '') => `[[sections]]\ntype = "markdown"\ntitle = "${title}"\ncontent = "Text"\n${width}\n`;
    const { main } = drawPage(`${part('One', 'width = "half"')}${part('Two', 'width = "half"')}${part('Three', 'width = "full"')}${part('Four')}`);
    assert.deepEqual([...main.matchAll(/<section class="([^"]*)"/g)].map(([, classes]) => classes.includes('@xl:col-span-2')), [false, false, true, true]);
  });

  it('shows a timeline, a gallery and links', () => {
    const items = 'items = [{ title = "PhD", subtitle = "University", place = "City", date = "2023" }, { title = "Photo", image = "/a.png" }]';
    assert.match(textIn(drawPage(section(`type = "timeline"\n${items}`)).main), /PhD 2023 University · City Photo/);

    const gallery = drawPage(section(`type = "gallery"\n${items}`)).main;
    assert.match(gallery, /a\.png/);
    assert.doesNotMatch(gallery, /PhD/, 'an entry without a picture has no place in a gallery');

    const links = drawPage(section('type = "links"\nlinks = [{ label = "CV", url = "cv.pdf" }, { url = "https://www.example.org/lab/" }, { label = "Nowhere" }]')).main;
    assert.deepEqual(linksIn(links), ['../cv.pdf', 'https://www.example.org/lab/']);
    assert.match(textIn(links), /CV example\.org\/lab$/);
  });

  it('shows entries that only have some of the fields', () => {
    const fields = {
      'subtitle = "Teaching assistant"': /Teaching assistant/, 'date = "Spring 2023"': /Spring 2023/, 'place = "Oxford"': /Oxford/, 'tags = ["Invited"]': /Invited/,
      'links = [{ label = "Slides", url = "/a.pdf" }]': /Slides/, 'link = "https://example.org/talk"': /example\.org\/talk/,
    };
    for (const type of ['list', 'cards', 'timeline']) {
      for (const [field, shown] of Object.entries(fields)) assert.match(textIn(drawPage(section(`type = "${type}"\nitems = [{ ${field} }]`)).main), shown, `${type}: ${field}`);
      assert.equal(textIn(drawPage(section(`type = "${type}"\ntitle = "Nothing"\nitems = [{ title = "" }]`)).main), 'Extra');
    }
    const picture = drawPage(section('type = "gallery"\nitems = [{ image = "logo@2x.png", subtitle = "Lab", place = "Paris" }]')).main;
    assert.match(picture, /src="\.\.\/logo@2x\.png"/);
    assert.match(textIn(picture), /Lab · Paris/);
  });

  it('shows HTML as it is and finds its files from every page', () => {
    const html = '<script src="/map.js"></script><img src="/map.png"><a href="https://example.org">Map</a>';
    const { main } = drawPage(section('type = "embed"\nsource = "map.html"'), { 'content/map.html': html });
    assert.match(main, /<script src="\.\.\/map\.js"><\/script><img src="\.\.\/map\.png"><a href="https:\/\/example\.org">Map<\/a>/);
    assert.match(drawPage(section('type = "embed"\nhtml = "<b>Hi</b>"')).main, /<b>Hi<\/b>/);
  });

  it('shows one line of news as a sentence, and more lines with lists and tables', () => {
    const shown = (text: string) => drawPage(section('type = "list"\nsource = "news.toml"'), { 'content/news.toml': `[[news]]\ncontent = """${text}"""\n` }).main;
    assert.match(shown('2025. A **good** year'), />2025\. A <strong>good<\/strong> year<\/div>/);
    const long = shown('Two talks:\n\n- one in Rome\n- one in Oslo\n\n| A |\n| - |\n| 1 |\n');
    assert.match(long, /<li>one in Rome<\/li>/);
    assert.match(long, /<table>/);
  });

  it('takes the entries of a list from news.toml or from a page with cards', () => {
    const latest = drawPage(section('type = "list"\nsource = "news.toml"\nlimit = 2'), { 'content/news.toml': news });
    assert.match(textIn(latest.main), /2025-02 A paper is out 2025-01 Hello$/);

    const awards = 'type = "card"\ntitle = "Awards"\n[[items]]\ntitle = "Prize"\ndate = "2020"\n';
    for (const type of ['list', 'cards', 'timeline']) {
      assert.match(textIn(drawPage(section(`type = "${type}"\nsource = "awards.toml"`), { 'content/awards.toml': awards }).main), /Prize/, type);
    }
  });
});

describe('papers in a section', () => {
  const files = {
    'content/publications.bib': [
      paper('One', 'selected = {true}, keywords = {robots, Vision}'),
      paper('Two', 'keywords = {vision}'),
      paper('Three', '', 'inproceedings'),
      ...[4, 5, 6, 7].map((number) => paper(`N${number}`, '', 'misc')),
    ].join(''),
    'content/talks.bib': paper('Talk', '', 'misc'),
  };
  const papersOf = (fields: string) => {
    const [block] = drawPage(section(`type = "publications"\n${fields}`), files).page().blocks;
    return block?.type === 'publications' ? block.publications.map(({ id }) => id) : [];
  };

  it('can be chosen by mark, keyword, type and year', () => {
    assert.deepEqual(papersOf('filter = "selected"'), ['One']);
    assert.deepEqual(papersOf('keywords = ["vision"]').sort(), ['One', 'Two']);
    assert.deepEqual(papersOf('types = ["conference"]'), ['Three']);
    assert.deepEqual(papersOf('years = [1999]'), []);
    assert.equal(papersOf('years = [2024]\nview = "full"').length, 7);
  });

  it('are the latest five unless the section says otherwise', () => {
    assert.equal(papersOf('').length, 5);
    assert.equal(papersOf('limit = 2').length, 2);
    assert.equal(papersOf('view = "full"').length, 7);
    assert.deepEqual(papersOf('source = "talks.bib"'), ['Talk']);
  });

  it('have a link to the page with all papers of the same file', () => {
    const more = (fields: string, menu = config) => {
      const [block] = drawPage(section(`type = "publications"\n${fields}`), { ...files, menu }).page().blocks;
      return block.type === 'publications' ? block.more : undefined;
    };
    assert.equal(more(''), '/publications');
    assert.equal(more('', config.replace('enable_one_page_mode = false', 'enable_one_page_mode = true')), '/#publications');
    assert.equal(more('source = "talks.bib"'), undefined);
    assert.equal(more('view = "full"'), undefined);
  });

  it('lead to a papers page of any kind, and take their buttons from it', () => {
    const extra = '\n[[navigation]]\ntitle = "Talks"\ntype = "page"\ntarget = "talks"\nhref = "/talks"\n';
    const home = (papersPage: string, talksPage = '', source = 'publications.bib') => {
      const { props } = drawFiles({
        ...files, 'content/config.toml': config + extra, 'content/publications.toml': papersPage, 'content/talks.toml': talksPage,
        'content/publications.bib': paper('One', 'poster = {one.pdf}'),
        'content/about.toml': `[[sections]]\ntype = "publications"\nsource = "${source}"\n`,
      });
      const [block] = props('').pages[0].blocks;
      return { more: block.more, buttons: block.publications[0].links.map(({ label }: { label: string }) => label) };
    };
    const full = 'title = "Papers"\n[[sections]]\ntype = "publications"\nview = "full"\n';
    const button = '[[buttons]]\nfield = "poster"\nlabel = "Our poster"\n';

    assert.equal(home('type = "text"\ntitle = "Papers"\nsource = "papers.md"').more, '/publications');
    assert.deepEqual(home(full + button), { more: '/publications', buttons: ['Our poster'] });
    assert.equal(home(full, `${full}source = "talks.bib"\n`, 'talks.bib').more, '/talks');
    assert.equal(home(full, full, 'talks.bib').more, undefined);
  });
});

describe('sections on a page', () => {
  it('follow the main part of text, card and publication pages', () => {
    const after = '\n[[sections]]\ntitle = "More"\ntype = "markdown"\ncontent = "The end"\n';
    const pages = {
      text: 'type = "text"\ntitle = "Extra"\ncontent = "Start"',
      card: 'type = "card"\ntitle = "Extra"\nitems = [{ title = "Start" }]',
      publication: 'type = "publication"\ntitle = "Extra"\nsource = "start.bib"',
    };
    for (const [type, toml] of Object.entries(pages)) {
      const { main } = drawPage(toml + after, { 'content/start.bib': paper('Start') });
      assert.match(textIn(main), /Extra.*Start.*More The end$/, type);
      assert.match(main, /<h2[^>]*>More<\/h2>/, type);
    }
  });

  it('are left out with their heading when they have nothing to show', () => {
    const empty = ['markdown', 'publications', 'list', 'cards', 'timeline', 'gallery', 'links', 'embed'].map((type) => `[[sections]]\ntype = "${type}"\ntitle = "Nothing"\nsource = "none"`);
    const { main } = drawPage(`title = "Extra"\n${empty.join('\n')}`);
    assert.equal(textIn(main), 'Extra');
  });

  it('need no heading, and each id is used once', () => {
    const same = '[[sections]]\nid = "place"\ntype = "markdown"\ncontent = "Text"\n';
    const { main } = drawPage(`title = "Extra"\n${same}${same}`);
    assert.doesNotMatch(main, /<h2/);
    assert.equal(main.match(/id="place"/g)?.length, 1);
  });

  it('say so when there is no such kind', () => {
    const { main, warnings } = drawPage(section('type = "map"\ntitle = "Map"'));
    assert.equal(textIn(main), 'Extra');
    assert.match(warnings.join(), /extra\.toml.*"map"/);
  });

  it('have headings that go down one level at a time', () => {
    const kinds = ['cards', 'timeline', 'publications'].map((type) => `type = "${type}"\nitems = [{ title = "Item" }]`);
    const blocks = [...kinds, ...kinds.map((kind) => `title = "Titled"\n${kind}`), 'type = "publications"\nview = "full"\ntitle = "All"\ngroup_by = "year"'];
    const toml = `title = "Extra"\n${blocks.map((block) => `[[sections]]\n${block}\n`).join('')}`;
    const menu = `${config}\n[[navigation]]\ntitle = "Extra"\ntype = "page"\ntarget = "extra"\nhref = "/extra"\n`;

    for (const onePage of [false, true]) {
      const { main } = drawFiles({
        'content/config.toml': menu.replace('one_page_mode = false', `one_page_mode = ${onePage}`),
        'content/about.toml': toml, 'content/extra.toml': toml, 'content/publications.bib': paper('a'),
      });
      for (const page of ['', 'extra', 'publications']) {
        const levels = [...main(page).matchAll(/<h(\d)/g)].map(([, level]) => Number(level));
        assert.equal(levels[0], 1);
        assert.ok(levels.every((level, index) => index === 0 || level <= levels[index - 1] + 1), `${page}: ${levels}`);
      }
    }
  });

  it('work the same on the homepage', () => {
    const about = 'title = "About"\n[[sections]]\ntitle = "Path"\nid = "path"\ntype = "timeline"\nitems = [{ title = "PhD", date = "2023" }]\n';
    const { main } = drawFiles({ 'content/about.toml': about });
    assert.match(main(), /<section id="path"[^>]*>.*<h2[^>]*>Path<\/h2>.*PhD/);
  });

  it('of the homepage stay in one-page mode when the menu hides it', () => {
    const menu = config.replace('enable_one_page_mode = false', 'enable_one_page_mode = true').replace('href = "/"', 'href = "/"\nhidden = true');
    const site = drawFiles({ 'content/config.toml': menu, 'content/about.toml': '[[sections]]\ntype = "markdown"\ncontent = "All about me"\n' });
    assert.match(textIn(site.main()), /All about me.*Publications/);
    assert.doesNotMatch(textIn(site.menu()), /About/);
  });

  it('come from the translated file of a page, where there is one', () => {
    const { page } = drawPage(section('type = "markdown"\ncontent = "Hello"'), { 'content_zh/extra.toml': 'title = "更多"\n[[sections]]\ntype = "markdown"\ncontent = "你好"\n' });
    assert.deepEqual([page('en').title, page('zh').title], ['Extra', '更多']);
    assert.deepEqual(page('zh').blocks, [{ type: 'markdown', content: { html: '<p>你好</p>' } }]);

    // What the translation leaves out is still there
    const partly = drawPage(section('type = "markdown"\ncontent = "Hello"'), { 'content_zh/extra.toml': 'title = "更多"\n' }).page('zh');
    assert.deepEqual([partly.title, partly.blocks], ['更多', [{ type: 'markdown', content: { html: '<p>Hello</p>' } }]]);
  });
});
