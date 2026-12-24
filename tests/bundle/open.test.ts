import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { zipSync } from 'fflate';
import { openBundle, openFolder, packProject, packSite } from '../../engine/bundle/index.ts';
import { listZip } from '../../engine/bundle/unzip.ts';
import { makeFolder } from '../node/project.ts';
import { bytes, engine, makeProject, plain, text, withoutDrafts } from './site.ts';

const site = await packSite(makeProject(), engine);
const config = bytes('[site]\n');
const refuse = (zip: Uint8Array, code: string) =>
  assert.rejects(openBundle(zip), (error: Error & { note?: { code: string } }) => error.name === 'BundleError' && error.note?.code === code, code);

/** Changes a number in the directory entry of a file. */
function patch(zip: Uint8Array, name: string, place: number, value: number, size: 2 | 4 = 4): Uint8Array {
  const copy = zip.slice();
  const view = new DataView(copy.buffer);
  const wanted = bytes(name);
  for (let at = copy.length - 46; at >= 0; at--) {
    if (view.getUint32(at, true) !== 0x02014b50 || !wanted.every((byte, index) => copy[at + 46 + index] === byte)) continue;
    if (size === 4) view.setUint32(at + place, value, true);
    else view.setUint16(at + place, value, true);
    return copy;
  }
  throw new Error(`${name} is not in the zip`);
}

describe('openBundle says what it found', () => {
  const prefix = (files: Record<string, Uint8Array>) => zipSync(Object.fromEntries(Object.entries(files).map(([file, data]) => [`home-main/${file}`, data])));

  test('a repository from GitHub', async () => {
    const zip = prefix({ 'content/config.toml': config, 'content_zh/bio.md': bytes('简介'), 'public/cv.pdf': bytes('pdf'), 'engine/cli.mjs': config, 'engine/site/App.tsx': config, 'README.md': config });
    const { found, project, notes } = await openBundle(zip);
    assert.equal(found.code, 'repository');
    assert.deepEqual([...Object.keys(project.files), ...Object.keys(project.binaries)], ['content/config.toml', 'content_zh/bio.md', 'public/cv.pdf']);
    assert.deepEqual(notes, []);
  });

  test('a repository of PRISM 1', async () => {
    const { found, project } = await openBundle(prefix({ 'content/config.toml': config, 'src/app/page.tsx': config, 'next.config.ts': config }));
    assert.equal(found.code, 'old-repository');
    assert.deepEqual(Object.keys(project.files), ['content/config.toml']);
  });

  test('the outermost of several websites', async () => {
    const old = Object.fromEntries(Object.entries(site.files).map(([file, data]) => [`docs/${file}`, data]));
    const { found, notes } = await openBundle(prefix({ ...old, 'content/config.toml': config, 'engine/cli.mjs': config }));
    assert.equal(found.code, 'repository');
    assert.deepEqual(notes, [{ code: 'also-found', params: { used: 'home-main/' }, files: ['home-main/docs/'] }]);
  });

  test('a website that was put into its repository, whose own files stay out', async () => {
    const { found, project, notes } = await openBundle(prefix({ ...site.files, 'content/config.toml': config, 'engine/cli.mjs': config, 'README.md': config, 'by-hand.pdf': config }));
    assert.equal(found.code, 'site');
    assert.match(project.files['content/config.toml'], /title = "Ada"/);
    assert.deepEqual(Object.keys(project.binaries).filter((file) => file.startsWith('public/')).sort(), ['public/CNAME', 'public/papers/论文 (1).pdf', 'public/photo.jpg']);
    assert.deepEqual(notes[0], { code: 'project-beside', files: ['by-hand.pdf', 'content/', 'engine/'] }, 'what is left out is named');
  });

  test('nothing from PRISM', async () => {
    await refuse(bytes('Rar!\x1a\x07\x01\x00 and more than twenty-two letters'), 'not-zip');
    await refuse(new Uint8Array(), 'not-zip');
    await refuse(zipSync({}), 'empty');
    await refuse(prefix({ 'thesis.tex': config }), 'unknown');
    await refuse(prefix({ 'index.html': config }), 'other-website');
    await refuse(prefix({ 'index.html': config, '_next/static/a.js': config }), 'old-site');
    await refuse(prefix({ 'index.html': config, 'prism/site-abc.js': config }), 'no-source');
    await refuse(zipSync({ 'prism.json': bytes('{"format":2,"prism":"3.0.0"}'), 'content/config.toml': config }), 'newer');
  });
});

