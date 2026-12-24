import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { withHints, HINT_MARK } from '../../engine/builder/model/hints.ts';
import { plain, readPapers } from '../../engine/builder/model/papers.ts';
import { withFile, type ProjectFiles } from '../../engine/builder/model/project.ts';
import { addMenuLink, addPage, CONFIG, languagesOf, listOf, pagesOf, tableOf } from '../../engine/builder/model/site.ts';
import { examplesIn, isTemplate, isUntouched, ownSettings, printOf, removeExamples, startClean, type Example } from '../../engine/builder/model/starter.ts';
import { readTable, setValue } from '../../engine/builder/model/toml.ts';
import { templateTexts } from '../../engine/schema/index.ts';
import { drawSite } from '../writing/site.ts';
import { example, problemsIn, readTemplate } from './files.ts';

const template = readTemplate();
const BIB = 'content/publications.bib';

test('the Builder knows the example website', () => {
  const file = path.resolve(import.meta.dirname, '../../engine/builder/model/example.json');
  const settingsOf = (name: string) => {
    const config = readTable(template, name)!;
    const { title, description } = tableOf(config.site);
    // How the website works is no question of whose it is
    const personal = Object.entries(config).filter(([part]) => !['navigation', 'i18n', 'features', 'theme', 'badges'].includes(part));
    return { ...Object.fromEntries(personal), site: { title, description } };
  };
  const present: Example = {
    texts: Object.fromEntries(Object.entries(template.texts).map(([name, text]) => [name, printOf(text)])),
    assets: Object.fromEntries(Object.entries(template.assets).map(([name, { size }]) => [name, size])),
    papers: Object.fromEntries(readPapers(template.texts[BIB]).map(({ key, fields }) => [key, plain(fields.title)])),
    settings: Object.fromEntries(Object.keys(template.texts).filter((name) => name.endsWith('/config.toml')).map((name) => [name, settingsOf(name)])),
  };
  if (process.env.UPDATE_EXAMPLE) fs.writeFileSync(file, `${JSON.stringify(present, null, 2)}\n`);
  // Without this, new users would have to take out the example by hand
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), JSON.parse(JSON.stringify(present)), 'The example website has changed. Run: UPDATE_EXAMPLE=1 node --test tests/builder/starter.test.ts');
});

describe('the example website', () => {
  test('is told apart from a website that somebody has made', () => {
    assert.equal(isTemplate(template), true);
    assert.equal(isTemplate(example), false);
  });

  const own: Array<[string, ProjectFiles]> = [
    ['a text', withFile(template, 'content/bio.md', `${template.texts['content/bio.md']} I also row.`)],
    ['a paper', withFile(template, BIB, `${template.texts[BIB]}\n@misc{own, title = {Mine}}\n`)],
    ['a page', addPage(template, { name: 'talks', type: 'card', titles: { en: 'Talks', zh: '报告' } })],
    ['a translation', withFile(template, 'content_zh/news.toml', 'news = []\n')],
  ];
  for (const [name, files] of own) test(`is no example any more with ${name} of the user`, () => assert.equal(isTemplate(files), false));

  test('is worth keeping as soon as one file is different', () => {
    assert.equal(isUntouched(template), true);
    for (const file of [CONFIG, 'content/custom.css']) assert.equal(isUntouched(withFile(template, file, 'x')), false, file);
    assert.equal(isUntouched(withFile(template, 'public/me.jpg', { size: 1 })), false);
    assert.equal(isUntouched(withFile(template, 'public/bio.jpg', undefined)), false);
  });

  test('counts papers as examples only as long as they have their title', () => {
    const all = examplesIn(template, BIB);
    assert.equal(all.length, readPapers(template.texts[BIB]).length);
    const files = withFile(template, BIB, template.texts[BIB].replace(all[0].title, 'A Real Paper of Mine'));
    assert.equal(examplesIn(files, BIB).length, all.length - 1);
    assert.deepEqual(readPapers(removeExamples(files, BIB).texts[BIB]).map(({ fields }) => fields.title), ['A Real Paper of Mine']);
  });

  test('has only cards that can be taken out together', () => {
    const cards = ['projects', 'teaching', 'awards'].flatMap((page) => [`content/${page}.toml`, `content_zh/${page}.toml`]);
    for (const file of cards) assert.deepEqual(readTable(removeExamples(template, file), file)!.items, [], file);
  });

  test('has no part in a card of the user that still has a link of the example', () => {
    const file = 'content/teaching.toml';
    const card = 'title = "Physics II for Engineers"\nlinks = [{ label = "Course page", url = "https://example.com/computational-physics" }]';
    assert.deepEqual(examplesIn(withFile(template, file, `type = "card"\n\n[[items]]\n${card}\n`), file), []);
  });
});

