import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { addLanguage, addMenuLink, addPage, addSection, arrangeSections, createPage, languagesOf, listOf, listPage, movePage, othersWithSection, pagesOf, removeLanguage, removePage, removeSection, renamePage, setField, toAddressName, translateFiles, unlistedPages } from '../../engine/builder/model/site.ts';
import { arrangeList, EditRefused, moved, readTable, removeEntry, rewriteFile, setValue, writeText } from '../../engine/builder/model/toml.ts';
import { duplicateSection } from '../../engine/builder/model/duplicate.ts';
import { withFile, type ProjectFiles } from '../../engine/builder/model/project.ts';
import { example, problemsIn } from './files.ts';

const [english, chinese] = languagesOf(example);
const menu = (files: ProjectFiles, language = english) => pagesOf(files, language).map(({ title }) => title);
const sectionsOf = (files: ProjectFiles, file = 'content/about.toml') => listOf(readTable(files, file)?.sections).map(({ id }) => id);

test('the example has two languages', () => {
  assert.deepEqual(languagesOf(example).map(({ code, folder, isDefault }) => [code, folder, isDefault]), [['en', 'content', true], ['zh', 'content_zh', false]]);
});

describe('pages', () => {
  test('move together with everything that is in their block', () => {
    const next = movePage(example, 3, 1);
    assert.deepEqual(menu(next), ['About', 'CV', 'Papers', 'Awards', 'Slides']);
    assert.deepEqual(problemsIn(next), []);
  });

  test('have a name for each language', () => {
    const next = renamePage(example, 1, chinese, '我的论文');
    assert.equal(menu(next)[1], 'Papers');
    assert.ok(menu(next, chinese).includes('我的论文'));
  });

  test('get a name in a translation that does not list them, and with it their place in its menu', () => {
    const added = [['Talks', 'page', 'target = "talks"\nhref = "/talks"'], ['Lab', 'link', 'href = "https://lab.example/"']].map(([title, type, rest]) => `[[navigation]]\ntitle = "${title}"\ntype = "${type}"\n${rest}\n\n`).join('');
    const config = example.texts['content/config.toml'];
    const at = config.lastIndexOf('[[navigation]]');
    const files = withFile(example, 'content/config.toml', config.slice(0, at) + added + config.slice(at));
    const talks = menu(files).indexOf('Talks');
    const next = [...'实验室'].reduce((all, _, count, letters) => renamePage(all, talks + 1, chinese, letters.slice(0, count + 1).join('')), renamePage(files, talks, chinese, '报告'));
    assert.deepEqual(menu(next, chinese).slice(talks), ['报告', '实验室', menu(example, chinese).at(-1)]);
    assert.deepEqual(listOf(readTable(next, 'content_zh/config.toml')?.navigation).map(({ href }) => href), ['/publications', '/talks', 'https://lab.example/']);
    assert.equal(next.texts['content/config.toml'], files.texts['content/config.toml']);
  });

  test('keep their name while somebody types a new one, and are never without one', () => {
    const next = renamePage(example, 2, english, '');
    assert.equal(next, example);
    const nameless = withFile(example, 'content/config.toml', example.texts['content/config.toml'].replace('title = "Awards"', 'title = ""').replace('title = "Slides"', 'title = ""'));
    assert.deepEqual(menu(nameless).slice(2), [readTable(example, 'content/awards.toml')!.title, 'CV', '/slides.pdf']);
  });

  test('can be made for a menu entry that leads nowhere', () => {
    const broken = { ...example, texts: { ...example.texts } };
    delete broken.texts['content/awards.toml'];
    assert.notDeepEqual(problemsIn(broken), []);
    const next = createPage(broken, { name: 'awards', type: 'card', titles: { en: 'Awards', zh: '奖项' } });
    assert.deepEqual(menu(next), menu(example));
    assert.deepEqual(problemsIn(next), []);
  });

  test('never take a file that another page uses', () => {
    const bio = ['content/bio.md', 'content_zh/bio.md'].map((file) => example.texts[file]);
    const next = addPage(example, { name: 'Bio', type: 'text', titles: { en: 'Bio', zh: '详细简介' } });
    assert.deepEqual(['content/bio.md', 'content_zh/bio.md'].map((file) => next.texts[file]), bio);
    assert.equal(readTable(next, 'content/bio-2.toml')?.source, 'bio-2.md');
    assert.equal(next.texts['content/bio-2.md'], '');
  });

  for (const type of ['card', 'text', 'page', 'publication']) {
    test(`show the main language until somebody translates them, such as one of the kind "${type}"`, () => {
      const next = addPage(example, { name: 'talks', type, titles: { en: 'Talks', zh: '报告' } });
      assert.deepEqual({ ...readTable(next, 'content_zh/talks.toml') }, { type, title: '报告' });
      assert.deepEqual(Object.keys(next.texts).filter((file) => /^content_zh\/talks/.test(file)), ['content_zh/talks.toml']);
      assert.deepEqual(problemsIn(next), []);
    });
  }

  test('can be added in all languages', () => {
    const next = addPage(example, { name: 'Teaching & more', type: 'card', titles: { en: 'Teaching', zh: '教学' } });
    assert.equal(readTable(next, 'content/teaching-more.toml')?.title, 'Teaching');
    assert.equal(readTable(next, 'content_zh/teaching-more.toml')?.title, '教学');
    assert.equal(menu(next).at(-1), 'Teaching');
    assert.equal(menu(next, chinese).at(-1), '教学');
    assert.deepEqual(problemsIn(next), []);
  });

  test('get an address in plain letters, or none if the title has a meaning only in others', () => {
    const titles = ['Solving the Schrödinger equation in Zürich', 'Łódź, Straße & Ørsted', '2026', '2026 年终总结：我读了哪些论文', '年终总结（第 1 版）', '用 Python 画图'];
    assert.deepEqual(titles.map(toAddressName), ['solving-the-schrodinger-equation-in-zurich', 'lodz-strasse-orsted', '2026', '', '', 'python']);
  });

  test('never take the address of another page', () => {
    const titles = { en: 'CV', zh: '简历' };
    const next = addPage(example, { name: 'cv', type: 'text', titles });
    assert.ok(next.texts['content/cv-2.toml']);
    assert.equal(next.texts['content/cv.toml'], example.texts['content/cv.toml']);
  });

  test('may have the name of a folder with pictures in public/', () => {
    const pageWith = (path: string) => Object.keys(addPage({ ...example, assets: { [path]: { size: 1 } } }, { name: 'notes', type: 'blog', titles: { en: 'Notes', zh: '笔记' } }).texts).filter((name) => name.startsWith('content/notes'));
    assert.deepEqual(pageWith('public/notes/engine.jpg'), ['content/notes.toml']);
    assert.deepEqual(pageWith('public/notes/index.html'), ['content/notes-2.toml']);
  });

  test('take the files along that only they use', () => {
    const next = removePage(example, 3);
    assert.deepEqual(menu(next), ['About', 'Papers', 'Awards', 'Slides']);
    assert.equal(next.texts['content/cv.toml'], undefined);
    assert.equal(next.texts['content/cv.md'], undefined);
    assert.deepEqual(problemsIn(next), []);
  });

  test('leave the papers, which the home page shows too', () => {
    const next = removePage(example, 1);
    assert.equal(next.texts['content/publications.bib'], example.texts['content/publications.bib']);
  });

  test('without a menu entry can be put back', () => {
    const files = { ...example, texts: { ...example.texts, 'content/talks.toml': 'type = "card"\ntitle = "Talks"\nitems = []\n' } };
    const [found] = unlistedPages(files);
    assert.equal(found.name, 'talks');
    const next = listPage(files, found.name, found.titles);
    assert.equal(menu(next).at(-1), 'Talks');
    assert.deepEqual(unlistedPages(next), []);
  });

  test('links are entries without a page', () => {
    const next = addMenuLink(example, 'https://lab.example.org', { en: 'Lab', zh: '实验室' });
    assert.equal(pagesOf(next, english).at(-1)?.link, 'https://lab.example.org');
    assert.deepEqual(problemsIn(next), []);
  });
});

