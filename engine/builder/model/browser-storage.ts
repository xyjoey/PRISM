import { toFiles, type Asset } from './project.ts';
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
 * `onBlocked` runs while an earlier version of the Builder is open in another tab and keeps the database as it is.
 * Every change checks the version within one transaction, so that two open tabs never overwrite each other's work.
 */
export function browserStorage(template: () => Promise<Record<string, string | Blob>>, onBlocked?: () => void): Storage {
  let database: Promise<IDBDatabase> | undefined;
  const connect = () => {
    database ??= (() => {
      const request = indexedDB.open('prism-builder', 2);
      request.onblocked = () => onBlocked?.();
      request.onupgradeneeded = ({ oldVersion }) => {
        const files = oldVersion === 0 ? request.result.createObjectStore('files', { keyPath: 'path' }) : request.transaction!.objectStore('files');
        files.createIndex('versions', ['path', 'version']);
      };
      // A later version of the Builder in another tab may have to change the database
      return finished(request).then((opened) => Object.assign(opened, { onversionchange: () => opened.close() }));
    })();
    return database;
  };
  const store = async () => (await connect()).transaction('files').objectStore('files');

  /** Does all steps or none. Browsers only say at the very end when there is no room left for them. */
  const change = async <Result>(steps: (files: IDBObjectStore) => Promise<Result>): Promise<Result> => {
    const transaction = (await connect()).transaction('files', 'readwrite');
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
    const [result] = await Promise.all([steps(transaction.objectStore('files')), done]);
    return result;
  };

  const replace = async (path: string, content: string | Blob | undefined, expected: string | undefined): Promise<Stored> => {
    const record = await toRecord(path, content ?? '');
    return change(async (files) => {
      const found = (await finished(files.get(path))) as StoredRecord | undefined;
      if (found?.version !== expected) throw new OutdatedError(path);
      await (content === undefined ? finished(files.delete(path)) : finished(files.put(record)));
      return { version: record.version };
    });
  };

  return {
    inBrowser: true,

    async open(): Promise<Snapshot> {
      let records = (await finished((await store()).getAll())) as StoredRecord[];
      if (records.length === 0) {
        records = await Promise.all(Object.entries(await template()).map(([path, content]) => toRecord(path, content)));
        await change((files) => Promise.all(records.map((record) => finished(files.put(record)))));
      }
      // Without this, browsers may delete the work when the disk is full
      void navigator.storage?.persist?.();

      return {
        files: toFiles(Object.fromEntries(records.map((record) => [record.path, fromRecord(record)]))),
        versions: Object.fromEntries(records.map(({ path, version }) => [path, version])),
      };
    },

    async read(path) {
      const record = (await finished((await store()).get(path))) as StoredRecord;
      return fromRecord(record);
    },

    write: (path, content, expected) => replace(path, typeof content === 'string' ? content : content.blob!, expected),
    move: (from, to, _asset, expected) => change(async (files) => {
      const record = (await finished(files.get(from))) as StoredRecord | undefined;
      const found = (await finished(files.get(to))) as StoredRecord | undefined;
      if (!record) throw new Error(`${from} is gone`);
      if (found?.version !== expected) throw new OutdatedError(to);
      await finished(files.put({ ...record, path: to }));
      await finished(files.delete(from));
      return { version: record.version };
    }),
    remove: async (path, expected) => void (await replace(path, undefined, expected)),
    /** Asked for every few seconds, so it leaves the files themselves alone. */
    async versions() {
      const request = (await store()).index('versions').openKeyCursor();
      return new Promise<Versions>((resolve, reject) => {
        const versions: Versions = {};
        request.onsuccess = () => {
          if (!request.result) return resolve(versions);
          const [path, version] = request.result.key as [string, string];
          versions[path] = version;
          request.result.continue();
        };
        request.onerror = () => reject(request.error);
      });
    },
  };
}
