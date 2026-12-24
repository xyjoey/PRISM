import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { withFile } from '../../engine/builder/model/project.ts';
import { createSession } from '../../engine/builder/model/session.ts';
import { DisconnectedError, OutdatedError, type Storage } from '../../engine/builder/model/storage.ts';

const A = 'content/a.md';
const B = 'content/b.md';

/** A folder in memory that other programs can change, too. */
function memory(texts: Record<string, string>) {
  const files = new Map(Object.entries(texts).map(([path, text]) => [path, { text, version: 1 }]));
  const written: string[] = [];
  const versionOf = (path: string) => (files.has(path) ? String(files.get(path)!.version) : undefined);
  const put = (path: string, text: string) => files.set(path, { text, version: (files.get(path)?.version ?? 0) + 1 });
  const state = { isDown: false, locked: '' };

  const storage: Storage = {
    inBrowser: false,
    open: async () => ({ files: { texts: Object.fromEntries([...files].map(([path, { text }]) => [path, text])), assets: {} }, versions: await storage.versions() }),
    read: async (path) => files.get(path)!.text,
    async write(path, content, expected) {
      if (state.isDown) throw new DisconnectedError();
      if (path === state.locked) throw new Error('403');
      if (versionOf(path) !== expected) throw new OutdatedError(path);
      put(path, content as string);
      written.push(path);
      return versionOf(path)!;
    },
    async remove(path, expected) {
      if (versionOf(path) !== expected) throw new OutdatedError(path);
      files.delete(path);
    },
    versions: async () => Object.fromEntries([...files.keys()].map((path) => [path, versionOf(path)!])),
  };
  return { storage, put, written, state, textOf: (path: string) => files.get(path)?.text };
}

async function open(texts: Record<string, string> = { [A]: 'one', [B]: 'two' }) {
  const disk = memory(texts);
  const clock = { time: 0 };
  // Saved by hand, so that the tests need not wait
  const session = createSession(disk.storage, await disk.storage.open(), { delay: 1e6, now: () => clock.time });
  const write = (path: string, text: string | undefined, merge?: string) => session.change(`change ${path}`, withFile(session.store.getState().files, path, text), merge);
  const textOf = (path: string) => session.store.getState().files.texts[path];
  return { disk, clock, session, write, textOf, state: session.store.getState };
}

describe('undo', () => {
  test('goes back and forth over all files', async () => {
    const { session, write, textOf } = await open();
    write(A, 'first');
    write(B, undefined);
    assert.equal(session.undo(), `change ${B}`);
    assert.equal(textOf(B), 'two');
    session.undo();
    assert.equal(textOf(A), 'one');
    assert.equal(session.undo(), undefined);
    session.redo();
    session.redo();
    assert.equal(textOf(A), 'first');
    assert.equal(textOf(B), undefined);
    await session.save();
  });

  test('takes back quick typing in one step, but not after a pause', async () => {
    const { session, clock, write, textOf } = await open();
    for (const text of ['h', 'he', 'hel']) {
      clock.time += 200;
      write(A, text, 'field');
    }
    clock.time += 5000;
    write(A, 'help', 'field');
    session.undo();
    assert.equal(textOf(A), 'hel');
    session.undo();
    assert.equal(textOf(A), 'one');
    await session.save();
  });
});

describe('saving', () => {
  test('writes only what has changed', async () => {
    const { disk, session, write, state } = await open();
    write(A, 'new');
    assert.equal(session.hasUnsaved(), true);
    await session.save();
    assert.deepEqual(disk.written, [A]);
    assert.equal(disk.textOf(A), 'new');
    assert.equal(state().status, 'saved');
    assert.equal(session.hasUnsaved(), false);
  });

  test('says so when the program has stopped, and keeps the work', async () => {
    const { disk, session, write, state } = await open();
    disk.state.isDown = true;
    write(A, 'new');
    await session.save();
    assert.equal(state().status, 'disconnected');
    assert.equal(session.hasUnsaved(), true);
    disk.state.isDown = false;
    await session.save();
    assert.equal(disk.textOf(A), 'new');
  });

  test('goes on with the other files when one cannot be written, and names it', async () => {
    const { disk, session, write, state } = await open();
    disk.state.locked = A;
    write(A, 'new');
    write(B, 'new');
    await session.save();
    assert.equal(disk.textOf(B), 'new');
    assert.equal(state().status, 'failed');
    assert.deepEqual(state().failed, [A]);
    disk.state.locked = '';
    await session.save();
    assert.equal(disk.textOf(A), 'new');
    assert.deepEqual([state().status, state().failed], ['saved', []]);
  });

  test('writes texts in an old encoding again when the user wants it', async () => {
    const disk = memory({ [A]: 'Müller', [B]: 'two' });
    const session = createSession(disk.storage, { ...(await disk.storage.open()), legacy: [A] }, { delay: 1e6 });
    await session.save();
    assert.deepEqual(disk.written, []);
    session.convert();
    await session.save();
    assert.deepEqual(disk.written, [A]);
    assert.deepEqual(session.store.getState().legacy, []);
  });
});

describe('changes by another program', () => {
  test('appear here, and undo does not take them back', async () => {
    const { disk, session, write, textOf, state } = await open();
    write(A, 'mine');
    await session.save();
    disk.put(B, 'theirs');
    await session.refresh();
    assert.equal(textOf(B), 'theirs');
    assert.deepEqual(state().updated, [B]);
    session.undo();
    assert.equal(textOf(A), 'one');
    assert.equal(textOf(B), 'theirs');
    await session.save();
  });

  for (const choice of ['mine', 'theirs'] as const) {
    test(`are never overwritten without asking, and "${choice}" stays`, async () => {
      const { disk, session, write, textOf, state } = await open();
      disk.put(A, 'theirs');
      write(A, 'mine');
      await session.save();
      assert.equal(disk.textOf(A), 'theirs');
      assert.deepEqual(state().clashes.map(({ path, theirs }) => [path, theirs]), [[A, 'theirs']]);

      session.resolve(A, choice);
      await session.save();
      assert.equal(textOf(A), choice);
      assert.equal(disk.textOf(A), choice);
      assert.deepEqual(state().clashes, []);
    });
  }
});
