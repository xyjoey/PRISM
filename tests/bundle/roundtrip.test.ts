import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { describeNote, openBundle, openFolder, packProject, packSite, packUpdate, type Opened } from '../../engine/bundle/index.ts';
import { listZip } from '../../engine/bundle/unzip.ts';
import { makeFolder, write } from '../node/project.ts';
import { bytes, engine, makeProject, plain, text, withoutDrafts } from './site.ts';

const project = makeProject();
const site = await packSite(project, engine);

const run = (command: string, args: string[], cwd: string) => execFileSync(command, args, { cwd, stdio: 'pipe', env: { ...process.env, LC_ALL: 'en_US.UTF-8' } });
const has = (command: string) => {
  try {
    execFileSync(process.platform === 'win32' ? 'where' : 'which', [command], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
};
const needs = (command: string) => ({ skip: !has(command) && `${command} is not installed` });

const codes = (opened: Opened) => opened.notes.map(({ code }) => code);

function unpack(zip: Uint8Array, folder = makeFolder()): string {
  for (const file of listZip(zip)) {
    fs.mkdirSync(path.dirname(path.join(folder, file.path)), { recursive: true });
    fs.writeFileSync(path.join(folder, file.path), file.read() as Uint8Array);
  }
  return folder;
}

async function assertSameContent(opened: Opened) {
  assert.equal(opened.found.code, 'site');
  assert.deepEqual(plain(opened.project), plain(withoutDrafts(project)));
  assert.deepEqual(codes(opened), ['drafts-missing']);
}

describe('a website as one zip', () => {
  test('gives back its content, without drafts', async () => {
    await assertSameContent(await openBundle(site.zip));
  });

  test('says before it is published that its content is public', () => {
    assert.deepEqual(site.notes.map(({ code }) => code), ['public-source', 'unused-files', 'drafts']);
    const { files } = site.notes[1];
    assert.ok(files!.includes('content/notes.txt') && files!.includes('content/empty.md'));
    assert.ok(!files!.includes('content/posts/secret.md'));
  });

  test('does not tell anybody about drafts', async () => {
    const drafts = makeProject();
    drafts.files['content_zh/posts/secret.md'] = '---\ntitle: 秘密\n---\nThe original is a draft.\n';
    drafts.files['content/posts/secret-broken.md'] = '---\ntitle: "Secret\ndraft: true\n---\nA quote is missing above.\n';
    drafts.files['content/posts/secret-yes.md'] = '---\ndraft: "yes"\n---\nNot ready either.\n';
    drafts.files['content/posts/line.md'] = '---\nA text that starts with a line. It says draft: true.\n';
    const { files, manifest } = await packSite(drafts, engine);
    const source = listZip(files['prism/source.zip']).map((file) => [file.path, text(file.read() as Uint8Array)]);

    assert.doesNotMatch(JSON.stringify([source, Object.keys(files)]), /secret/i);
    assert.ok(source.some(([path]) => path === 'content/posts/line.md'));
    assert.equal(manifest.drafts, 4);
  });

  test('keeps texts that say they are no drafts', async () => {
    const project = makeProject();
    const names = ['no', 'off', '"false"', 'False', '0', ''].map((value, index) => {
      project.files[`content/posts/${index}.md`] = `---\ndraft: ${value}\n---\nRead me.\n`;
      return `content/posts/${index}.md`;
    });
    const opened = await openBundle((await packSite(project, engine)).zip);
    for (const name of names) assert.equal(opened.project.files[name], project.files[name]);
  });

  test('is the same for the same content', async () => {
    const reversed = { files: Object.fromEntries(Object.entries(project.files).reverse()), binaries: Object.fromEntries(Object.entries(project.binaries).reverse()) };
    const [first, second] = await Promise.all([packSite(project, engine), packSite(reversed, engine)]);
    assert.deepEqual(first.zip, second.zip);
  });

  test('is a finished website', () => {
    assert.ok(['.nojekyll', 'AGENTS.md', 'CNAME', 'index.html', 'papers/论文 (1).pdf', 'photo.jpg', 'posts/论文/index.html', 'prism/site-1.js', 'prism/source.zip'].every((file) => file in site.files));
    assert.match(text(site.files['404.html']), /^\/home\/prism\/site-1\.js/, 'the folder comes from the address in config.toml');
    const markdown = Object.keys(site.files).filter((file) => file.endsWith('.md'));
    assert.deepEqual(markdown, ['AGENTS.md'], 'GitHub Pages makes pages from Markdown files');
  });

  test('does not hold pictures twice', async () => {
    const source = listZip(site.files['prism/source.zip']).map((file) => file.path);
    assert.ok(!source.includes('public/photo.jpg'));
    assert.ok(source.includes('content/bio.md'));
  });

  test('can be packed again by macOS', needs('ditto'), async () => {
    const parent = makeFolder();
    const folder = unpack(site.zip, path.join(parent, '我的 网站'));
    fs.writeFileSync(path.join(folder, '.DS_Store'), 'x');
    run('xattr', ['-w', 'com.apple.metadata:test', 'value', path.join(folder, 'photo.jpg')], parent);
    run('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', folder, 'mac.zip'], parent);
    const zip = fs.readFileSync(path.join(parent, 'mac.zip'));
    assert.ok(listZip(zip).some((file) => file.path.startsWith('__MACOSX/')));
    await assertSameContent(await openBundle(zip));
  });

  test('can be packed again by zip, stored or compressed', needs('zip'), async () => {
    const folder = unpack(site.zip);
    for (const level of ['-0', '-9']) {
      run('zip', ['-q', '-r', level, `out${level}.zip`, '.', '-x', '*.zip.zip'], folder);
      const zip = fs.readFileSync(path.join(folder, `out${level}.zip`));
      fs.rmSync(path.join(folder, `out${level}.zip`));
      await assertSameContent(await openBundle(zip));
    }
  });

  test('can be read by unzip', needs('unzip'), () => {
    const folder = makeFolder();
    fs.writeFileSync(path.join(folder, 'site.zip'), site.zip);
    run('unzip', ['-q', 'site.zip', '-d', 'site'], folder);
    assert.ok(fs.existsSync(path.join(folder, 'site/posts/论文/index.html')));
    assert.equal(fs.statSync(path.join(folder, 'site/index.html')).mode & 0o777, 0o644);
  });

  test('can be packed again by Python and by old Windows programs', needs('python3'), async () => {
    const folder = makeFolder();
    fs.writeFileSync(path.join(folder, 'site.zip'), site.zip);
    fs.writeFileSync(path.join(folder, 'pack.py'), `
import zipfile
source = zipfile.ZipFile('site.zip')
assert source.testzip() is None
with zipfile.ZipFile('python.zip', 'w', zipfile.ZIP_DEFLATED) as out:
    for name in source.namelist():
        with out.open('site/' + name, 'w', force_zip64=True) as file:
            file.write(source.read(name))

# Names in the encoding of Chinese Windows, with backslashes and no hint about either
class Old(zipfile.ZipInfo):
    def _encodeFilenameFlags(self):
        return self.filename.encode('gb18030'), 0
with zipfile.ZipFile('windows.zip', 'w', zipfile.ZIP_DEFLATED) as out:
    for name in source.namelist():
        info = Old('x')
        info.filename = '网站\\\\' + name.replace('/', '\\\\')
        info.compress_type = zipfile.ZIP_DEFLATED
        out.writestr(info, source.read(name))
`);
    run('python3', ['-I', 'pack.py'], folder);
    for (const name of ['python.zip', 'windows.zip']) await assertSameContent(await openBundle(fs.readFileSync(path.join(folder, name))));
  });

  test('can be a folder, or a zip in a zip', needs('zip'), async () => {
    const folder = unpack(site.zip, path.join(makeFolder(), 'site'));
    const list = fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((file) => file.isFile()).map((file) => path.join(file.parentPath, file.name));
    await assertSameContent(await openFolder(list.map((file) => ({ path: path.relative(path.dirname(folder), file), size: fs.statSync(file).size, read: () => fs.readFileSync(file) }))));

    const outer = makeFolder();
    fs.writeFileSync(path.join(outer, 'site.zip'), site.zip);
    run('zip', ['-q', 'outer.zip', 'site.zip'], outer);
    await assertSameContent(await openBundle(fs.readFileSync(path.join(outer, 'outer.zip'))));
  });

  test('may have been changed by hand', needs('zip'), async () => {
    const folder = unpack(site.zip);
    write(folder, 'index.html', 'edited');
    write(folder, 'photo.jpg', 'new photo');
    write(folder, 'new.pdf', 'pdf');
    write(folder, 'README.md', 'made by GitHub');
    write(folder, 'license.html', 'my own page');
    write(folder, '.htaccess', 'ErrorDocument 404 /404.html');
    write(folder, 'old/index.html', '<script id="prism-data">');
    write(folder, 'prism/site-0.js', 'old engine');
    write(folder, '.github/workflows/x.yml', '');
    fs.rmSync(path.join(folder, 'CNAME'));
    run('zip', ['-q', '-r', 'changed.zip', '.'], folder);

    const { project: opened, manifest, notes } = await openBundle(fs.readFileSync(path.join(folder, 'changed.zip')));
    assert.equal(text(opened.binaries['public/photo.jpg']), 'new photo');
    assert.deepEqual(notes.filter(({ files }) => files).map(({ code, files }) => ({ code, files: files!.sort() })), [
      { code: 'files-missing', files: ['CNAME'] },
      { code: 'files-changed', files: ['photo.jpg'] },
      { code: 'files-added', files: ['.htaccess', 'license.html', 'new.pdf'] },
      { code: 'pages-edited', files: ['index.html'] },
    ]);
    assert.deepEqual(Object.keys(opened.binaries).filter((file) => file.startsWith('public/')).sort(), ['public/.htaccess', 'public/license.html', 'public/new.pdf', 'public/papers/论文 (1).pdf', 'public/photo.jpg']);

    // The user puts the domain back and does not need the new file any more
    opened.binaries['public/CNAME'] = project.binaries['public/CNAME'];
    delete opened.binaries['public/new.pdf'];
    const { parts, remove } = packUpdate(manifest, await packSite(opened, engine));
    assert.deepEqual(parts, [['CNAME', 'index.html', 'prism/source.zip']], 'an update repairs the website');
    assert.deepEqual(remove, ['new.pdf', 'old/', 'prism/site-0.js']);
  });
});

describe('a project', () => {
  test('keeps everything, drafts too, and knows what was published', async () => {
    const { found, project: opened, manifest, notes } = await openBundle(packProject(project, site.manifest));
    assert.equal(found.code, 'project');
    assert.deepEqual(plain(opened), plain(project));
    assert.deepEqual(manifest?.site, site.manifest.site);
    assert.deepEqual(notes, []);
  });
});

describe('what cannot be stored as it is', () => {
  test('is said', async () => {
    const odd = makeProject();
    for (const file of ['public/What is AI?.pdf', 'public/con.txt', 'public/A.png', 'public/a.png', 'public/_figures/1.png', 'public/index.html']) odd.binaries[file] = bytes(file);
    const { notes, zip } = await packSite(odd, engine);

    assert.deepEqual(notes.filter(({ code, files }) => files && code !== 'unused-files'), [
      { code: 'file-is-page', files: ['index.html'] },
      { code: 'hidden-names', files: ['_figures/1.png'] },
      { code: 'windows-names', files: ['What is AI?.pdf', 'con.txt'] },
      { code: 'same-names', files: ['A.png', 'a.png'] },
    ]);
    assert.deepEqual(plain((await openBundle(zip)).project), plain(withoutDrafts(odd)), 'but nothing is lost');
  });

  test('says that the content is wrong when no pages can be made', async () => {
    const broken = { ...engine, generate: () => { throw new TypeError('menu is undefined'); } };
    await assert.rejects(packSite(project, broken), { name: 'BundleError', message: /something in the content is wrong.*menu is undefined/ });
  });

  test('stops a page that leads out of the website', async () => {
    const bad = { ...engine, generate: () => ({ '../index.html': '' }) };
    await assert.rejects(packSite(project, bad), { name: 'BundleError', message: /leads out of the website/ });
    const same = makeProject();
    same.binaries['public/posts/论文'] = bytes('a file');
    await assert.rejects(packSite(same, engine), { name: 'BundleError', message: /same name as the page/ });
  });

  test('is described in both languages', () => {
    const note = { code: 'files-missing', files: ['1', '2', '3', '4', '5', '6', '7'] } as const;
    assert.match(describeNote({ ...note, files: [...note.files] }, 'en'), /1, 2, 3, 4, 5 and 2 more/);
    assert.match(describeNote({ ...note, files: [...note.files] }, 'zh'), /1、2、3、4、5 等 7 个/);
  });
});
