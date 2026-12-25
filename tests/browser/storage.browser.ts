// What the online Builder keeps in the browser. Only a real one has such a storage, and runs out of room.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import * as playwright from 'playwright';
import { build } from 'vite';
import { makeFolder } from '../node/project.ts';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'firefox' | 'webkit';
const SITE = 'http://127.0.0.1:49619';

let browser: playwright.Browser;
let script: string;
before(async () => {
  const folder = makeFolder();
  const model = path.resolve(import.meta.dirname, '../../engine/builder/model');
  const entry = path.join(folder, 'entry.ts');
  fs.writeFileSync(entry, ['browser-storage', 'session'].map((name) => `export * from ${JSON.stringify(path.join(model, `${name}.ts`))};`).join('\n'));
  await build({ configFile: false, logLevel: 'warn', build: { outDir: folder, emptyOutDir: false, lib: { entry, formats: ['iife'], name: 'model', fileName: 'model' } } });
  script = path.join(folder, fs.readdirSync(folder).find((name) => name.endsWith('.js'))!);
  browser = await playwright[engineName].launch();
});
after(() => browser?.close());

declare const model: typeof import('../../engine/builder/model/browser-storage.ts') & typeof import('../../engine/builder/model/session.ts');

async function visit(steps: (page: playwright.Page) => Promise<void>) {
  const page = await browser.newPage();
  try {
    await page.route(`${SITE}/`, (route) => route.fulfill({ contentType: 'text/html', body: '' }));
    await page.goto(SITE);
    await page.addScriptTag({ path: script });
    await steps(page);
  } finally {
    await page.close();
  }
}

test('without room for a change, it is not called saved and stays in the open project', { skip: engineName !== 'chromium' && 'only Chromium can pretend to have no room' }, async () => {
  const fill = async () => {
    const picture = new Blob(Array.from({ length: 15 }, () => crypto.getRandomValues(new Uint8Array(60_000))));
    const storage = model.browserStorage(async () => ({ 'content/bio.md': 'old', 'public/a.png': picture }));
    const opened = await storage.open().catch((error: Error) => error.name);
    if (typeof opened === 'string') return opened;
    const session = model.createSession(storage, opened, { delay: 1e6 });
    const { getState } = session.store;
    const write = async (text: string) => {
      session.change('Type', { ...getState().files, texts: { 'content/bio.md': text } });
      await session.save();
      await session.refresh();
      return [getState().status, getState().failed.length, getState().files.texts['content/bio.md'].length, getState().updated.length];
    };
    const states = [await write('new'), await write('new '.repeat(500_000)), await write('shorter')];
    const moved = await storage.move('public/a.png', 'public/b.png', { size: picture.size }).then(() => 'moved', () => 'refused');
    return { states, moved, stored: Object.keys(await storage.versions()), text: await storage.read('content/bio.md') };
  };

  // Chromium sometimes counts what it has just stored twice. Then the first picture has no room either, and a new page starts with an empty storage.
  let seen: Awaited<ReturnType<typeof fill>> = 'QuotaExceededError';
  for (let tries = 0; tries < 10 && seen === 'QuotaExceededError'; tries += 1) {
    await visit(async (page) => {
      const tools = await page.context().newCDPSession(page);
      await tools.send('Storage.overrideQuotaForOrigin', { origin: SITE, quotaSize: 1_600_000 });
      seen = await page.evaluate(fill);
    });
  }
  assert.deepEqual(seen, { states: [['saved', 0, 3, 0], ['failed', 1, 2_000_000, 0], ['saved', 0, 7, 0]], moved: 'refused', stored: ['content/bio.md', 'public/a.png'], text: 'shorter' });
});

test('changes of another tab are found without reading the files', () => visit(async (page) => {
  const seen = await page.evaluate(async () => {
    // As an earlier version has left it
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('prism-builder', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'path' }).put({ path: 'content/bio.md', content: 'old', version: 'first' });
      request.onsuccess = () => resolve(request.result.close());
      request.onerror = () => reject(request.error);
    });
    const [mine, other] = [0, 1].map(() => model.browserStorage(async () => ({})));
    const { files, versions } = await mine.open();
    const { getAll } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.getAll = () => { throw new Error('reads everything'); };
    await other.write('content/bio.md', 'new', 'first');
    const { version } = await other.write('public/a.pdf', { size: 3, blob: new Blob(['pdf']) });
    await other.move('public/a.pdf', 'public/b.pdf', { size: 3 });
    const late = await mine.write('content/bio.md', 'too late', versions['content/bio.md']).then(() => 'written', (error: Error) => error.message);
    const now = await mine.versions();
    IDBObjectStore.prototype.getAll = getAll;
    return { old: files.texts['content/bio.md'], first: versions, now: Object.keys(now), isKept: now['public/b.pdf'] === version, late, text: await mine.read('content/bio.md') };
  });
  assert.deepEqual(seen, { old: 'old', first: { 'content/bio.md': 'first' }, now: ['content/bio.md', 'public/b.pdf'], isKept: true, late: 'content/bio.md has changed', text: 'new' });
}));

test('an earlier version in another tab is named, and nothing is lost when it closes', () => visit(async (page) => {
  const seen = await page.evaluate(async () => {
    const earlier = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('prism-builder', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'path' }).put({ path: 'content/bio.md', content: 'mine', version: 'first' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    let told = 0;
    const { files } = await model.browserStorage(async () => ({}), () => {
      told += 1;
      earlier.close();
    }).open();
    return { told, texts: files.texts };
  });
  assert.deepEqual(seen, { told: 1, texts: { 'content/bio.md': 'mine' } });
}));