describe('sections', () => {
  const translated = translateFiles(example, ['about.toml'], 'content_zh');

  test('keep their order in all languages', () => {
    const next = arrangeSections(translated, 'about', 'content', moved(3, 2, 0));
    assert.deepEqual(sectionsOf(next), ['news', 'about', 'papers']);
    assert.deepEqual(sectionsOf(next, 'content_zh/about.toml'), ['news', 'about', 'papers']);
  });

  test('come with an empty file', () => {
    const next = addSection(translated, 'about', 'content', 'markdown');
    const added = listOf(readTable(next, 'content/about.toml')?.sections).at(-1)!;
    assert.equal(next.texts[`content/${added.source}`], '');
    assert.equal(sectionsOf(next, 'content_zh/about.toml').length, 4);
    assert.equal(next.texts[`content_zh/${added.source}`], undefined);
  });

  test('come with a title in each language, also when they are the first ones', () => {
    const page = addPage(example, { name: 'talks', type: 'page', titles: { en: 'Talks', zh: '报告' } });
    for (const folder of ['content', 'content_zh']) {
      const next = addSection(page, 'talks', folder, 'list');
      assert.deepEqual(['content', 'content_zh'].map((each) => listOf(readTable(next, `${each}/talks.toml`)?.sections).map(({ title }) => title)), [['News'], ['动态']], folder);
      assert.deepEqual(problemsIn(next), []);
    }
  });

  test('are still those of the main language in a translation without a list of its own', () => {
    const short = withFile(example, 'content_zh/about.toml', 'sections = []\n[profile]\nresearch_interests = ["分析机"]\n');
    for (const next of [addSection(short, 'about', 'content', 'markdown'), arrangeSections(short, 'about', 'content', [2, 0, 1]), duplicateSection(short, 'about', 'content', 0, (title) => title)]) {
      assert.equal(next.texts['content_zh/about.toml'], short.texts['content_zh/about.toml']);
    }
    // The copy of a text has its translation, too
    assert.equal(duplicateSection(short, 'about', 'content', 0, (title) => title).texts['content_zh/bio-2.md'], example.texts['content_zh/bio.md']);
  });

  test('leave nothing behind', () => {
    const next = removeSection(translated, 'about', 'content', 2);
    assert.deepEqual(sectionsOf(next), ['about', 'papers']);
    assert.deepEqual(sectionsOf(next, 'content_zh/about.toml'), ['about', 'papers']);
    assert.equal(next.texts['content/news.toml'], undefined);
    assert.deepEqual(problemsIn(next), []);
  });

  test('can go from one language, and what the others show stays', () => {
    const chinese = 'content_zh/about.toml';
    assert.deepEqual(othersWithSection(translated, 'about', 'content_zh', 0).map(({ code }) => code), ['en']);
    assert.deepEqual(othersWithSection(example, 'about', 'content', 0), []);
    const next = removeSection(translated, 'about', 'content_zh', 0, true);
    assert.deepEqual([sectionsOf(next), sectionsOf(next, chinese)], [['about', 'papers', 'news'], ['papers', 'news']]);
    assert.deepEqual([next.texts['content/bio.md'], next.texts['content_zh/bio.md']], [example.texts['content/bio.md'], undefined]);
    assert.deepEqual(othersWithSection(next, 'about', 'content', 0), []);
    // Chinese has no news of its own and shows those in English
    const borrowed = withFile(translated, 'content_zh/news.toml', undefined);
    assert.equal(removeSection(borrowed, 'about', 'content', 2, true).texts['content/news.toml'], example.texts['content/news.toml']);
    // What only one language has stays where it is when the others move
    assert.deepEqual(sectionsOf(arrangeSections(next, 'about', 'content_zh', [1, 0])), ['about', 'news', 'papers']);

    const none = [0, 0].reduce((all) => removeSection(all, 'about', 'content_zh', 0, true), next);
    assert.equal(readTable(none, chinese)?.sections, false);
    assert.deepEqual(problemsIn(none), []);
  });

  test('never take another page along', () => {
    const files = withFile(example, 'content/cv.toml', `${example.texts['content/cv.toml']}\n[[sections]]\nid = "awards"\ntype = "cards"\nsource = "awards.toml"\n`);
    const { length } = sectionsOf(files, 'content/cv.toml');
    for (const next of [removeSection(files, 'cv', 'content', length - 1), removePage(files, 3)]) assert.equal(next.texts['content/awards.toml'], example.texts['content/awards.toml']);
  });
});

