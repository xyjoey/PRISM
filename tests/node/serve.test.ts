import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { serve } from '../../engine/node/serve.ts';
import { makeFolder, write } from './project.ts';

type Server = Awaited<ReturnType<typeof serve>>;

const parent = makeFolder();
const folder = path.join(parent, 'out');
write(parent, 'secret.txt', 'secret');
write(parent, 'out-of-reach/secret.txt', 'secret');
write(folder, 'index.html', 'home');
write(folder, '404.html', 'no such page');
write(folder, 'zh/404.html', '没有此页');
write(parent, '404.html', 'secret');
write(folder, 'cv/index.html', 'cv');
write(folder, 'about.html', 'about');
write(folder, 'papers/论文 1.pdf', '0123456789');
write(folder, 'files/Photo.JPG', 'photo');
write(folder, 'prism/site.js', 'script');

const get = (url: string, options: RequestInit = {}) => fetch(url, { redirect: 'manual', ...options });

/** fetch() cleans addresses up before it sends them. This does not. */
function getRaw(server: Server, address: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const { hostname, port } = new URL(server.url);
    http
      .get({ hostname, port, path: address }, (response) => {
        let body = '';
        response.on('data', (data) => (body += data));
        response.on('end', () => resolve({ status: response.statusCode!, body }));
      })
      .on('error', reject);
  });
}

describe('static server', () => {
  let server: Server;
  let inFolder: Server;
  before(async () => {
    server = await serve({ folder, port: 0 });
    inFolder = await serve({ folder, base: '/my-repo/', port: 0 });
  });
  after(() => Promise.all([server.close(), inFolder.close()]));

  test('shows files and the index page of folders', async () => {
    for (const [address, body, type] of [
      ['', 'home', 'text/html; charset=utf-8'],
      ['cv/', 'cv', 'text/html; charset=utf-8'],
      ['cv/index.html?x=1', 'cv', 'text/html; charset=utf-8'],
      ['about', 'about', 'text/html; charset=utf-8'],
      ['prism/site.js', 'script', 'text/javascript; charset=utf-8'],
      [encodeURI('papers/论文 1.pdf'), '0123456789', 'application/pdf'],
      ['files/Photo.JPG', 'photo', 'image/jpeg'],
    ]) {
      const response = await get(server.url + address);
      assert.equal(response.status, 200, address);
      assert.equal(response.headers.get('content-type'), type, address);
      assert.equal(await response.text(), body, address);
    }
  });

  test('adds the final slash and keeps the query', async () => {
    const response = await get(`${server.url}cv?lang=zh`);
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('location'), '/cv/?lang=zh');

    const twoSlashes = await getRaw(server, '//cv');
    assert.equal(twoSlashes.status, 301);
  });

  test('answers with 404.html in the language of the address', async () => {
    for (const address of ['/zh/nothing', '/zh/a/b/']) assert.equal((await getRaw(server, address)).body, '没有此页');
    for (const address of ['/zh-cn/nothing', '/%00/a', '/../nothing', '/%2e%2e/nothing']) assert.notEqual((await getRaw(server, address)).body, 'secret', address);
  });

  test('answers with 404.html, also for folders without a page and for a wrong upper or lower case', async () => {
    for (const address of ['nope', 'nope/', 'cv/nope.png', 'papers/', 'files/photo.jpg', 'CV/', 'cv/index.html/']) {
      const response = await get(server.url + address);
      assert.equal(response.status, 404, address);
      assert.equal(await response.text(), 'no such page', address);
    }
  });

  test('works in a subfolder', async () => {
    assert.match(inFolder.url, /\/my-repo\/$/);
    assert.equal(await (await get(inFolder.url)).text(), 'home');
    assert.equal(await (await get(`${inFolder.url}cv/`)).text(), 'cv');

    const { origin } = new URL(inFolder.url);
    assert.equal((await get(`${origin}/my-repo`)).headers.get('location'), '/my-repo/');
    assert.equal((await get(`${inFolder.url}cv`)).headers.get('location'), '/my-repo/cv/');
    assert.equal((await get(`${origin}/cv/`)).status, 404);
    assert.equal((await get(`${origin}/my-repository/`)).status, 404);
  });

  test('does not leave the folder', async () => {
    for (const address of [
      '/../secret.txt',
      '/%2e%2e/secret.txt',
      '/..%2fsecret.txt',
      '/..%5csecret.txt',
      '/../out-of-reach/secret.txt',
      '/cv/../../secret.txt',
      '/secret.txt%00.html',
      `/${encodeURIComponent(path.join(parent, 'secret.txt'))}`,
    ]) {
      const { status, body } = await getRaw(server, address);
      assert.equal(status, 404, address);
      assert.doesNotMatch(body, /secret/);
    }
    assert.equal((await getRaw(server, '/%')).status, 400);
  });

  test('sends parts of a file, which videos need', async () => {
    const file = server.url + encodeURI('papers/论文 1.pdf');
    for (const [range, status, body] of [
      ['bytes=2-4', 206, '234'],
      ['bytes=7-', 206, '789'],
      ['bytes=-2', 206, '89'],
      ['bytes=8-100', 206, '89'],
    ] as const) {
      const response = await get(file, { headers: { range } });
      assert.equal(response.status, status, range);
      assert.equal(await response.text(), body, range);
    }
    assert.equal((await get(file, { headers: { range: 'bytes=2-4' } })).headers.get('content-range'), 'bytes 2-4/10');
  });

  test('only shows files', async () => {
    const head = await get(server.url, { method: 'HEAD' });
    assert.equal(head.headers.get('content-length'), '4');
    assert.equal(await head.text(), '');
    assert.equal((await get(server.url, { method: 'POST', body: 'x' })).status, 405);
  });

  test('listens on this computer only, and takes the next free port', async () => {
    assert.equal(new URL(server.url).hostname, '127.0.0.1');

    const taken = Number(new URL(server.url).port);
    const other = await serve({ folder, port: taken });
    assert.ok(Number(new URL(other.url).port) > taken);
    await other.close();
  });
});