describe('openBundle is safe with', () => {
  test('names that lead out of the folder', async () => {
    const names = ['../evil.md', 'content/../../evil.md', '/etc/evil.md', 'C:\\evil.md', 'content\\..\\..\\evil.md', 'content/evil\u0000.md'];
    const { project, notes } = await openBundle(zipSync({ 'content/config.toml': config, ...Object.fromEntries(names.map((name) => [name, config])) }));
    assert.deepEqual(Object.keys({ ...project.files, ...project.binaries }), ['content/config.toml']);
    assert.deepEqual(notes, [{ code: 'unsafe-names', files: names }]);
  });

  test('links to other files', { skip: process.platform === 'win32' && 'needs special rights' }, async () => {
    const folder = makeFolder();
    fs.mkdirSync(path.join(folder, 'content'));
    fs.writeFileSync(path.join(folder, 'content/config.toml'), config);
    fs.symlinkSync('/etc/passwd', path.join(folder, 'content/bio.md'));
    execFileSync('zip', ['-q', '-r', '-y', 'links.zip', 'content'], { cwd: folder });

    const { project, notes } = await openBundle(fs.readFileSync(path.join(folder, 'links.zip')));
    assert.deepEqual(Object.keys(project.files), ['content/config.toml']);
    assert.deepEqual(notes, [{ code: 'links', files: ['content/bio.md'] }]);
  });

  test('the same name twice, and names that differ in upper and lower case', async () => {
    const zip = zipSync({ 'content/config.toml': config, 'content/a.md': bytes('first'), 'content\\a.md': bytes('second'), 'content/B.md': config, 'content/b.md': config });
    const { project, notes } = await openBundle(zip);
    assert.equal(project.files['content/a.md'], 'second');
    assert.deepEqual(notes, [{ code: 'duplicates', files: ['content/a.md'] }, { code: 'same-names', files: ['content/B.md', 'content/b.md'] }]);
  });

  test('zip bombs', async () => {
    const zip = zipSync({ 'content/config.toml': config, 'public/big.bin': new Uint8Array(60 * 1024 * 1024) });
    assert.ok(zip.length < 100_000);
    await refuse(zip, 'bomb');
    await refuse(patch(zip, 'public/big.bin', 24, 0xfffffff0), 'too-large');
    // A size that is not true unpacks to no more than it says
    await refuse(patch(zip, 'public/big.bin', 24, 1000), 'damaged');
    await refuse(zipSync({ 'content/config.toml': config, 'prism.json': new Uint8Array(60 * 1024 * 1024) }), 'bomb');
    const many = Array.from({ length: 50_001 }, (_, index) => ({ path: `content/${index || 'config.toml'}`, size: 1, read: () => config }));
    await assert.rejects(openFolder(many), { name: 'BundleError', message: /at most 50000 files/ });
  });

  test('large videos', async () => {
    const file = (path: string, size: number) => ({ path, size, read: () => config });
    const { project } = await openFolder([file('content/config.toml', 7), file('public/talk.mp4', 900 * 1024 * 1024)]);
    assert.ok('public/talk.mp4' in project.binaries, 'PRISM packs them, so it also opens them');
  });

  test('damaged, cut off and protected files', async () => {
    const zip = zipSync({ 'content/config.toml': bytes('[site]\ntitle = "Ada"\n') });
    await refuse(zip.subarray(0, zip.length - 30), 'not-zip');
    await refuse(patch(zip, 'content/config.toml', 16, 1), 'damaged');
    await refuse(patch(zip, 'content/config.toml', 42, 5000), 'damaged');
    await refuse(patch(zip, 'content/config.toml', 8, 1, 2), 'encrypted');
    await refuse(patch(zip, 'content/config.toml', 10, 14, 2), 'compression');

    // Whatever is broken, the user gets a message and no crash
    let seed = 1;
    const random = (limit: number) => (seed = (seed * 48271) % 2147483647) % limit;
    for (let round = 0; round < 3000; round++) {
      const broken = site.zip.slice();
      for (let change = 0; change < 4; change++) broken[random(2) ? random(broken.length) : broken.length - 1 - random(1200)] = random(256);
      await openBundle(broken).catch((error) => assert.equal(error.name, 'BundleError', `${round}: ${error.stack}`));
    }
  });
});

