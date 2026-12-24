import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { openBundle } from '../../engine/bundle/index.ts';
import { listZip } from '../../engine/bundle/unzip.ts';
import { writeOnline } from '../../engine/node/online.ts';
import { makeFolder, makeProject, prism, read, replace, write } from '../node/project.ts';

test('pack and open take a website there and back', async () => {
  const root = makeProject();
  write(root, 'content/custom.css', '.own { color: red; }');
  write(root, 'content/map.html', '<p>My map</p>');
  write(root, 'content/cv.toml', `${read(root, 'content/cv.toml')}\n[[sections]]\ntype = "embed"\nsource = "map.html"\n`);
  const packed = await prism(root, ['pack']);
  assert.equal(packed.code, 0, packed.output);
  const zip = path.join(root, 'my-website.zip');
  const entries = listZip(fs.readFileSync(zip));
  const files = entries.map((file) => file.path);
  const page = async (name: string) => new TextDecoder().decode(await entries.find((file) => file.path === name)!.read());
  assert.match(await page('custom.css'), /\.own/);
  assert.match(await page('cv/index.html'), /My map/);
  for (const file of ['index.html', 'cv/index.html', '404.html', 'ada.svg', 'AGENTS.md', 'prism/source.zip']) assert.ok(files.includes(file), file);

  const other = makeProject();
  replace(other, 'content/bio.md', 'I write', 'Someone else writes');
  const opened = await prism(other, ['open', zip]);
  assert.equal(opened.code, 0, opened.output);
  assert.match(read(other, 'content/bio.md'), /^I write/);
  assert.match(read(other, 'old-content/content/bio.md'), /^Someone else/, 'what was there is kept');
  assert.ok(JSON.parse(read(other, 'prism.json')).site['index.html'], 'the Builder can make an update, too');

  write(other, 'content/cv.md', 'New CV.\n');
  const update = await prism(other, ['pack', '--update', zip]);
  assert.equal(update.code, 0, update.output);
  assert.match(update.output, /Add file > Upload files/);
  const changed = listZip(fs.readFileSync(path.join(other, 'my-update.zip'))).map((file) => file.path);
  assert.deepEqual(changed, ['HOW-TO-UPDATE.txt', 'upload/cv/index.html', 'upload/prism/source.zip']);
});

test('an update repairs a folder that somebody changed by hand', async () => {
  const root = makeProject();
  await prism(root, ['pack']);
  const online = path.join(makeFolder(), 'online');
  for (const file of listZip(fs.readFileSync(path.join(root, 'my-website.zip')))) {
    fs.mkdirSync(path.dirname(path.join(online, file.path)), { recursive: true });
    fs.writeFileSync(path.join(online, file.path), await file.read());
  }
  fs.rmSync(path.join(online, 'ada.svg'));
  write(online, 'index.html', '<h1>broken by hand</h1>');

  const { code, output } = await prism(root, ['pack', '--update', online]);
  assert.equal(code, 0, output);
  const files = listZip(fs.readFileSync(path.join(root, 'my-update.zip'))).map((file) => file.path);
  assert.deepEqual(files, ['HOW-TO-UPDATE.txt', 'upload/ada.svg', 'upload/index.html', 'upload/prism/source.zip']);
});

test('pack never overwrites files of the user', async () => {
  const root = makeProject();
  write(root, 'thesis.zip', 'years of work');
  write(root, 'public/data.zip', 'measurements');
  fs.mkdirSync(path.join(root, 'folder.zip'));
  for (const [out, message] of [
    ['content/bio.md', /not the name of a zip file/],
    ['folder.zip', /not the name of a zip file/],
    ['public/data.zip', /your own files/],
    ['thesis.zip', /did not make/],
  ] as const) {
    const { code, output } = await prism(root, ['pack', '--out', out]);
    assert.equal(code, 1);
    assert.match(output, message);
    assert.doesNotMatch(output, /\n\s+at /);
  }
  assert.equal(read(root, 'thesis.zip'), 'years of work');
  assert.equal(read(root, 'public/data.zip'), 'measurements');
  assert.match(read(root, 'content/bio.md'), /^I write/);

  // Twice to the same place, in a new folder, and without the check
  replace(root, 'content/cv.toml', 'title = "CV"', 'title = "CV"\ntitel = "?"');
  for (let time = 0; time < 2; time++) assert.equal((await prism(root, ['pack', '--no-check', '--out', 'zips/site.zip'])).code, 0);
});

test('an update for something else than a website holds everything, in parts and with the steps', async () => {
  const root = makeProject();
  const { output } = await prism(root, ['pack', '--update', root]);
  assert.match(output, /holds all files/);
  const files = listZip(fs.readFileSync(path.join(root, 'my-update.zip'))).map((file) => file.path);
  assert.ok(files.includes('HOW-TO-UPDATE.txt') && files.includes('upload/index.html'));
});

test('pack and open explain what is wrong', async () => {
  const root = makeProject();
  write(root, 'thesis.zip', 'no zip');
  for (const [args, message] of [[['open'], /Say what to open/], [['open', 'nothing.zip'], /no file or folder/], [['open', 'thesis.zip'], /not a zip file/]] as const) {
    const { code, output } = await prism(root, [...args]);
    assert.equal(code, 1);
    assert.match(output, message);
    assert.doesNotMatch(output, /\n\s+at /);
  }
  assert.match(read(root, 'content/bio.md'), /^I write/);
});

test('the online Builder has all files that it asks for, and headers that Cloudflare takes', async () => {
  const out = path.join(makeFolder(), 'online');
  await writeOnline(out);

  for (const page of ['index.html', 'frame.html']) {
    const files = [...read(out, page).matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map(([, file]) => file);
    assert.ok(files.length > 0);
    for (const file of files) assert.ok(fs.existsSync(path.join(out, file)), file);
  }
  assert.ok(fs.readdirSync(path.join(out, 'engine/prism')).some((file) => /^site-.+\.js$/.test(file)));

  const template = JSON.parse(read(out, 'template.json')) as { texts: Record<string, string>; assets: string[] };
  assert.ok('content/config.toml' in template.texts);
  for (const file of template.assets) assert.ok(fs.existsSync(path.join(out, 'template', file)), file);

  const headers = read(out, '_headers').split('\n');
  assert.ok(headers.every((line) => line.length <= 2000));
  const policy = headers.find((line) => line.includes("frame-ancestors 'none'"))!;
  assert.doesNotMatch(policy.match(/script-src[^;]*/)![0], /unsafe|https:/, 'only the own scripts run next to the content of the user');
  assert.match(headers.find((line) => line.includes("frame-ancestors 'self'"))!, /sandbox allow-scripts;/);

  const foreign = makeFolder();
  write(foreign, 'thesis.tex', 'years of work');
  await assert.rejects(writeOnline(foreign), { name: 'UserError' });
  assert.equal(read(foreign, 'thesis.tex'), 'years of work');
});

test('the same content gives the same zip', async () => {
  const root = makeProject();
  await prism(root, ['pack', '--out', 'a.zip']);
  await prism(root, ['pack', '--out', 'b.zip']);
  assert.deepEqual(fs.readFileSync(path.join(root, 'a.zip')), fs.readFileSync(path.join(root, 'b.zip')));
  assert.equal((await openBundle(fs.readFileSync(path.join(root, 'a.zip')))).found.code, 'site');
});
