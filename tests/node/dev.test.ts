import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, mock, test } from 'node:test';
import { startDevServer } from '../../engine/node/dev.ts';
import { makeProject, read, replace, write } from './project.ts';

const root = makeProject();
let server: Awaited<ReturnType<typeof startDevServer>>;
let socket: WebSocket;
let reloads = 0;

const get = async (address: string, headers: Record<string, string> = {}) => {
  const response = await fetch(server.url + address, { redirect: 'manual', headers });
  return { status: response.status, body: await response.text(), location: response.headers.get('location') };
};

/** Makes a change and waits until the server tells open pages to reload. */
async function change(edit: () => void) {
  const before = reloads;
  edit();
  const start = Date.now();
  while (reloads === before) {
    assert.ok(Date.now() - start < 10_000, 'open pages were not told to reload');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  // The next change must not be counted as this one
  await new Promise((resolve) => setTimeout(resolve, 200));
}

describe('dev server', () => {
  const log = mock.method(console, 'log', () => {});

  before(async () => {
    server = await startDevServer({ root, port: 0 });

    const token = /wsToken = "([^"]+)"/.exec((await get('@prism/@vite/client')).body)![1];
    socket = new WebSocket(`${server.url.replace('http', 'ws')}@prism/?token=${token}`, 'vite-hmr');
    socket.addEventListener('message', ({ data }) => {
      if (JSON.parse(data).type === 'full-reload') reloads++;
    });
    await new Promise((resolve) => socket.addEventListener('open', resolve));
  });
  after(async () => {
    socket.close();
    await server.close();
  });

  test('shows pages with their styles, files from public/, and the 404 page', async () => {
    const home = await get('');
    assert.equal(home.status, 200);
    assert.match(home.body, /I write programs/);
    assert.match(home.body, /<head>[\s\S]*<link rel="stylesheet"[^>]*>[\s\S]*<\/head>/);

    const styles = /<link rel="stylesheet" href="\.\/([^"]+)"/.exec(home.body)![1];
    assert.match((await get(styles)).body, /min-h-screen/);

    assert.match((await get('cv/')).body, /Taught at home/);
    assert.equal((await get('cv')).location, '/cv/');
    assert.equal((await get('ada.svg')).body, read(root, 'public/ada.svg'));
    for (const address of ['nope/', 'nope.png', 'content/config.toml', '..%2f..%2fpackage.json']) {
      const { status, body } = await get(address);
      assert.equal(status, 404, address);
      assert.match(body, /This page could not be found/, address);
    }
  });

  test('follows changes of the content', async () => {
    await change(() => write(root, 'content/bio.md', 'I also write letters.\n'));
    assert.match((await get('')).body, /I also write letters/);
  });

  test('follows new and removed files', async () => {
    await change(() => {
      write(root, 'content/talks.toml', 'type = "text"\ntitle = "Talks"\nsource = "talks.md"\n');
      write(root, 'content/talks.md', 'A talk in Turin.\n');
      write(root, 'content/config.toml', `${read(root, 'content/config.toml')}\n[[navigation]]\ntitle = "Talks"\ntype = "page"\ntarget = "talks"\nhref = "/talks"\n`);
    });
    assert.match((await get('talks/')).body, /A talk in Turin/);

    await change(() => write(root, 'public/new.txt', 'new'));
    assert.equal((await get('new.txt')).body, 'new');
    await change(() => fs.rmSync(path.join(root, 'public/new.txt')));
    assert.equal((await get('new.txt')).status, 404);
  });

  test('shows mistakes in the content until they are corrected', async () => {
    await change(() => replace(root, 'content/cv.toml', 'title = "CV"', 'title = "<CV>'));
    const broken = await get('cv/');
    assert.equal(broken.status, 500);
    assert.match(broken.body, /content\/cv\.toml/);
    assert.doesNotMatch(broken.body, /<CV>/, 'text from the file is not run as HTML');
    assert.match(broken.body, /@vite\/client/, 'the page can reload itself');
    assert.match((await get('cv/', { 'accept-language': 'zh-CN,zh;q=0.9' })).body, /内容里有错误.*第 2 行/);
    assert.match(String(log.mock.calls.at(-1)!.arguments[0]), /content\/cv\.toml/, 'the terminal shows it too');

    await change(() => replace(root, 'content/cv.toml', 'title = "<CV>', 'title = "CV"'));
    assert.equal((await get('cv/')).status, 200);
  });
});
