// Takes the website of the Builder out as a zip file, and back in. Failures are a BundleError with a note for the user.
import { BundleError, openBundle, packProject, type Manifest, type Note, type Project } from '../bundle/index.ts';
import { isContentText } from '../bundle/project.ts';
import type { PackRequest, PackResult, Packed } from './pack.worker.ts';

/** The files as the Builder keeps them */
export interface StoredFiles {
  texts: Record<string, string>;
  assets: Record<string, { size: number; url?: string; blob?: Blob }>;
}

export interface OpenedFiles {
  files: StoredFiles;
  /** The website in the zip file. Keep it for downloadUpdate(). */
  online?: Manifest;
  /** What was found, and what the user should know */
  notes: Note[];
}

/** Browsers recognise all other pictures without help. */
const types: Record<string, string> = { svg: 'image/svg+xml', pdf: 'application/pdf' };
const typeOf = (path: string) => types[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? '';

async function readAsset({ blob, url }: StoredFiles['assets'][string]): Promise<Uint8Array> {
  const source = blob ?? (await fetch(url!));
  if (source instanceof Response && !source.ok) throw new Error(`${url} cannot be read`);
  return new Uint8Array(await source.arrayBuffer());
}

async function toProject({ texts, assets }: StoredFiles): Promise<Project> {
  const encoder = new TextEncoder();
  const [own, others] = [true, false].map((isOwn) => Object.entries(texts).filter(([path]) => isContentText(path) === isOwn));
  const binaries = await Promise.all(Object.entries(assets).map(async ([path, asset]) => [path, await readAsset(asset)] as const));

  return { files: Object.fromEntries(own), binaries: Object.fromEntries([...others.map(([path, text]) => [path, encoder.encode(text)] as const), ...binaries]) };
}

function save(name: string, zip: Uint8Array) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' })), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export async function openZip(zip: Blob): Promise<OpenedFiles> {
  const { found, project, manifest, notes } = await openBundle(new Uint8Array(await zip.arrayBuffer()));
  const assets = Object.fromEntries(Object.entries(project.binaries).map(([path, bytes]) => [path, { size: bytes.length, blob: new Blob([bytes as BlobPart], { type: typeOf(path) }) }]));

  return { files: { texts: project.files, assets }, online: manifest, notes: [found, ...notes] };
}

/** The finished website, or only what is different from the one that is online. */
export async function packWebsite(files: StoredFiles, options: Pick<PackRequest, 'online' | 'inParts'> = {}): Promise<Packed> {
  const worker = new Worker(new URL('./pack.worker.ts', import.meta.url), { type: 'module' });
  try {
    const request: PackRequest = { project: await toProject(files), ...options, page: document.baseURI };
    const result = await new Promise<PackResult>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<PackResult>) => resolve(data);
      worker.onerror = ({ message }) => reject(message ? new Error(message) : new BundleError('engine-missing'));
      worker.postMessage(request);
    });
    if ('error' in result) throw new BundleError(result.error.code, result.error.params);
    return result;
  } finally {
    worker.terminate();
  }
}

/** Everything that is needed to go on working, with drafts. `online` lets the user make an update after opening it again. */
export async function downloadProject(files: StoredFiles, online?: Manifest): Promise<void> {
  save('my-project.zip', packProject(await toProject(files), online));
}

export async function downloadWebsite(files: StoredFiles, inParts = false): Promise<Omit<Packed, 'zip'>> {
  const { zip, ...about } = await packWebsite(files, { inParts });
  save(inParts ? 'my-website-in-parts.zip' : 'my-website.zip', zip);
  return about;
}

export async function downloadUpdate(files: StoredFiles, online: Manifest): Promise<Note[]> {
  const { zip, notes } = await packWebsite(files, { online });
  save('my-update.zip', zip);
  return notes;
}