test('a translation starts with a copy, also where an empty file was', () => {
  const empty = withFile(withFile(example, 'content_zh/news.toml', 'news = []\n'), 'content_zh/about.toml', '');
  const next = translateFiles(empty, ['about.toml'], 'content_zh');
  assert.equal(next.texts['content_zh/news.toml'], example.texts['content/news.toml']);
  assert.equal(next.texts['content_zh/about.toml'], example.texts['content/about.toml']);
  assert.equal(next.texts['content_zh/bio.md'], example.texts['content_zh/bio.md']);
});

test('the last entry of a list in a translation does not bring back the original', () => {
  const news = withFile(example, 'content_zh/news.toml', '[[news]] # first\ncontent = "一"\n\n[[news]]\ncontent = "二"\n');
  const one = removeEntry(news, 'content_zh/news.toml', ['news'], 1);
  assert.equal(one.texts['content_zh/news.toml'], '[[news]] # first\ncontent = "一"\n');
  const none = removeEntry(one, 'content_zh/news.toml', ['news'], 0);
  assert.match(none.texts['content_zh/news.toml'], /^news = false\b/);
  assert.deepEqual(problemsIn(none), []);
  assert.match(arrangeList(none, 'content_zh/news.toml', ['news'], [{ content: '三' }]).texts['content_zh/news.toml'], /^news = \[\s*\{ content = "三" \}/);
  // The main language has no original
  assert.deepEqual(readTable(removeEntry(withFile(news, 'content/news.toml', '[[news]]\ncontent = "1"\n'), 'content/news.toml', ['news'], 0), 'content/news.toml')?.news, []);

  const config = 'content_zh/config.toml';
  const links = setValue(withFile(example, 'content/config.toml', `${example.texts['content/config.toml']}\n[[links]]\nurl = "/cv"\n`), config, ['links'], [{ url: '/cv' }]);
  const without = removeEntry(links, config, ['links'], 0);
  assert.equal(readTable(without, config)?.links, false);
  assert.deepEqual(readTable(arrangeList(without, config, ['links'], [{ url: '/cv' }]), config), readTable(links, config));
  assert.deepEqual(problemsIn(without), []);

  // In the settings, an empty list would stand in the way of the example that is written there as a comment
  const linked = setValue(example, 'content/config.toml', ['footer', 'links'], [{ label: 'CV', url: '/cv' }]);
  assert.match(linked.texts['content/config.toml'], /links/);
  assert.deepEqual(readTable(removeEntry(linked, 'content/config.toml', ['footer', 'links'], 0), 'content/config.toml')?.footer, {});
});

test('a text without words is no translation, so its file goes away', () => {
  assert.equal(writeText(example, 'content_zh/bio.md', ' \n').texts['content_zh/bio.md'], undefined);
  assert.equal(writeText(example, 'content/bio.md', '').texts['content/bio.md'], '');
  assert.equal(writeText(example, 'content_zh/bio.md', '新').texts['content_zh/bio.md'], '新');
});

test('languages can be added and removed', () => {
  const next = addLanguage(example, 'de');
  assert.deepEqual(languagesOf(next).map(({ code }) => code), ['en', 'zh', 'de']);
  assert.deepEqual(problemsIn(next), []);
  const back = removeLanguage(next, 'de');
  assert.deepEqual(languagesOf(back).map(({ code }) => code), ['en', 'zh']);
  assert.ok(!Object.keys(back.texts).some((file) => file.startsWith('content_de/')));
});

test('the title of the website follows the name of its owner while both are the same', () => {
  const titleOf = (files: ProjectFiles) => (readTable(files, 'content/config.toml')?.site as { title: string }).title;
  const same = setField(example, 'content/config.toml', ['site', 'title'], 'Ada Lovelace');
  assert.equal(titleOf(setField(same, 'content/config.toml', ['author', 'name'], 'Ada King')), 'Ada King');
  // Also when the old name is deleted before the new one is typed
  const emptied = setField(same, 'content/config.toml', ['author', 'name'], undefined);
  assert.equal(titleOf(setField(emptied, 'content/config.toml', ['author', 'name'], 'Ada King')), 'Ada King');
  const own = setField(example, 'content/config.toml', ['site', 'title'], 'The Lovelace Lab');
  assert.equal(titleOf(setField(own, 'content/config.toml', ['author', 'name'], 'Ada King')), 'The Lovelace Lab');
});

test('a file that cannot be edited in one place is written anew, with a copy of the old one', () => {
  const file = 'content/awards.toml';
  const text = 'type = "card"\n\n[[items]]\ntitle = "A"\n\n[other]\nnote = "in between"\n\n[items.more]\nnote = "belongs to A"\n\n[[items]]\ntitle = "B"\n';
  const files = { ...example, texts: { ...example.texts, [file]: text } };
  let refusal: unknown;
  try {
    arrangeList(files, file, ['items'], [1, 0]);
  } catch (error) {
    refusal = error;
  }
  assert.ok(refusal instanceof EditRefused && refusal.next);
  const next = rewriteFile(files, file, refusal.next);
  assert.equal(next.texts[`${file}.bak`], text);
  assert.deepEqual(listOf(readTable(next, file)?.items).map(({ title }) => title), ['B', 'A']);
});
