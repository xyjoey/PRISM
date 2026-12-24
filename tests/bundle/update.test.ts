import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBundle, openFolder, packProject, packSite, packUpdate, type Engine } from '../../engine/bundle/index.ts';
import { listZip } from '../../engine/bundle/unzip.ts';
import { bytes, engine, makeProject, plain, withoutDrafts } from './site.ts';

const site = await packSite(makeProject(), engine);
const { manifest } = await openBundle(site.zip);

test('an update holds what is new or changed, and names what to delete', async () => {
  const project = makeProject();
  project.files['content/posts/new.md'] = 'new';
  delete project.files['content/posts/论文.md'];
  delete project.binaries['public/papers/论文 (1).pdf'];
  delete project.binaries['public/CNAME'];
  const next = await packSite(project, { ...engine, assets: { scripts: ['prism/site-2.js'], styles: [] }, files: { 'prism/site-2.js': bytes('script 2') } });
  const { parts, remove, guide, zip } = packUpdate(manifest, next);

  // Scripts first, so that the website works between two uploads
  assert.deepEqual(parts, [['prism/site-2.js', '404.html', 'posts/new/index.html', 'prism/source.zip']]);
  // Without CNAME, a domain that was set up on GitHub would stop working
  assert.deepEqual(remove, ['papers/', 'posts/论文/', 'prism/site-1.js']);
  assert.deepEqual(listZip(zip).map(({ path }) => path), ['HOW-TO-UPDATE.txt', ...[...parts[0]].sort().map((path) => `upload/${path}`)]);
  for (const text of Object.values(guide)) for (const path of remove) assert.ok(text.includes(path));
});

test('an update can start from a saved project', async () => {
  const opened = await openBundle(packProject(makeProject(), site.manifest));
  assert.deepEqual(packUpdate(opened.manifest, site).parts, [['prism/source.zip']]);
});

test('more than 100 files come in several uploads', async () => {
  const project = makeProject();
  for (let index = 0; index < 230; index++) project.binaries[`public/papers/${index}.pdf`] = bytes(`${index}`);
  const next = await packSite(project, engine);
  const { parts, guide, zip } = packUpdate(undefined, next);

  assert.deepEqual(parts.map((part) => part.length), [100, 100, Object.keys(next.files).length - 200]);
  assert.equal(parts.at(-1)!.at(-1), 'prism/source.zip');
  assert.match(guide.en, /upload-2, upload-3/);
  assert.match(guide.zh, /upload-2、upload-3/);

  // The parts are one website again when they are opened, also in the folder that Safari makes of the zip
  const inFolder = listZip(zip).map((file) => ({ ...file, path: `my-website-in-parts/${file.path}` }));
  for (const opened of [await openBundle(zip), await openFolder(inFolder)]) {
    assert.deepEqual(plain(opened.project), plain(withoutDrafts(project)));
    assert.deepEqual(opened.manifest?.site, next.manifest.site);
    assert.deepEqual(opened.notes.map(({ code }) => code), ['drafts-missing']);
  }
});

test('files that GitHub does not take are named', async () => {
  const project = makeProject();
  project.binaries['public/talk.mp4'] = new Uint8Array(26 * 1024 * 1024);
  project.binaries['public/data.zip'] = new Uint8Array(101 * 1024 * 1024);
  const next = await packSite(project, engine);

  assert.deepEqual(next.notes.filter(({ code }) => code.endsWith('-files') && code !== 'unused-files'), [{ code: 'large-files', files: ['talk.mp4'] }, { code: 'huge-files', files: ['data.zip'] }]);
  assert.match(packUpdate(manifest, next).guide.en, /over 100 MB.*data\.zip/);
  assert.doesNotMatch(packUpdate(next.manifest, next).guide.en, /talk\.mp4/, 'but not when they are there already');
});

test('a new day alone changes the home pages only', async () => {
  const on = (day: string, text = 'Text'): Engine => ({
    ...engine,
    generate: () => Object.fromEntries(['index.html', 'cv/index.html', 'news/index.html'].map((path) => [path,
      `<p>${path === 'cv/index.html' ? text : day}</p><p>Last updated: <time data-made="true">${day}</time></p><script id="prism-data">{"view":"${path === 'index.html' ? 'home' : 'page'}","madeOn":"${day}"}</script>`])),
  });
  const project = makeProject();
  const first = await packSite(project, on('December 24, 2026'));
  const second = await packSite(project, on('December 25, 2026', 'New text'));
  // "news" has a date of its own in the text, and that counts
  assert.deepEqual(packUpdate(first.manifest, second).parts, [['cv/index.html', 'index.html', 'news/index.html', 'prism/source.zip']]);
  const same = await packSite(project, { ...on('December 25, 2026'), generate: (...args) => ({ ...on('December 25, 2026').generate(...args), 'news/index.html': (on('December 24, 2026').generate(...args) as Record<string, string>)['news/index.html'] }) });
  assert.deepEqual(packUpdate(first.manifest, same).parts, [['index.html', 'prism/source.zip']]);
  assert.deepEqual((await openBundle(second.zip)).manifest?.site, second.manifest.site);
});
