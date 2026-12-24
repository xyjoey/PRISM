import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { withFile, type Asset } from '../../engine/builder/model/project.ts';
import { serverStorage } from '../../engine/builder/model/server-storage.ts';
import { createSession } from '../../engine/builder/model/session.ts';
import { DisconnectedError, OutdatedError } from '../../engine/builder/model/storage.ts';
import { serveBuilder, type BuilderServer } from '../../engine/builder/server/server.ts';
import { makeFolder, makeProject, read, write } from '../node/project.ts';

const root = makeProject();
const outside = makeFolder();
const app = makeFolder();
let server: BuilderServer;
let origin: string;
let key: string;

before(async () => {
  write(app, 'index.html', '<meta name="prism-storage" content="browser">');
  write(app, 'frame.html', 'preview');
  write(app, 'assets/main.js', 'script');
  write(outside, 'secret.txt', 'secret');
  fs.symlinkSync(outside, path.join(root, 'public/elsewhere'));
  server = await serveBuilder({ root, app, port: 0 });
  const url = new URL(server.url);
  origin = url.origin;
  key = url.hash.slice('#key='.length);
});
after(() => server.close());

/** fetch() cleans addresses up and sets the host itself. This does not. */
function ask(address: string, { method = 'GET', headers = {}, body = '' }: { method?: string; headers?: Record<string, string>; body?: string } = {}): Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string }> {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(origin);
    const request = http.request({ hostname, port, path: address, method, headers: { authorization: `Bearer ${key}`, ...headers } }, (response) => {
      let text = '';
      response.on('data', (part) => (text += part));
      response.on('end', () => resolve({ status: response.statusCode!, headers: response.headers, text }));
    });
    request.on('error', reject);
    request.end(body);
  });
}

describe('strangers', () => {
  const cases: Array<[string, Record<string, string>, number]> = [
    ['without the key', { authorization: '' }, 401],
    ['with a wrong key', { authorization: `Bearer ${'x'.repeat(32)}` }, 401],
    ['on another website', { origin: 'https://evil.example' }, 403],
    ['in a page without an origin', { origin: 'null' }, 403],
    ['with a name of their own for this computer', { host: 'evil.example' }, 403],
  ];
  for (const [name, headers, status] of cases) {
    test(`${name} read and write nothing`, async () => {
      const before = read(root, 'content/bio.md');
      assert.equal((await ask('/api/project', { headers })).status, status);
      assert.equal((await ask('/api/files/content/bio.md', { method: 'PUT', headers, body: 'changed' })).status, status);
      assert.equal(read(root, 'content/bio.md'), before);
    });
  }

  test('see no pictures', async () => {
    assert.equal((await ask(`/files/${'x'.repeat(32)}/ada.svg`)).status, 404);
  });
});

describe('files outside of the content', () => {
  const names = ['package.json', 'content/../package.json', '../secret.txt', '/etc/hosts', 'content/.env', 'content/run.js', 'public/../../secret.txt', 'content_zh/../engine/cli.mjs', 'public/a\\..\\b', 'public/.htaccess', 'content/.drafts/a.md', ...(process.platform === 'win32' ? ['public/con', 'public/a.txt:b'] : [])];
  for (const name of names) {
    test(`${name} cannot be read or written`, async () => {
      for (const method of ['GET', 'PUT', 'DELETE']) {
        const { status } = await ask(`/api/files/${encodeURIComponent(name)}`, { method, body: method === 'PUT' ? 'x' : '' });
        assert.ok([403, 404].includes(status), `${method}: ${status}`);
      }
    });
  }

  test('are not changed through a link', async () => {
    const name = '/api/files/public/elsewhere/secret.txt';
    const { status, headers } = await ask(name);
    assert.equal(status, 200);
    assert.equal((await ask(name, { method: 'PUT', body: 'x', headers: { 'if-match': headers.etag! } })).status, 403);
    assert.equal((await ask(name, { method: 'DELETE', headers: { 'if-match': headers.etag! } })).status, 403);
    assert.equal((await ask('/api/files/public/elsewhere/new.txt', { method: 'PUT', body: 'x' })).status, 403);
  });

  test('stay as they are', () => {
    assert.equal(read(outside, 'secret.txt'), 'secret');
    assert.deepEqual(fs.readdirSync(outside), ['secret.txt']);
  });
});

test('the browser is started with an address that gives the key only once', async () => {
  const { pathname } = new URL(server.startUrl);
  assert.ok(!server.startUrl.includes(key));
  const places = [];
  for (const address of [`/start/${'x'.repeat(32)}`, '/start', pathname, pathname]) places.push((await ask(address, { headers: { authorization: '' } })).headers.location);
  assert.deepEqual(places, ['/', '/', `/#key=${key}`, '/']);
});

