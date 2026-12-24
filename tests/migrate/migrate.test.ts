import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeReport, migrate, MigrationError } from '../../engine/migrate/index.ts';
import { Migration } from '../../engine/migrate/migration.ts';
import { adding, codes, config, find, move, oldSite, read } from './old-site.ts';

test('a website without changes keeps its files as they are', () => {
  const moved = move();
  for (const file of ['content/about.toml', 'content/bio.md', 'content/publications.toml', 'content/publications.bib']) assert.equal(moved.files[file], oldSite[file]);
  assert.match(moved.files['content/config.toml'], /name = "Ada Lovelace" {2}# my name/);
  assert.deepEqual(Object.keys(moved.publicFiles), ['ada.jpg']);
  assert.equal(moved.report.from, '1.3.3');
  assert.deepEqual(codes(moved), []);
});

test('photos keep the part that PRISM 1 showed', () => {
  assert.equal(config(move().files).author.avatar_position, '32% center');
});

test('a folder around the files, Windows line ends and junk make no difference', () => {
  const zip = Object.fromEntries(Object.entries(oldSite).map(([path, text]) => [`site-main/${path}`, new TextEncoder().encode(text.replaceAll('\n', '\r\n'))]));
  const moved = migrate({ ...zip, 'site-main/node_modules/x/content/config.toml': 'x', '__MACOSX/site-main/._a': 'x', 'site-main/out/index.html': 'x' });
  assert.deepEqual(moved.files, move().files);
  assert.deepEqual(codes(moved), []);
});

test('says what is wrong with something that is not a PRISM 1 website', () => {
  assert.throws(() => migrate({ 'index.html': 'x' }), (error) => error instanceof MigrationError && error.code === 'no-site' && /未找到/.test(error.describe('zh')));
  assert.throws(() => move({ 'engine/node/build.ts': 'x' }), { code: 'is-new' });
});

test('does not change the files that it is given', () => {
  const files = Object.freeze({ ...oldSite });
  migrate(files);
  assert.deepEqual(files, oldSite);
});

test('contacts of PRISM 1.0 move to [social]', () => {
  const { files } = move({ 'content/config.toml': oldSite['content/config.toml'].replace('avatar =', 'location = "London"\navatar =') });
  assert.equal(config(files).social.location, 'London');
  assert.equal(config(files).author.location, undefined);
});

test('other names of the owner become aliases', () => {
  const { files } = move({ 'content/config.toml': oldSite['content/config.toml'].replace('avatar =', 'chinese_name = "爱达"\navatar =') });
  assert.deepEqual(config(files).author.aliases, ['爱达']);
});

test('a menu link to an own page is a page, and links lose the name of the repository', () => {
  const moved = move({
    ...adding('content/config.toml', '[[navigation]]\ntitle = "CV"\ntype = "link"\nhref = "/my-repo/cv"\n'),
    'content/cv.toml': 'type = "text"\ntitle = "CV"\nsource = "cv.md"\n',
    'content/cv.md': '[Photo](/my-repo/ada.jpg)\n',
    'next.config.ts': "const nextConfig = { basePath: '/my-repo' };\n",
  });
  assert.equal(moved.files['content/cv.md'], '[Photo](/ada.jpg)\n');
  assert.deepEqual(config(moved.files).navigation[2], { title: 'CV', type: 'page', href: '/cv', target: 'cv' });
});

test('a menu link to a file stays a link, also when a page has the same name', () => {
  const entry = { title: 'CV', type: 'link', target: 'cv', href: '/cv.pdf' };
  const { files } = move({ ...adding('content/config.toml', '[[navigation]]\ntitle = "CV"\ntype = "link"\ntarget = "cv"\nhref = "/cv.pdf"\n'), 'content/cv.toml': 'type = "text"\ntitle = "CV"\nsource = "cv.md"\n', 'public/cv.pdf': 'x' });
  assert.deepEqual(config(files).navigation[2], entry);
});

test('whatever is left over is named in both languages, with its file and line', () => {
  const moved = move({ ...adding('content/config.toml', '[weather]\ncity = "London"\n'), 'src/components/Clock.tsx': 'export default function Clock() {\n  return <p>Tea time in London</p>;\n}\n' });
  const [en, zh] = [describeReport(moved.report, 'en'), describeReport(moved.report, 'zh')];
  for (const text of [en, zh]) {
    assert.match(text, /weather/);
    assert.match(text, /`src\/components\/Clock\.tsx(, line |，第 )1/);
    assert.match(text, /Tea time in London/);
    assert.doesNotMatch(text, /\{\w+\}/);
  }
  assert.match(moved.files['old-code/src/components/Clock.tsx.txt'], /Tea time/);
});

test('the report writes the same sentence for several places once', () => {
  const { report } = move({ 'src/lib/a.ts': 'export const a = 1;\n', 'src/lib/b.ts': 'export const b = 2;\n' });
  assert.equal(describeReport(report, 'en').match(/Components of your own/g)?.length, 1);
});

test('only pictures that a text shows leave content/ for public/', () => {
  const moved = move({ 'content/bio.md': '![](/plan.png)\n', 'content/plan.png': new Uint8Array([1, 2]), 'content/private/review.docx': 'x', 'content/ideas.txt': 'x', 'content/ada.jpg': 'another photo' });
  assert.deepEqual(Object.keys(moved.publicFiles).sort(), ['ada.jpg', 'plan.png']);
  assert.equal(new TextDecoder().decode(moved.publicFiles['ada.jpg']), 'a photo');
  assert.equal(find(moved, 'content-files-left')?.params.count, 3);
  assert.equal(moved.files['content/ideas.txt'], undefined);
});

test('the date of the example is only named once', () => {
  const moved = move({ 'content/config.toml': oldSite['content/config.toml'].replace('[author]', 'last_updated = "November 18, 2025"\n\n[author]') });
  assert.deepEqual(codes(moved), ['date-of-template']);
});

test('texts that find no place are named', () => {
  const moved = move({
    ...adding('content/config.toml', '[[navigation]]\ntitle = "Notes"\ntype = "page"\ntarget = "notes"\nhref = "/notes"\n'),
    'content/notes.toml': '[[posts]]\ntitle = "A"\nfile = "notes/a.md"\n\n[[sections]]\ntype = "markdown"\ncontent = "Read these first"\n',
    'content/notes/a.md': 'Hello.\n',
  });
  assert.match(String(find(moved, 'lost')?.params.texts), /Read these first/);
});

test('one odd value does not stop the rest', () => {
  const site = new Migration({ ...oldSite }, {});
  site.attempt(() => {
    site.files['content/bio.md'] = 'half';
    site.files['content/new.md'] = 'new';
    site.note('people');
    throw new Error('Too odd');
  }, 'content/bio.md');
  assert.deepEqual([site.files['content/bio.md'], site.files['content/new.md']], [oldSite['content/bio.md'], undefined]);
  assert.deepEqual(site.findings, [{ code: 'failed', file: 'content/bio.md', params: { reason: 'Too odd' } }]);

  const moved = move({
    'next.config.ts': "const nextConfig = { basePath: '/my-repo' };\n",
    'content/bio.md': '[Offer](/my-repo/50%off.pdf)\n',
    'public/50%off.pdf': 'x',
    'content/publications.bib': oldSite['content/publications.bib'].replace('year =', 'link = {https://example.org},\n  year ='),
    'src/components/publications/PublicationsList.tsx': 'const address = pub.tags.link;\n',
  });
  assert.equal(find(moved, 'failed'), undefined);
  assert.equal(moved.files['content/bio.md'], '[Offer](/50%off.pdf)\n');
  assert.deepEqual(read(moved.files, 'content/publications.toml').buttons, [{ field: 'link', label: 'Link' }]);
});

test('levels and dead ends leave the menu', () => {
  const entry = (title: string, more: string) => `[[navigation]]\ntitle = "${title}"\n${more}\n`;
  const moved = move({
    ...adding('content/config.toml', entry('Work', 'type = "group"') + entry('CV', 'type = "page"\ntarget = "cv"\nhref = "/cv"\nparent = "Work"') + entry('Gone', 'type = "page"\ntarget = "gone"\nhref = "/gone"')),
    'content/cv.toml': 'type = "text"\ntitle = "CV"\nsource = "cv.md"\n',
    'content/cv.md': 'Born 1815.\n',
  });
  assert.deepEqual(config(moved.files).navigation.slice(2), [{ title: 'CV', type: 'page', target: 'cv', href: '/cv' }]);
  assert.equal(find(moved, 'menu-dead')?.params.title, 'Gone');
  assert.equal(find(moved, 'check'), undefined);
});

test('says how the website is published and which other work for GitHub is left', () => {
  const workflow = (more: string) => `on:\n${more}\njobs:\n  site:\n    steps:\n      - uses: actions/deploy-pages@v4\n`;
  const moved = move({
    '.github/workflows/nextjs.yml': workflow('  push:\n    branches: ["main", dev]'),
    '.github/workflows/count.yml': 'on:\n  schedule:\n    - cron: "0 0 * * *"\n',
  });
  assert.equal(find(moved, 'workflow')?.file, '.github/workflows/count.yml');
});