describe('a source that was unpacked and packed again', () => {
  const source = Object.fromEntries(listZip(site.files['prism/source.zip']).map((file) => [file.path, file.read() as Uint8Array]));
  const withSource = (files: Record<string, Uint8Array>) => zipSync({ ...site.files, 'prism/source.zip': zipSync(files) });
  const inFolder = Object.fromEntries(Object.entries(source).map(([file, data]) => [`source/${file}`, data]));

  test('is still found', async () => {
    const { project, notes } = await openBundle(withSource({ ...inFolder, '__MACOSX/source/._prism.json': config }));
    assert.deepEqual(plain(project), plain(withoutDrafts(makeProject())));
    assert.deepEqual(notes.map(({ code }) => code), ['drafts-missing']);
  });

  test('gives back the pictures when prism.json got lost', async () => {
    const rest = Object.fromEntries(Object.entries(source).filter(([file]) => file !== 'prism.json'));
    const { project, manifest, notes } = await openBundle(withSource(rest));
    assert.deepEqual(plain(project), plain(withoutDrafts(makeProject())), 'and nothing that PRISM made');
    assert.deepEqual(notes.map(({ code }) => code), ['files-added']);
    assert.deepEqual(manifest?.site, site.manifest.site, 'an update is still possible');
  });

  test('is never opened as nothing', async () => {
    await refuse(withSource({ 'prism.json': source['prism.json'] }), 'no-source');
    await refuse(zipSync({ ...site.files, 'prism/source.zip': bytes('Sorry, this page does not exist.') }), 'no-source');
  });
});

describe('text and names that are not UTF-8', () => {
  /** Changes the names in a zip file into other ones of the same length, as they are stored on Windows. */
  function renameAll(zip: Uint8Array, names: Record<string, number[]>): Uint8Array {
    const copy = zip.slice();
    for (const [name, stored] of Object.entries(names)) {
      assert.equal(name.length, stored.length);
      for (let at = 0; at < copy.length; at++) if (bytes(name).every((byte, index) => copy[at + index] === byte)) copy.set(stored, at);
    }
    return copy;
  }
  const namesIn = async (names: Record<string, number[]>) => {
    const zip = zipSync({ 'content/config.toml': config, ...Object.fromEntries(Object.keys(names).map((name) => [`public/${name}.pdf`, config])) });
    return Object.keys((await openBundle(renameAll(zip, names))).project.binaries);
  };

  test('are read as Chinese, also when a name looks like UTF-8 by chance', async () => {
    const pictures = [0xcd, 0xbc, 0xc6, 0xac];
    assert.deepEqual(await namesIn({ AAAA: pictures }), ['public/图片.pdf']);
    assert.deepEqual(await namesIn({ AAAA: pictures, BBBB: [0xc2, 0xdb, 0xce, 0xc4] }), ['public/图片.pdf', 'public/论文.pdf']);
    // "ü" of a German Windows
    assert.deepEqual(await namesIn({ MAller: [0x4d, 0x81, 0x6c, 0x6c, 0x65, 0x72] }), ['public/Müller.pdf']);
  });

  test('are converted, and that is said', async () => {
    const stored = {
      'gb.md': new Uint8Array([0xd6, 0xd0, 0xce, 0xc4, 0x20, 0x61]),
      'western.md': new Uint8Array(Buffer.from('Jörg Müller, Universität Köln', 'latin1')),
      'utf16.md': new Uint8Array(Buffer.from('\ufeffAda 中文', 'utf16le')),
      'bom.md': bytes('\ufeffx'),
    };
    const { project, notes } = await openBundle(zipSync({ 'content/config.toml': config, ...Object.fromEntries(Object.entries(stored).map(([name, data]) => [`content/${name}`, data])) }));
    assert.deepEqual(Object.values(project.files).slice(1), ['中文 a', 'Jörg Müller, Universität Köln', 'Ada 中文', '\ufeffx'], 'the check tells the user about the last one');
    assert.deepEqual(notes, [{ code: 'converted', files: ['content/gb.md', 'content/western.md', 'content/utf16.md'] }]);
  });
});

test('file names with accents have one spelling, and links follow', async () => {
  const [mac, usual] = ['Lebenslauf Müller.pdf'.normalize('NFD'), 'Lebenslauf Müller.pdf'.normalize('NFC')];
  const project = makeProject();
  project.binaries[`public/${mac}`] = bytes('pdf');
  project.files['content/bio.md'] = `[CV](/${mac}) [CV](/${encodeURIComponent(mac)}) [CV](/${usual})`;
  const packed = await packSite(project, engine);
  assert.ok(usual in packed.files);
  assert.ok(text(packed.files['index.html']).includes(`[CV](/${usual}) [CV](/${encodeURIComponent(usual)}) [CV](/${usual})`));

  const opened = await openBundle(packed.zip);
  assert.deepEqual(opened.notes.map(({ code }) => code), ['drafts-missing']);
  assert.ok(`public/${usual}` in (await openBundle(packProject(project))).project.binaries);
});
