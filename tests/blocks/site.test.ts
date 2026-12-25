import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { config, drawFiles, drawPage, linksIn, textIn } from './pages.ts';

const inTable = (table: string, fields: string) => config.replace(`[${table}]\n`, `[${table}]\n${fields}\n`);
const withConfig = (toml: string, files: Record<string, string> = {}) => drawFiles({ 'content/config.toml': toml, ...files });

describe('links under the photo', () => {
  const links = (fields: string, own = '') => withConfig(inTable('social', fields) + own).profile().links;

  it('keep their order, and [[links]] follow [social]', () => {
    const own = '\n[[links]]\nlabel = "Lab"\nurl = "https://example.org"\nicon = "flask-conical"\n';
    assert.deepEqual(links('github = "https://github.com/ada"\nemail = "me@example.org"', own).map(({ label }) => label), ['GitHub', 'Email', 'Lab']);
  });

  it('take an address or only the name on that website', () => {
    const address = (fields: string) => links(fields)[0].url;
    assert.equal(address('github = "ada"'), 'https://github.com/ada');
    assert.equal(address('github = "https://github.com/ada"'), 'https://github.com/ada');
    assert.equal(address('orcid = "0000-0002-1825-0097"'), 'https://orcid.org/0000-0002-1825-0097');
    assert.equal(address('mastodon = "@ada@example.social"'), 'https://example.social/@ada');
    assert.equal(address('cv = "/cv.pdf"'), '/cv.pdf');
  });

  it('dial the number that people mean', () => {
    const phone = (number: string) => links(`phone = "${number}"`).map(({ url, detail }) => [url, detail])[0];
    assert.deepEqual(phone('+44 (0)131 650 1000'), ['tel:+441316501000', ['+44 (0)131 650 1000']]);
    assert.equal(phone('+49 30 1234-0 ext. 89')[0], 'tel:+493012340');
    assert.equal(phone('(030) 1234')[0], 'tel:0301234');
    assert.deepEqual(phone('+44 131 650 1000 / +44 7700 900123'), [undefined, ['+44 131 650 1000 / +44 7700 900123']]);
    assert.equal(links('whatsapp = "+44 7700 900123"')[0].url, 'https://wa.me/447700900123');
    assert.equal(links('whatsapp = "https://chat.whatsapp.com/Ab12345"')[0].url, 'https://chat.whatsapp.com/Ab12345');
  });

  it('write to an e-mail address, with or without "mailto:"', () => {
    const expected = { url: 'mailto:ada@example.org', detail: ['ada (at) example.org'] };
    for (const address of ['ada@example.org', 'mailto:ada@example.org', 'MAILTO: ada@example.org']) {
      assert.deepEqual(links(`email = "${address}"`).map(({ url, detail }) => ({ url, detail })), [expected]);
    }
  });

  it('name Google Maps, and other maps in general', () => {
    const button = (address: string) => links(`location = "London"\nlocation_url = "${address}"`)[0].action;
    for (const address of ['https://maps.google.com', 'https://www.google.co.uk/maps/place/London', 'google.com/maps', 'https://maps.app.goo.gl/example', 'https://goo.gl/maps/example']) assert.equal(button(address), 'Google Map', address);
    for (const address of ['https://www.openstreetmap.org/#map=12', 'https://j.map.baidu.com/ab/c', 'https://example.org/google.com/', 'https://notgoogle.com/maps', '']) assert.equal(button(address), 'Open map', address);
  });

  it('tell names with a dot from websites', () => {
    const shown = (fields: string) => links(fields).map(({ url, detail }) => url ?? detail)[0];
    assert.deepEqual(shown('wechat = "zhang.san"'), ['zhang.san']);
    assert.deepEqual(shown('discord = "ada.lovelace"'), ['ada.lovelace']);
    assert.equal(shown('discord = "discord.gg/ada"'), 'https://discord.gg/ada');
    assert.equal(shown('medium = "ada.medium.com"'), 'https://ada.medium.com');
    assert.equal(shown('medium = "ada"'), 'https://medium.com/@ada');
    assert.equal(shown('website = "ada.example.org"'), 'https://ada.example.org');
  });

  it('of your own look like those in a section', () => {
    const own = (fields: string) => links('', `\n[[links]]\n${fields}\n`).map(({ label, url, detail }) => ({ label, url, detail }));
    assert.deepEqual(own('url = "https://www.example.org/lab/"'), [{ label: 'example.org/lab', url: 'https://www.example.org/lab/', detail: undefined }]);
    assert.deepEqual(own('label = "Office"\ndetail = "Room 1\\nFirst floor"'), [{ label: 'Office', url: undefined, detail: ['Room 1', 'First floor'] }]);
  });

  it('show what is no address, and everything unknown under its own name', () => {
    assert.deepEqual(links('wechat = "ada1815"').map(({ url, detail }) => ({ url, detail })), [{ url: undefined, detail: ['ada1815'] }]);
    assert.deepEqual(links('phones = ["1234", "5678"]').map(({ label, detail }) => ({ label, detail })), [{ label: 'Phones', detail: ['1234', '5678'] }]);
    assert.deepEqual(links('my_lab = "https://example.org"').map(({ label, url }) => ({ label, url })), [{ label: 'My lab', url: 'https://example.org' }]);
  });

  it('leave out what is empty or has the wrong kind of value', () => {
    assert.deepEqual(links('github = ""\nlinkedin = 5\nemail = ""\nwebsite = ["a"]', '\n[[links]]\nlabel = "Empty"\n').filter(({ url, detail }) => !url && !detail), []);
  });
});

