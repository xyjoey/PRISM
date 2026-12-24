import { isText, toFiles, type Asset } from './project.ts';
import { DisconnectedError, OutdatedError, type Storage, type Versions } from './storage.ts';

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export interface ServerStorage extends Storage {
  /** Goes on with the server after it was started anew. */
  setKey(key: string): void;
}

/** The files of a project folder, through the server of "npm run builder". */
export function serverStorage(firstKey: string, origin = ''): ServerStorage {
  let key = firstKey;
  let filesAddress = '';
  /** Pictures and other files that are no longer in the folder, by the address that they had, because undo brings them back */
  const gone = new Map<string, Blob>();

  const ask = async (address: string, init: RequestInit = {}, path = ''): Promise<Response> => {
    let response: Response;
    try {
      response = await fetch(`${origin}/api/${address}`, { ...init, headers: { ...init.headers, authorization: `Bearer ${key}` } });
    } catch {
      throw new DisconnectedError();
    }
    // Between the browser and a server that has stopped, there can be a proxy that answers
    if ([401, 502, 503, 504].includes(response.status)) throw new DisconnectedError();
    if (response.status === 412 || (response.status === 404 && path)) throw new OutdatedError(path);
    if (!response.ok) throw new Error(`${response.status} ${address}`);
    return response;
  };

  // The version is part of the address, so that a changed picture is loaded again
  const assetFrom = (path: string, size: number, version: string): Asset => ({ size, url: `${origin}${filesAddress}${encodePath(path.slice('public/'.length))}?v=${encodeURIComponent(version)}` });

  /** Holds on to what is in a file before something else takes its place. */
  const keepOld = async (path: string) => {
    if (isText(path)) return;
    const response = await ask(`files/${encodePath(path)}`, {}, path);
    gone.set(assetFrom(path, 0, response.headers.get('etag') ?? '').url!, await response.blob());
  };

  return {
    inBrowser: false,
    setKey: (next) => void (key = next),

    async open() {
      const project = await (await ask('project')).json();
      filesAddress = project.filesAddress;
      const versions: Versions = project.versions;
      const assets = Object.entries(project.assets as Record<string, number>).map(([path, size]) => [path, assetFrom(path, size, versions[path])]);
      return { files: toFiles({ ...project.texts, ...Object.fromEntries(assets) }), versions, readOnly: project.readOnly, legacy: project.legacy };
    },

    async read(path) {
      const response = await ask(`files/${encodePath(path)}`);
      if (isText(path)) return response.text();
      return assetFrom(path, (await response.blob()).size, response.headers.get('etag') ?? '');
    },

    async write(path, content, expected) {
      const body = typeof content === 'string' ? content : content.blob ?? gone.get(content.url!);
      if (body === undefined) throw new Error(`${path} is gone`);
      if (expected) await keepOld(path);
      const response = await ask(`files/${encodePath(path)}`, { method: 'PUT', body, headers: expected ? { 'if-match': expected } : {} }, path);
      const { version } = await response.json();
      return { version, ...(typeof content !== 'string' && !content.blob && { asset: assetFrom(path, content.size, version) }) };
    },

    async move(from, to, asset, expected) {
      if (expected) await keepOld(to);
      const response = await ask(`files/${encodePath(from)}`, { method: 'MOVE', headers: { destination: encodePath(to), ...(expected && { 'if-match': expected }) } }, to);
      const { version } = await response.json();
      return { version, ...(!asset.blob && { asset: assetFrom(to, asset.size, version) }) };
    },

    async remove(path, expected) {
      await keepOld(path);
      await ask(`files/${encodePath(path)}`, { method: 'DELETE', headers: { 'if-match': expected } }, path);
    },

    async versions() {
      return (await ask('versions')).json();
    },

    keep: async () => (await (await ask('keep', { method: 'POST' })).json()).folder,
  };
}
