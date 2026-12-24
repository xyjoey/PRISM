import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { withHints, HINT_MARK } from '../../engine/builder/model/hints.ts';
import { plain, readPapers } from '../../engine/builder/model/papers.ts';
import { withFile, type ProjectFiles } from '../../engine/builder/model/project.ts';
import { addMenuLink, addPage, CONFIG, languagesOf, pagesOf, tableOf } from '../../engine/builder/model/site.ts';
import { examplesIn, isTemplate, ownSettings, printOf, removeExamples, startClean, type Example } from '../../engine/builder/model/starter.ts';
import { readTable, setValue } from '../../engine/builder/model/toml.ts';
import { templateTexts } from '../../engine/schema/index.ts';
import { example, problemsIn, readTemplate } from './files.ts';

const template = readTemplate();
const BIB = 'content/publications.bib';

test('the Builder knows the example website', () => {
  const file = path.resolve(import.meta.dirname, '../../engine/builder/model/example.json');
  const settingsOf = (name: string) => {
    const { site, author, social } = readTable(template, name)!;
    const { title, description, last_updated } = tableOf(site);
    return { site: { title, description, last_updated }, author: tableOf(author), social: tableOf(social) };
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

  test('counts papers as examples only as long as they have their title', () => {
    const all = examplesIn(template, BIB);
    assert.equal(all.length, readPapers(template.texts[BIB]).length);
    const files = withFile(template, BIB, template.texts[BIB].replace(all[0].title, 'A Real Paper of Mine'));
    assert.equal(examplesIn(files, BIB).length, all.length - 1);
    assert.deepEqual(readPapers(removeExamples(files, BIB).texts[BIB]).map(({ fields }) => fields.title), ['A Real Paper of Mine']);
  });
});

describe('starting a website', () => {
  const answers = { position: 'PhD Student', institution: 'Harbour University', email: 'lin@harbour.example', photo: { size: 10 } };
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

  test('keeps settings, links and pictures that the user has added', () => {
    let files = setValue(template, CONFIG, ['author', 'name'], 'Mei Chen');
    files = setValue(files, CONFIG, ['social', 'github'], 'https://github.com/mei-chen');
    files = addMenuLink(files, '/cv.pdf', { en: 'CV', zh: '简历' });
    files = withFile(withFile(files, 'public/bio.jpg', { size: 5 }), 'content/custom.css', 'body {}');
    assert.equal(isTemplate(files), true);
    assert.deepEqual(ownSettings(files, CONFIG).author, { name: 'Mei Chen', avatar: '/bio.jpg' });

    const next = startClean(files, { names: { en: 'Mei Chen' }, position: '', institution: '', email: '' });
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
  const files = startClean(template, { names: { en: 'Ada' }, position: '', institution: '', email: '' });
  const shown = withHints(files, languagesOf(files));
  assert.ok(Object.values(shown).some((text) => text.includes(HINT_MARK)));
  assert.ok(!Object.values(files.texts).some((text) => text.includes(HINT_MARK)));
});