describe('the photo and the lines below it', () => {
  it('can be round, cropped elsewhere and a link', () => {
    const { main } = withConfig(inTable('author', 'avatar_shape = "circle"\navatar_position = "50% 20%"\navatar_link = "/publications"'));
    assert.match(main(), /<a [^>]*href="\.\/publications\/"[^>]*>.*object-position:50% 20%/);
    assert.match(main(), /rounded-full/);
    assert.doesNotMatch(main(), /--photo-share:/);
  });

  it('can be larger or smaller, within limits', () => {
    const share = (size: string) => withConfig(inTable('author', `avatar_size = ${size}`)).main().match(/--photo-share:([\d.]+)/)?.[1];
    assert.deepEqual(['80', '100', '1', '900', '"80%"'].map(share), ['0.8', '1', '0.25', '1.5', undefined]);
  });

  it('take several lines with links, which stay out of the search results', () => {
    const toml = config.replace('institution = "Example"', 'institution = """\n[School](https://example.com), University\n**Lab**"""');
    const { main, pages } = withConfig(toml);
    assert.ok(linksIn(main()).includes('https://example.com'));
    assert.match(textIn(main()), /School , University Lab/);
    assert.doesNotMatch(pages['index.html'].split('</head>')[0], /\]\(https:\/\/example\.com|\*\*Lab/);
  });
});

describe('the footer', () => {
  it('shows own text and links', () => {
    const { footer } = withConfig(`${config}\n[footer]\ntext = "© **Ada**"\nlinks = [{ label = "Imprint", url = "/publications" }]\n`);
    assert.match(textIn(footer()), /© Ada Imprint Last updated: 2025 Built with PRISM/);
    assert.equal(linksIn(footer())[0], './publications/');
  });

  it('can leave out the date, but always names PRISM', () => {
    const { footer } = withConfig(`${config}\n[footer]\nshow_date = false\n`);
    assert.match(textIn(footer()), /^Built with PRISM/);
  });
});

