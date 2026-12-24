import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { withFile, type Asset } from '../../engine/builder/model/project.ts';
import { createSession } from '../../engine/builder/model/session.ts';
import { DisconnectedError, OutdatedError, type Storage } from '../../engine/builder/model/storage.ts';
import { withBoth } from '../../engine/builder/model/text-change.ts';

const A = 'content/a.md';
const B = 'content/b.md';

/** A folder in memory that other programs can change, too. */
function memory(texts: Record<string, string>, assets: Record<string, Asset> = {}) {
  const files = new Map<string, { content: string | Asset; version: number }>(Object.entries({ ...texts, ...assets }).map(([path, content]) => [path, { content, version: 1 }]));
  const written: string[] = [];
  const versionOf = (path: string) => (files.has(path) ? String(files.get(path)!.version) : undefined);
  const put = (path: string, content: string | Asset) => files.set(path, { content, version: (files.get(path)?.version ?? 0) + 1 });
  const state = { isDown: false, locked: '' };
  const check = (path: string, expected: string | undefined) => {
    if (state.isDown) throw new DisconnectedError();
    if (path === state.locked) throw new Error('403');
    if (versionOf(path) !== expected) throw new OutdatedError(path);
  };

  const storage: Storage = {
    inBrowser: false,
    open: async () => ({ files: { texts, assets }, versions: await storage.versions() }),
    read: async (path) => files.get(path)!.content,
    async write(path, content, expected) {
      check(path, expected);
      // As on a server, a file without its data can only be found at its old address
      if (typeof content !== 'string' && !content.blob) throw new Error('gone');
      put(path, content);
      written.push(path);
      return { version: versionOf(path)! };
    },
    async move(from, to, asset, expected) {
      check(to, expected);
      files.delete(from);
      const moved = { ...asset, url: `/files/${to}` };
      put(to, moved);
      return { version: versionOf(to)!, asset: moved };
    },
    async remove(path, expected) {
      if (versionOf(path) !== expected) throw new OutdatedError(path);
      files.delete(path);
    },
    versions: async () => Object.fromEntries([...files.keys()].map((path) => [path, versionOf(path)!])),
  };
  return { storage, put, written, state, names: () => [...files.keys()].sort(), textOf: (path: string) => files.get(path)?.content };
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

  test('takes back a name that stands in two places in one step', async () => {
    const page = (name: string) => `title = "${name}"\n# ${'A long comment. '.repeat(20)}\nname = "${name}"\n`;
    const { session, clock, write, textOf } = await open({ [A]: page('Ada') });
    for (const name of ['Ada ', 'Ada L', 'Ada Lo', 'Ada Lov', 'Ada Love']) {
      clock.time += 200;
      write(A, page(name), 'field');
    }
    session.undo();
    assert.equal(textOf(A), page('Ada'));
    await session.save();
  });

  test('takes back long typing in steps of a few words, and a button on its own', async () => {
    const { session, clock, write, textOf } = await open({ [A]: '' });
    const text = 'The river is high and the bridge is closed until the water goes down again.';
    for (let length = 1; length <= text.length; length++) {
      clock.time += 80;
      write(A, text.slice(0, length), 'field');
    }
    session.endStep();
    write(A, `**${text}**`, 'field');
    session.undo();
    assert.equal(textOf(A), text);
    const seen: string[] = [];
    while (textOf(A)) {
      session.undo();
      seen.push(textOf(A));
    }
    assert.ok(seen.length >= 3 && seen.length <= 6, JSON.stringify(seen));
    // Never in the middle of a word
    for (const step of seen.filter(Boolean)) assert.match(text.slice(step.length - 1, step.length + 1), /^(?: .|. |. ?)$/);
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

  test('names a file that is refused although nobody has changed it, instead of asking again and again', async () => {
    const { disk, session, write, state } = await open();
    const { write: put } = disk.storage;
    // As a Mac does when there is a B.md
    disk.storage.write = async (path) => { throw new OutdatedError(path); };
    write('content/c.md', 'new');
    await session.save();
    assert.deepEqual([state().status, state().failed, state().clashes], ['failed', ['content/c.md'], []]);
    disk.storage.write = put;
    await session.save();
    assert.equal(state().status, 'saved');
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

test('everything is saved before another website takes its place, or nothing is copied', async () => {
  const { disk, session, write } = await open();
  assert.equal(await session.keep(), undefined, 'a browser has no other place');
  const kept: unknown[] = [];
  disk.storage.keep = async () => `old-${kept.push(disk.textOf(A))}`;
  write(A, 'mine');
  assert.equal(await session.keep(), 'old-1');
  assert.deepEqual(kept, ['mine']);
  disk.state.isDown = true;
  write(A, 'more');
  await assert.rejects(session.keep());
  assert.equal(kept.length, 1);
  disk.state.isDown = false;
  await session.save();
});

test('the website that was opened stays known, and undo brings the one of before back', async () => {
  const { disk, session, state } = await open();
  const { files } = state();
  session.change('Open', { texts: { [A]: 'new' }, assets: {}, manifest: 'second' });
  await session.save();
  assert.deepEqual(disk.names(), [A, 'prism.json']);
  session.change('Open', { texts: { [A]: 'newer' }, assets: {}, manifest: 'third' });
  session.undo();
  assert.equal(state().files.manifest, 'second');
  session.undo();
  assert.equal(state().files, files);
  await session.save();
  assert.deepEqual(disk.names(), [A, B]);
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

describe('undo after a change by another program', () => {
  const page = (title: string, year: string, more = '') => `title = ${title}\n\nabstract\n\nyear = ${year}\n${more}`;

  test('takes back what was done here, and never the work of the other one', async () => {
    const { disk, session, write, textOf, state } = await open({ [A]: page('one', '1'), [B]: 'two' });
    write(A, page('mine', '1'));
    write(B, 'mine');
    write(A, page('mine', '2'));
    write(A, page('mine', '3'));
    await session.save();
    session.undo();
    await session.save();
    disk.put(A, page('mine', '2', '\nnote = theirs\n'));
    await session.refresh();
    const seen = [];
    for (const step of ['redo', 'undo', 'undo', 'undo', 'undo', 'undo'] as const) seen.push([session[step](), textOf(A), textOf(B)]);
    const theirs = (title: string, year: string) => page(title, year, '\nnote = theirs\n');
    assert.deepEqual(seen, [
      [`change ${A}`, theirs('mine', '3'), 'mine'],
      [`change ${A}`, theirs('mine', '2'), 'mine'],
      [`change ${A}`, theirs('mine', '1'), 'mine'],
      [`change ${B}`, theirs('mine', '1'), 'two'],
      [`change ${A}`, theirs('one', '1'), 'two'],
      [undefined, theirs('one', '1'), 'two'],
    ]);
    assert.equal(state().past.length, 0);
    await session.save();
    assert.equal(disk.textOf(A), theirs('one', '1'));
  });

  test('goes on to the step before when nothing is left of the last one', async () => {
    const { disk, clock, session, write, textOf, state } = await open();
    write(B, 'mine');
    write(A, 'mine', 'field');
    await session.save();
    disk.put(A, 'theirs');
    await session.refresh();
    assert.equal(state().past.length, 1);
    // What is typed now is a step of its own
    clock.time += 100;
    write(A, 'theirs!', 'field');
    assert.equal(state().past.length, 2);
    session.undo();
    assert.equal(textOf(A), 'theirs');
    assert.equal(session.undo(), `change ${B}`);
    assert.equal(session.undo(), undefined);
    assert.deepEqual([textOf(A), textOf(B)], ['theirs', 'two']);
    await session.save();
  });

  test('goes back step by step when both changes were kept', async () => {
    const { disk, session, write, textOf, state } = await open({ [A]: page('one', '1') });
    for (const title of ['two', 'three']) write(A, page(title, '1'));
    disk.put(A, page('one', '5'));
    await session.save();
    session.resolve(A, { both: page('three', '5') });
    await session.save();
    assert.deepEqual([disk.textOf(A), state().clashes], [page('three', '5'), []]);
    const seen = [session.undo(), textOf(A), session.undo(), textOf(A), session.undo()];
    assert.deepEqual(seen, [`change ${A}`, page('two', '5'), `change ${A}`, page('one', '5'), undefined]);
    await session.save();
  });

  test('works when both have done the same', async () => {
    const { disk, session, write, textOf, state } = await open();
    write(A, 'same');
    disk.put(A, 'same');
    await session.save();
    assert.deepEqual([state().clashes, state().past.length], [[], 1]);
    session.undo();
    assert.equal(textOf(A), 'one');
    await session.save();
    assert.equal(disk.textOf(A), 'one');
  });

  test('does not bring a picture back that is no longer on the disk', async () => {
    const picture = 'public/a.png';
    const disk = memory({ [A]: 'one' }, { [picture]: { size: 1, url: '/files/a.png' } });
    const session = createSession(disk.storage, await disk.storage.open(), { delay: 1e6 });
    session.change('Delete', withFile(session.store.getState().files, picture, undefined));
    await disk.storage.remove(picture, '1');
    await session.refresh();
    assert.equal(session.undo(), undefined);
    assert.equal(session.hasUnsaved(), false);
    await session.save();
  });
});

describe('changes of two people in one text', () => {
  const before = 'one\ntwo\nthree\nfour\n';
  const cases: Array<[string, string, string, string | undefined]> = [
    ['go together in different places', 'ONE\ntwo\nthree\nfour\n', 'one\ntwo\nthree\nFOUR\nfive\n', 'ONE\ntwo\nthree\nFOUR\nfive\n'],
    ['go together when one adds and one deletes', 'one\nthree\nfour\n', 'one\ntwo\nthree\nmore\nfour\n', 'one\nthree\nmore\nfour\n'],
    ['need a decision in the same line', 'one\nTWO\nthree\nfour\n', 'one\ntwo!\nthree\nfour\n', undefined],
    ['need a decision in lines next to each other', 'ONE\ntwo\nthree\nfour\n', 'one\nTWO\nthree\nfour\n', undefined],
    ['need a decision when both add to the end', `${before}mine\n`, `${before}theirs\n`, undefined],
  ];
  for (const [name, mine, theirs, both] of cases) {
    test(name, () => {
      assert.equal(withBoth(before, mine, theirs), both);
      assert.equal(withBoth(before, theirs, mine), both);
    });
  }

  test('are told apart by what was there before', async () => {
    const { disk, session, write, state } = await open();
    write(A, 'saved');
    await session.save();
    write(A, 'mine');
    disk.put(A, 'theirs');
    await session.save();
    assert.deepEqual(state().clashes.map((clash) => clash.before), ['saved']);
    session.resolve(A, 'theirs');
    await session.save();
  });
});

describe('a file with another name', () => {
  const [OLD, NEW] = ['public/talk.mp4', 'public/my-talk.mp4'];
  const start = async () => {
    const disk = memory({ [A]: `[talk](/talk.mp4)` }, { [OLD]: { size: 9, url: `/files/${OLD}` } });
    const session = createSession(disk.storage, await disk.storage.open(), { delay: 1e6 });
    const { files } = session.store.getState();
    session.change('Rename', withFile(withFile(withFile(files, NEW, files.assets[OLD]), OLD, undefined), A, '[talk](/my-talk.mp4)'));
    return { disk, session, assets: () => session.store.getState().files.assets };
  };

  test('is moved, can be seen at its new address, and moves back with undo', async () => {
    const { disk, session, assets } = await start();
    await session.save();
    assert.deepEqual(disk.names(), [A, NEW]);
    assert.equal(assets()[NEW].url, `/files/${NEW}`);
    session.undo();
    await session.save();
    assert.deepEqual(disk.names(), [A, OLD]);
    assert.equal(assets()[OLD].url, `/files/${OLD}`);
    session.redo();
    await session.save();
    assert.deepEqual(disk.names(), [A, NEW]);
    assert.equal(session.hasUnsaved(), false);
  });

  test('stays under its old name as long as it cannot be moved', async () => {
    const { disk, session } = await start();
    disk.state.locked = NEW;
    await session.save();
    assert.deepEqual(disk.names(), [A, OLD]);
    assert.deepEqual(session.store.getState().failed, [NEW]);
    session.undo();
    await session.save();
    assert.deepEqual([disk.names(), disk.textOf(A), session.hasUnsaved()], [[A, OLD], '[talk](/talk.mp4)', false]);
  });

  test('makes room for another file before that one is written', async () => {
    const { disk, session } = await start();
    session.change('Upload', withFile(session.store.getState().files, OLD, { size: 1, blob: new Blob(['x']) }));
    await session.save();
    assert.deepEqual(disk.names(), [A, NEW, OLD].sort());
    assert.equal((disk.textOf(NEW) as Asset).size, 9);
  });
});

test('a text is only deleted when what it has become is on the disk', async () => {
  const { disk, session, write, state } = await open();
  const next = 'content/new.md';
  disk.state.locked = next;
  write(next, 'one');
  write(A, undefined);
  await session.save();
  assert.deepEqual(disk.names(), [A, B]);
  assert.deepEqual(state().failed, [next]);
  disk.state.locked = '';
  await session.save();
  assert.deepEqual(disk.names(), [B, next]);

  // Another program took the next name in the meantime
  disk.put(A, 'theirs');
  write(A, 'mine');
  write(next, undefined);
  await session.save();
  assert.deepEqual(disk.names(), [A, B, next]);
  session.resolve(A, 'theirs');
  await session.save();
  assert.deepEqual(disk.names(), [A, B]);
  assert.equal(session.hasUnsaved(), false);
});
