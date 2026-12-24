import type { Asset } from './project.ts';
import { OutdatedError, type Snapshot, type Storage, type Stored, type Versions } from './storage.ts';

interface StoredRecord {
  path: string;
  /** Not every browser keeps a Blob in a private window. */
  content: string | ArrayBuffer;
  /** Of a picture or another file */
  type?: string;
  version: string;
}

const toRecord = async (path: string, content: string | Blob): Promise<StoredRecord> => ({
  path,
  version: crypto.randomUUID(),
  ...(typeof content === 'string' ? { content } : { content: await content.arrayBuffer(), type: content.type }),
});

const finished = <Result>(request: IDBRequest<Result>) =>
  new Promise<Result>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const fromRecord = ({ content, type }: StoredRecord): string | Asset => (typeof content === 'string' ? content : { size: content.byteLength, blob: new Blob([content], { type }) });

/**
 * Keeps the project in this browser. `template` gives the files of a new project.
 * Every change checks the version within one transaction, so that two open tabs never overwrite each other's work.
 */
export function browserStorage(template: () => Promise<Record<string, string | Blob>>, name = 'prism-builder'): Storage {
  let database: Promise<IDBDatabase> | undefined;
  const connect = () => {
    database ??= (() => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'path' });
      return finished(request);
    })();
    return database;
  };
  const store = async (mode: IDBTransactionMode) => (await connect()).transaction('files', mode).objectStore('files');

  const replace = async (path: string, content: string | Blob | undefined, expected: string | undefined): Promise<Stored> => {
    const record = await toRecord(path, content ?? '');
    const files = await store('readwrite');
    const found = (await finished(files.get(path))) as StoredRecord | undefined;
    if (found?.version !== expected) throw new OutdatedError(path);
    await (content === undefined ? finished(files.delete(path)) : finished(files.put(record)));
    return { version: record.version };
  };

  const readAll = async () => (await finished((await store('readonly')).getAll())) as StoredRecord[];

  return {
    inBrowser: true,

    async open(): Promise<Snapshot> {
      let records = await readAll();
      if (records.length === 0) {
        records = await Promise.all(Object.entries(await template()).map(([path, content]) => toRecord(path, content)));
        const files = await store('readwrite');
        await Promise.all(records.map((record) => finished(files.put(record))));
      }
      // Without this, browsers may delete the work when the disk is full
      void navigator.storage?.persist?.();

      const snapshot: Snapshot = { files: { texts: {}, assets: {} }, versions: {} };
      for (const record of records) {
        snapshot.versions[record.path] = record.version;
        const content = fromRecord(record);
        if (typeof content === 'string') snapshot.files.texts[record.path] = content;
        else snapshot.files.assets[record.path] = content;
      }
      return snapshot;
    },

    async read(path) {
      const record = (await finished((await store('readonly')).get(path))) as StoredRecord;
      return fromRecord(record);
    },

    write: (path, content, expected) => replace(path, typeof content === 'string' ? content : content.blob!, expected),
    async move(from, to, _asset, expected) {
      const files = await store('readwrite');
      const record = (await finished(files.get(from))) as StoredRecord | undefined;
      const found = (await finished(files.get(to))) as StoredRecord | undefined;
      if (!record) throw new Error(`${from} is gone`);
      if (found?.version !== expected) throw new OutdatedError(to);
      await finished(files.put({ ...record, path: to }));
      await finished(files.delete(from));
      return { version: record.version };
    },
    remove: async (path, expected) => void (await replace(path, undefined, expected)),
    versions: async (): Promise<Versions> => Object.fromEntries((await readAll()).map(({ path, version }) => [path, version])),
  };
}