describe('the menu', () => {
  const entry = (fields: string) => `${config}\n[[navigation]]\n${fields}\n`;

  it('links to files and other websites, with an icon', () => {
    const { menu } = withConfig(entry('title = "CV"\ntype = "link"\ntarget = "cv"\nhref = "/cv.pdf"\nicon = "file-text"'));
    assert.match(menu(), /<a [^>]*href="\.\/cv\.pdf"[^>]*>.*<svg.*CV<\/a>/);
    assert.match(menu(), /<a [^>]*target="_blank"[^>]*href="\.\/cv\.pdf"|<a [^>]*href="\.\/cv\.pdf"[^>]*target="_blank"/);
  });

  it('leaves out hidden pages, which keep their address', () => {
    const { menu, pages } = withConfig(entry('title = "Secret"\ntype = "page"\ntarget = "secret"\nhref = "/secret"\nhidden = true'), {
      'content/secret.toml': 'title = "Secret"\n[[sections]]\ntype = "markdown"\ncontent = "Text"\n',
    });
    assert.doesNotMatch(menu(), /Secret/);
    assert.match(pages['secret/index.html'], /<h1[^>]*>Secret<\/h1>/);
  });
});

it('link previews name the page and the website', () => {
  const { pages } = drawPage('title = "Extra"\ndescription = "More of it"\ntype = "text"\ncontent = "Text"\n', { menu: config.replace('title = "Example"', 'title = "Lovelace Lab"') });
  const previewOf = (file: string) => ['og:title', 'og:description', 'og:site_name'].map((name) => pages[file].match(`property="${name}" content="([^"]*)"`)?.[1]);
  assert.deepEqual(previewOf('extra/index.html'), ['Extra', 'More of it', 'Lovelace Lab']);
  assert.deepEqual(previewOf('index.html'), ['Lovelace Lab', 'Example', 'Lovelace Lab']);
  assert.deepEqual(previewOf('publications/index.html'), ['Publications', 'Example', 'Lovelace Lab'], 'without a description of its own');
});

describe('own words and own code', () => {
  it('replaces the words of the interface for one language', () => {
    const more = 'title = "About"\n[[sections]]\ntype = "publications"\n';
    const files = { 'content/about.toml': more, 'content/publications.bib': '@article{a, title = {A}, author = {B}, year = {2024}}' };
    const { main, footer } = withConfig(`${config}\n[text]\nhome.viewAll = "Everything"\nfooter.lastUpdated = "Changed"\nhome.unknown = "x"\nprofile = "x"\n`, files);
    assert.match(textIn(main()), /Everything/);
    assert.match(textIn(footer()), /Changed: 2025/);

    const { pages } = withConfig(config, { ...files, 'content_zh/config.toml': '[text]\nhome.viewAll = "所有"\n' });
    assert.doesNotMatch(pages['index.html'], /所有/);
    assert.match(pages['zh/index.html'].split('<script id="prism-data"')[0], /所有/);
  });

  it('adds code to the head of every page only when there is some', () => {
    const code = '<script defer src="https://stats.example.org/count.js"></script>';
    const heads = (site: ReturnType<typeof drawFiles>) => ['index.html', 'publications/index.html'].map((page) => site.pages[page].split('</head>')[0].includes(code));

    assert.deepEqual(heads(withConfig(config)), [false, false]);
    assert.deepEqual(heads(withConfig(`${config}\n[head]\nhtml = '${code}'\n`)), [true, true]);
    assert.deepEqual(heads(withConfig(config, { 'content/head.html': code })), [true, true]);
  });
});

it('draws the page when settings have the wrong kind of value', () => {
  const wrong = `links = "x"\n${config.replace('[social]', 'avatar_shape = 5\navatar_position = []\n[social]')}
[footer]
text = 5
links = "x"
[text]
home = 5
[head]
html = 5
`;
  const { main } = drawPage('title = "Extra"\nsections = [{ type = "cards", items = [{ title = 5, tags = "x", links = "x" }] }, { type = "links", links = 5 }, { type = 7 }]', { menu: wrong });
  assert.match(textIn(main), /Extra 5/);
});

describe('a short config.toml', () => {
  it('needs no [social] and no [features]', () => {
    const { pages, warnings } = withConfig(config.replace(/\[(social|features)\][^[]*/g, ''));
    assert.match(pages['index.html'], /<h1/);
    assert.deepEqual(warnings, []);
  });
});