test('the page comes with strict rules, and the preview is cut off', async () => {
  const page = await ask('/', { headers: { authorization: '' } });
  assert.match(page.text, /content="folder"/);
  assert.match(String(page.headers['content-security-policy']), /default-src 'none'.*frame-ancestors 'none'/);
  assert.ok(!page.text.includes(key));
  const frame = await ask('/frame.html');
  assert.match(String(frame.headers['content-security-policy']), /sandbox allow-scripts;.*connect-src 'none'/);
});

describe('the storage', () => {
  const open = () => serverStorage(key, origin);

  test('opens the whole project', async () => {
    const { files, versions } = await open().open();
    assert.equal(files.texts['content/bio.md'], read(root, 'content/bio.md'));
    const picture = files.assets['public/ada.svg'];
    assert.equal(picture.size, read(root, 'public/ada.svg').length);
    assert.equal((await ask(new URL(picture.url!, origin).pathname)).status, 200);
    assert.ok(versions['content/bio.md'] && versions['public/ada.svg']);
  });

  test('writes and removes files', async () => {
    const storage = open();
    const { versions } = await storage.open();
    const { version } = await storage.write('content/bio.md', 'Neu – 新\n', versions['content/bio.md']);
    assert.equal(read(root, 'content/bio.md'), 'Neu – 新\n');
    assert.equal((await storage.versions())['content/bio.md'], version);

    const { version: added } = await storage.write('public/new/photo.png', { size: 3, blob: new Blob([new Uint8Array([1, 2, 3])]) });
    assert.deepEqual([...fs.readFileSync(path.join(root, 'public/new/photo.png'))], [1, 2, 3]);
    await storage.remove('public/new/photo.png', added);
    assert.ok(!fs.existsSync(path.join(root, 'public/new')));
    assert.ok(!fs.readdirSync(path.join(root, 'content')).some((name) => name.endsWith('.tmp')));
  });

  test('moves a file, also to a name that differs in capital letters only', async () => {
    const storage = open();
    const names = () => fs.readdirSync(path.join(root, 'public/moves'));
    await storage.write('public/moves/Photo.PNG', { size: 3, blob: new Blob(['abc']) });
    const { files } = await storage.open();
    const { asset, version } = await storage.move('public/moves/Photo.PNG', 'public/moves/photo.PNG', files.assets['public/moves/Photo.PNG']);
    assert.deepEqual(names(), ['photo.PNG']);
    assert.equal((await ask(new URL(asset!.url!, origin).pathname)).text, 'abc');
    assert.equal((await storage.versions())['public/moves/photo.PNG'], version);

    await storage.write('public/moves/other.PNG', { size: 1, blob: new Blob(['x']) });
    await assert.rejects(storage.move('public/moves/photo.PNG', 'public/moves/other.PNG', asset!), OutdatedError);
    assert.deepEqual(names().sort(), ['other.PNG', 'photo.PNG']);
    assert.equal((await ask('/api/files/public/moves/photo.PNG', { method: 'MOVE', headers: { destination: '../secret.txt' } })).status, 403);
    fs.rmSync(path.join(root, 'public/moves'), { recursive: true });
  });

  test('brings a deleted file back, with an address that is not remembered as missing', async () => {
    const storage = open();
    const { files, versions } = await storage.open();
    const picture = files.assets['public/ada.svg'];
    await storage.remove('public/ada.svg', versions['public/ada.svg']);
    const { asset } = await storage.write('public/ada.svg', picture);
    assert.ok(asset!.url && asset!.url !== picture.url);
    assert.equal((await ask(new URL(asset!.url!, origin).pathname)).text, read(root, 'public/ada.svg'));
  });

  test('has every file of before again when another website is opened and that is undone, more than once', async () => {
    const storage = open();
    const session = createSession(storage, await storage.open(), { delay: 1e6 });
    const { getState } = session.store;
    const { files } = getState();
    const onDisk = () => Object.fromEntries([...Object.keys(getState().files.texts), ...Object.keys(getState().files.assets)].map((name) => [name, read(root, name)]));
    const before = onDisk();
    const upload = (text: string): Asset => ({ size: text.length, blob: new Blob([text]) });
    assert.ok(before['public/ada.svg'] && before['public/elsewhere/secret.txt']);

    session.change('Open', {
      // On many disks, this is the same file as "cv.md"
      texts: { 'content/config.toml': 'title = "Other"\n', 'content/CV.md': 'theirs' },
      assets: { ...files.assets, 'public/ada.svg': upload('theirs'), 'public/new.svg': upload('new') },
    });
    await session.save();
    assert.deepEqual([getState().status, read(root, 'content/CV.md')], ['saved', 'theirs']);
    assert.equal(read(root, 'public/ada.svg'), 'theirs');
    for (const step of ['undo', 'redo', 'undo'] as const) {
      session[step]();
      await session.save();
      assert.deepEqual([step, getState().status, getState().failed], [step, 'saved', []]);
    }
    assert.deepEqual(onDisk(), before);
    assert.ok(!fs.existsSync(path.join(root, 'public/new.svg')));

    // A picture that takes the name of another one
    session.change('Upload', withFile(getState().files, 'public/new.svg', upload('new')));
    await session.save();
    const { files: now } = getState();
    session.change('Rename', withFile(withFile(now, 'public/ada.svg', now.assets['public/new.svg']), 'public/new.svg', undefined));
    await session.save();
    assert.equal(read(root, 'public/ada.svg'), 'new');
    session.undo();
    session.undo();
    await session.save();
    assert.deepEqual([getState().status, onDisk()], ['saved', before]);
  });

  test('changes a file with a name that Windows does not allow', { skip: process.platform === 'win32' }, async () => {
    const [post, picture] = ['content/blog/What is it?.md', 'public/Why?.svg'];
    write(root, post, 'one');
    write(root, picture, 'one');
    const storage = open();
    const { files, versions } = await storage.open();
    assert.ok(files.texts[post] && files.assets[picture]);
    await storage.write(post, 'two', versions[post]);
    assert.equal(read(root, post), 'two');
    await storage.remove(picture, versions[picture]);
    await storage.write(picture, files.assets[picture]);
    assert.equal(read(root, picture), 'one');
    for (const file of [post, picture]) fs.rmSync(path.join(root, file));
  });

  test('never overwrites what another program wrote', async () => {
    const storage = open();
    const { versions } = await storage.open();
    write(root, 'content/bio.md', 'from my editor');
    await assert.rejects(storage.write('content/bio.md', 'from the Builder', versions['content/bio.md']), OutdatedError);
    await assert.rejects(storage.write('content/cv.md', 'as if it were new'), OutdatedError);
    await assert.rejects(storage.remove('content/bio.md', versions['content/bio.md']), OutdatedError);
    assert.equal(read(root, 'content/bio.md'), 'from my editor');
  });

  test('keeps the files of before in a folder of their own', async () => {
    write(root, 'content_zh/bio.md', '简介');
    fs.symlinkSync('nowhere', path.join(root, 'public/broken'));
    const names = [await open().keep!(), await open().keep!()];
    assert.deepEqual(names, ['old-content', 'old-content-2']);
    for (const file of ['content/bio.md', 'content_zh/bio.md', 'public/ada.svg']) assert.equal(read(root, `old-content/${file}`), read(root, file));
    assert.ok(!fs.lstatSync(path.join(root, 'old-content/public/elsewhere')).isSymbolicLink(), 'what is behind a link could change');
    assert.equal((await ask('/api/keep')).status, 404);
    for (const name of [...names, 'content_zh', 'public/broken']) fs.rmSync(path.join(root, name), { recursive: true });
  });

  test('remembers the website that the project was opened from', async () => {
    const storage = open();
    const { version } = await storage.write('prism.json', '{"format":1}');
    const { files, versions } = await storage.open();
    assert.deepEqual([files.manifest, versions['prism.json'], 'prism.json' in files.texts], ['{"format":1}', version, false]);
    await storage.remove('prism.json', version);
    assert.equal((await storage.open()).files.manifest, undefined);
  });

  test('goes on with the key of the next start', async () => {
    const storage = serverStorage('old', origin);
    await assert.rejects(storage.open(), DisconnectedError);
    storage.setKey(key);
    assert.ok((await storage.open()).files.texts['content/config.toml']);
  });

  test('notices that the program has stopped, also behind a proxy', async (context) => {
    context.mock.method(globalThis, 'fetch', async () => new Response('', { status: 502 }));
    await assert.rejects(open().versions(), DisconnectedError);
  });

  test('says which files are links to other folders', async () => {
    fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'content/linked.md'));
    const { readOnly, files } = await open().open();
    assert.deepEqual(readOnly?.sort(), ['content/linked.md', 'public/elsewhere/secret.txt']);
    assert.equal(files.texts['content/linked.md'], 'secret');
    fs.rmSync(path.join(root, 'content/linked.md'));
  });

  const encodings: Array<[string, string, Buffer]> = [
    ['Western', 'Müller und André', Buffer.from('Müller und André', 'latin1')],
    ['Chinese', '林小雨的论文', Buffer.from('c1d6d0a1d3eab5c4c2dbcec4', 'hex')],
  ];
  for (const [name, text, bytes] of encodings) {
    test(`reads an old ${name} text, writes it as UTF-8 and keeps the old file`, async () => {
      const file = path.join(root, 'content/old.md');
      fs.writeFileSync(file, bytes);
      const storage = open();
      const { files, versions, legacy } = await storage.open();
      assert.equal(files.texts['content/old.md'], text);
      assert.equal(await storage.read('content/old.md'), text);
      assert.deepEqual(legacy, ['content/old.md']);

      await storage.write('content/old.md', `${text}!`, versions['content/old.md']);
      assert.equal(read(root, 'content/old.md'), `${text}!`);
      assert.ok(fs.readFileSync(`${file}.old`).equals(bytes));
      assert.deepEqual((await storage.open()).legacy, []);
      fs.rmSync(`${file}.old`);
      fs.rmSync(file);
    });
  }
});
