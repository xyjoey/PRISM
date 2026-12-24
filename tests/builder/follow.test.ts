import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { follow, placesBefore } from '../../engine/builder/model/follow.ts';
import { withFile, type ProjectFiles } from '../../engine/builder/model/project.ts';
import { renamePageAddress } from '../../engine/builder/model/rename.ts';
import { addMenuLink, languagesOf, menuIn, movePage, pagesOf, removePage, renamePage, setField, setHidden } from '../../engine/builder/model/site.ts';
import { followOpened, fromAddress, toAddress } from '../../engine/builder/model/view-address.ts';
import type { View } from '../../engine/builder/ui/studio.ts';
import { blogSite } from './big-changes.ts';

const CONFIG = 'content/config.toml';
const [english, chinese] = languagesOf(blogSite);

describe('an open entry of a list is found again', () => {
  const card = (title: string, content = `About ${title}`) => ({ title, content });
  const [a, b, c] = ['a', 'b', 'c'].map((title) => card(title));
  const cases: Array<[string, object[], number, object[], number | undefined]> = [
    ['when others come above and below it', [a, b, c], 1, [card('x'), a, b, card('y'), c], 2],
    ['when it moves', [a, b, c], 2, [c, a, b], 0],
    ['when others go', [a, b, c], 2, [c], 0],
    ['when its title changes', [a, b, c], 1, [a, { ...b, title: 'bb' }, c], 1],
    ['when its title changes and another one comes above it', [a, b, c], 1, [card('x'), a, { ...b, title: 'bb' }, c], 2],
    ['when its only words change', [a, { title: 'b' }, c], 1, [a, { title: 'bb' }, c], 1],
    ['when it only has a date at first', [a, { date: '2025' }, c], 1, [a, { date: '2025', title: 'b' }, c], 1],
    ['when it is changed and another one with its title comes', [a, card('b', 'Two.'), c], 1, [card('b', 'One.'), a, { ...card('b', 'Two.'), date: '2025' }, c], 2],
    ['when it has nothing but a picture', [{ image: '/1.jpg' }, { image: '/2.jpg' }], 0, [{ image: '/2.jpg' }, { image: '/1.jpg' }], 1],
    ['next to a copy', [a, b, b, c], 2, [a, b, b, card('x'), c], 2],
    ['unless it is gone', [a, b, c], 1, [a, c], undefined],
    ['unless something else is in its place', [a, b, c], 1, [a, card('new'), c], undefined],
    ['unless it is gone and another one comes', [a, b, c], 1, [card('x'), a, c], undefined],
  ];
  for (const [name, old, place, now, next] of cases) test(name, () => assert.equal(follow(old as [], now as [], place), next));

  test('and new ones are known as new', () => assert.deepEqual(placesBefore([a, b], [card('x'), b, a, card('y')]), [-1, 1, 0, -1]));
});