describe('starting a website', () => {
  const answers = { position: { en: 'PhD Student', zh: '博士生' }, institution: { en: 'Harbour University', zh: '海港大学' }, social: { email: 'lin@harbour.example' }, photo: { size: 10 } };
  const cases: Array<[string, Record<string, string>, string[]]> = [
    ['in English', { en: 'Xiaoyu Lin' }, ['en']],
    ['in Chinese', { zh: '林小雨' }, ['zh']],
    ['in English and Chinese', { en: 'Xiaoyu Lin', zh: '林小雨' }, ['en', 'zh']],
    ['in Chinese and English', { zh: '林小雨', en: 'Xiaoyu Lin' }, ['zh', 'en']],
  ];

  for (const [name, names, codes] of cases) {
    test(`${name} leaves no example content`, () => {
      const files = startClean(template, { names, ...answers });
      assert.deepEqual(languagesOf(files).map(({ code }) => code), codes);
      assert.deepEqual(pagesOf(files, languagesOf(files)[0]).map((page) => page.name), ['about', 'publications']);
      assert.deepEqual(problemsIn(files), []);

      const everything = Object.values(files.texts).join('\n');
      for (const text of templateTexts) assert.ok(!everything.includes(text), text);
      assert.deepEqual(Object.keys(files.assets).sort(), ['public/favicon.svg', 'public/photo.jpg']);
      assert.equal(isTemplate(files), false);
    });
  }

  test('keeps the icons of the buttons in every language', () => {
    const iconsOf = (names: Record<string, string>) => listOf(readTable(startClean(template, { names }), 'content/publications.toml')?.buttons).map(({ field, icon }) => [field, icon]);
    const english = iconsOf({ en: 'Xiaoyu Lin' });
    assert.ok(english.some(([, icon]) => icon));
    const answers: Array<Record<string, string>> = [{ zh: '林小雨' }, { zh: '林小雨', en: 'Xiaoyu Lin' }];
    for (const names of answers) assert.deepEqual(iconsOf(names), english);
  });

  test('keeps the colours of the badges in every language', () => {
    const coloursOf = (names: Record<string, string>) => listOf(readTable(startClean(template, { names }), 'content/config.toml')?.badges).map(({ name, color }) => [name, color]);
    const english = coloursOf({ en: 'Xiaoyu Lin' });
    assert.deepEqual(english[0], ['Best Paper', 'goldenrod']);
    assert.deepEqual(coloursOf({ zh: '林小雨' }).slice(0, english.length), english);
  });

  test('puts all answers of the quick start into the website', () => {
    const papers = [2019, 2021, 2024, 2023].map((year) => ({ type: 'article', key: '', fields: { title: `Harbours in ${year}`, author: 'Xiaoyu Lin', year: String(year) } }));
    const files = startClean(template, {
      names: { zh: '林小雨', en: 'Xiaoyu Lin' }, ...answers,
      bio: { zh: '我研究潮汐。', en: 'I study tides.' }, interests: { zh: ['潮汐', '海港'], en: [] },
      pages: ['publications', 'blog', 'teaching', 'news'], papers, theme: { name: 'paper', accent: '#1e5aa8' },
    });
    assert.deepEqual(problemsIn(files).filter((problem) => !problem.includes('blog-empty')), []);
    assert.equal(problemsIn(files).length, 1, 'both languages share the posts');
    const [main, second] = languagesOf(files);
    assert.deepEqual(pagesOf(files, main).map(({ title }) => title), ['关于我', '论文', '教学', '博客']);
    assert.ok('content/blog.toml' in files.texts, 'the blog is at /blog');
    assert.deepEqual(pagesOf(files, second).map(({ title }) => title), ['About', 'Publications', 'Teaching', 'Blog']);
    const { author, theme, social } = readTable(files, CONFIG)!;
    assert.deepEqual([tableOf(author).title, tableOf(author).institution], ['博士生', '海港大学']);
    assert.equal(tableOf(readTable(files, 'content_en/config.toml')!.author).institution, 'Harbour University');
    assert.deepEqual([tableOf(theme).name, tableOf(theme).accent, tableOf(social).email], ['paper', '#1e5aa8', 'lin@harbour.example']);
    assert.equal(files.texts['content/bio.md'], '我研究潮汐。\n');
    assert.deepEqual(tableOf(readTable(files, 'content/about.toml')!.profile).research_interests, ['潮汐', '海港']);
    assert.ok('content/news.toml' in files.texts);
    assert.deepEqual(readPapers(files.texts[BIB]).filter(({ fields }) => fields.selected).map(({ fields }) => fields.year), ['2021', '2024', '2023']);
  });

  test('shows what has only one language in both', () => {
    const files = startClean(template, { names: { en: 'Xiaoyu Lin', zh: '林小雨' }, bio: { en: 'I study tides.' }, interests: { en: ['Harbours'] }, pages: ['publications', 'news', 'cv', 'awards'] });
    assert.deepEqual(Object.keys(files.texts).filter((file) => file.startsWith('content_zh/')).sort(), ['about', 'awards', 'config', 'cv', 'publications'].map((name) => `content_zh/${name}.toml`));
    assert.doesNotMatch(files.texts['content_zh/about.toml'], /profile/);
    const texts = { ...files.texts, 'content/news.toml': '[[news]]\ncontent = "A new tide gauge"\n' };
    const chinese = drawSite(texts).pages['zh/index.html'].split('<script id="prism-data"')[0];
    for (const text of ['I study tides.', 'Harbours', 'A new tide gauge', '林小雨']) assert.ok(chinese.includes(text), text);
  });

  test('keeps the address and the icon in one place when the main language changes', () => {
    const files = startClean(setValue(template, CONFIG, ['site', 'url'], 'https://lin.example'), { names: { zh: '林小雨', en: 'Xiaoyu Lin' } });
    assert.deepEqual(['content', 'content_en'].map((folder) => tableOf(readTable(files, `${folder}/config.toml`)!.site).url), ['https://lin.example', undefined]);
    assert.deepEqual(problemsIn(files), []);
  });

  for (const [names, own] of [[{ en: 'Xiaoyu Lin', zh: '' }, undefined], [{ en: '', zh: '林小雨' }, '林小雨']] as Array<[Record<string, string>, string | undefined]>) {
    test(`needs only one name for two languages, such as ${names.en || names.zh}`, () => {
      const files = startClean(template, { names });
      assert.deepEqual(languagesOf(files).map(({ code }) => code), ['en', 'zh']);
      assert.deepEqual(problemsIn(files), []);
      const nameIn = (file: string) => [tableOf(readTable(files, file)!.author).name, tableOf(readTable(files, file)!.site).title];
      assert.deepEqual(nameIn(CONFIG), [names.en || names.zh, names.en || names.zh]);
      // Without a name of its own, the translation takes the one of the main language
      assert.deepEqual(nameIn('content_zh/config.toml'), [own, own]);
    });
  }

  test('can do without papers', () => {
    const files = startClean(template, { names: { en: 'Ada' }, pages: ['cv'] });
    assert.deepEqual(pagesOf(files, languagesOf(files)[0]).map((page) => page.name), ['about', 'cv']);
    assert.deepEqual(problemsIn(files), []);
  });

  test('keeps settings, links and pictures that the user has added', () => {
    let files = setValue(template, CONFIG, ['author', 'name'], 'Mei Chen');
    files = setValue(files, CONFIG, ['social', 'github'], 'https://github.com/mei-chen');
    files = addMenuLink(files, '/cv.pdf', { en: 'CV', zh: '简历' });
    files = withFile(withFile(files, 'public/bio.jpg', { size: 5 }), 'content/custom.css', 'body {}');
    assert.equal(isTemplate(files), true);
    assert.deepEqual(ownSettings(files, CONFIG).author, { name: 'Mei Chen', avatar: '/bio.jpg' });

    const next = startClean(files, { names: { en: 'Mei Chen' } });
    const config = readTable(next, CONFIG)!;
    assert.equal(tableOf(config.author).avatar, '/bio.jpg');
    assert.equal(tableOf(config.social).github, 'https://github.com/mei-chen');
    assert.equal(tableOf(config.social).orcid, undefined);
    assert.equal(tableOf(config.site).favicon, '/favicon.svg');
    assert.ok(next.assets['public/bio.jpg']);
    assert.equal(next.texts['content/custom.css'], 'body {}');
    assert.deepEqual(pagesOf(next, languagesOf(next)[0]).map(({ title }) => title), ['About', 'Publications', 'CV']);
  });
});

test('hints are only in the copy for the preview', () => {
  const files = startClean(template, { names: { en: 'Ada' } });
  const shown = withHints(files, languagesOf(files));
  assert.ok(Object.values(shown).some((text) => text.includes(HINT_MARK)));
  assert.ok(!Object.values(files.texts).some((text) => text.includes(HINT_MARK)));

  const both = startClean(template, { names: { en: 'Ada', zh: '阿达' } });
  assert.match(withHints(both, languagesOf(both))['content_zh/bio.md'], /简介/);
  // The text of the main language says more than a hint
  const written = withFile(both, 'content/bio.md', 'I study tides.');
  assert.equal(withHints(written, languagesOf(written))['content_zh/bio.md'], undefined);
});