describe('an open link', () => {
  const labs = ['https://lab.example/', 'https://b.example/', 'https://b.example/'].reduce((all, address, index) => addMenuLink(all, address, { en: `Lab ${index}`, zh: `实验室 ${index}` }), blogSite);
  const last = menuIn(labs).length - 1;
  const openAt = (index: number): View => ({ kind: 'link', index });
  const seen = (before: ProjectFiles, after: ProjectFiles, view: View) => followOpened(before, after, { view, shown: 'cv' }, 'content');

  test('goes along when the menu changes, here or in another program', () => {
    const moved = movePage(labs, last - 2, 1);
    assert.deepEqual(seen(labs, moved, openAt(last - 2)), { view: openAt(1), post: undefined, shown: 'cv' });
    assert.deepEqual(seen(moved, labs, openAt(1)).view, openAt(last - 2));
    const typed = setField(labs, CONFIG, ['navigation', last - 2, 'href'], 'https://lab.example/new');
    assert.deepEqual(seen(labs, typed, openAt(last - 2)).view, openAt(last - 2));
    const other = withFile(labs, CONFIG, labs.texts[CONFIG].replace('[[navigation]]', '[[navigation]]\ntitle = "New"\ntype = "link"\nhref = "/new.pdf"\n\n[[navigation]]'));
    assert.deepEqual(seen(labs, other, openAt(last)).view, openAt(last + 1));
  });

  test('is never a page in its old place', () => {
    const home = { view: { kind: 'page', page: 'about' }, shown: 'about' };
    assert.deepEqual(seen(labs, blogSite, openAt(last)), home);
    assert.deepEqual(seen(labs, removePage(labs, last - 2), openAt(last - 2)), home);
    const page = withFile(labs, CONFIG, labs.texts[CONFIG].replace(/title = "Lab 2"\ntype = "link"\nhref = ".*"/, 'title = "Talks"\ntype = "page"\ntarget = "talks"\nhref = "/talks"'));
    assert.deepEqual(seen(labs, page, openAt(last)), home);
  });

  test('stands in the address with where it leads to', () => {
    const addresses = [last - 2, last - 1, last].map((index) => toAddress(labs, { view: openAt(index) }));
    assert.deepEqual(addresses, ['#link=https%3A//lab.example/', '#link=https%3A//b.example/', '#link=https%3A//b.example/&number=2']);
    const viewIn = (files: ProjectFiles) => addresses.map((address) => fromAddress(files, address)!.view);
    assert.deepEqual(viewIn(labs), [last - 2, last - 1, last].map(openAt));
    assert.deepEqual(viewIn(movePage(labs, last - 2, 0)), [0, last - 1, last].map(openAt));
    assert.deepEqual(viewIn(blogSite), Array(3).fill({ kind: 'page', page: 'about' }));
    assert.deepEqual(fromAddress(labs, '#link=7')!.view, { kind: 'page', page: 'about' });
  });

  test('and another one with the same address are two entries', () => {
    const titles = (files: ProjectFiles) => [english, chinese].map((language) => pagesOf(files, language).slice(last - 2).map(({ title, hidden }) => title + (hidden ? ' hidden' : '')));
    assert.deepEqual(titles(labs), [['Lab 0', 'Lab 1', 'Lab 2'], ['实验室 0', '实验室 1', '实验室 2']]);
    assert.deepEqual(titles(removePage(labs, last)), [['Lab 0', 'Lab 1'], ['实验室 0', '实验室 1']]);
    assert.deepEqual(titles(removePage(labs, last - 1)), [['Lab 0', 'Lab 2'], ['实验室 0', '实验室 2']]);
    assert.deepEqual(titles(setHidden(labs, last, true)), [['Lab 0', 'Lab 1', 'Lab 2 hidden'], ['实验室 0', '实验室 1', '实验室 2 hidden']]);
    assert.deepEqual(titles(renamePage(labs, last, chinese, '新名称')), [['Lab 0', 'Lab 1', 'Lab 2'], ['实验室 0', '实验室 1', '新名称']]);
    assert.deepEqual(titles(movePage(labs, last, last - 2)), [['Lab 2', 'Lab 0', 'Lab 1'], ['实验室 2', '实验室 0', '实验室 1']]);
  });

  test('gets its new address in all languages', () => {
    const next = setField(labs, CONFIG, ['navigation', last, 'href'], 'https://c.example/');
    for (const file of [CONFIG, 'content_zh/config.toml']) assert.deepEqual(menuIn(next, file).slice(-2).map(({ href }) => href), ['https://b.example/', 'https://c.example/'], file);
    assert.equal(pagesOf(next, chinese)[last].title, '实验室 2');
  });
});

test('a page that is gone leaves the home page, and one with a new address stays open', () => {
  const open = (page: string) => ({ view: { kind: 'page' as const, page }, shown: page });
  const index = pagesOf(blogSite, english).findIndex(({ name }) => name === 'awards');
  const gone = removePage(blogSite, index);
  assert.deepEqual(followOpened(blogSite, gone, open('awards'), 'content'), { view: { kind: 'page', page: 'about' }, post: undefined, shown: 'about' });
  assert.deepEqual(fromAddress(gone, '#page=awards&language=zh'), { view: { kind: 'page', page: 'about' }, language: 'zh' });

  const renamed = movePage(renamePageAddress(blogSite, 'awards', 'prizes').files, index, 0);
  assert.deepEqual(followOpened(blogSite, renamed, open('awards'), 'content').view, { kind: 'page', page: 'prizes' });
  const broken = withFile(blogSite, CONFIG, '[site');
  assert.deepEqual(followOpened(blogSite, broken, open('awards'), 'content').view, open('awards').view);
  assert.deepEqual(followOpened(broken, blogSite, open('awards'), 'content').view, open('awards').view);
});
