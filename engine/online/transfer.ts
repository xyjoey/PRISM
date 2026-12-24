// Takes the website of the Builder out as a zip file, and back in. Failures are a BundleError with a note for the user.
import { BundleError, openBundle, packProject, type Manifest, type Note, type Opened, type Project } from '../bundle/index.ts';
import { manifestBytes, readManifest } from '../bundle/manifest.ts';
import { limit } from '../bundle/open.ts';
import { isContentText, withPlainNames } from '../bundle/project.ts';
import { writeZip } from '../bundle/zip.ts';
import type { Locale } from '../migrate/findings.ts';
import type { PackRequest, PackResult, Packed } from './pack.worker.ts';

/** The files as the Builder keeps them */
export interface StoredFiles {
  texts: Record<string, string>;
  assets: Record<string, { size: number; url?: string; blob?: Blob }>;
  /** The text of prism.json, if they were opened from a website */
  manifest?: string;
}

export interface OpenedFiles {
  files: StoredFiles;
  /** What was found, and what the user should know */
  notes: Note[];
  /** What became of a website from PRISM 1 */
  moved?: Moved;
}

export interface Moved {
  /** The report as Markdown */
  report: Record<Locale, string>;
  /** The report as files, with the old code that it names */
  saveReport: () => void;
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

function toStored({ files, binaries }: Project, manifest?: Manifest): StoredFiles {
  const assets = Object.fromEntries(Object.entries(binaries).map(([path, bytes]) => [path, { size: bytes.length, blob: new Blob([bytes as BlobPart], { type: typeOf(path) }) }]));
  return { texts: files, assets, ...(manifest?.site && { manifest: new TextDecoder().decode(manifestBytes(manifest)) }) };
}

/** The website that these files were opened from. It is surely online, which nobody knows about the last download. */
export function onlineOf({ manifest = '' }: Pick<StoredFiles, 'manifest'>): Manifest | undefined {
  try {
    const online = readManifest(manifest);
    return online?.site && online;
  } catch {
    // In a folder, it can come from a newer PRISM
    return undefined;
  }
}

async function moveRepository(repository: NonNullable<Opened['repository']>): Promise<{ project: Project; moved: Moved }> {
  // Large, and few people need it
  const { describeReport, isMade, migrate } = await import('../migrate/index.ts').catch((cause) => {
    throw new BundleError('engine-missing', undefined, { cause });
  });
  const list = [...repository].filter(([path]) => !isMade(path));
  limit(list.map(([, file]) => file));
  const { files, publicFiles, report } = migrate(Object.fromEntries(await Promise.all(list.map(async ([path, file]) => [path, await file.read()] as const))));

  const [own, oldCode] = [true, false].map((isOwn) => Object.entries(files).filter(([path]) => isContentText(path) === isOwn));
  const project = withPlainNames({ files: Object.fromEntries(own), binaries: Object.fromEntries(Object.entries(publicFiles).map(([path, bytes]) => [`public/${path}`, bytes])) });
  const texts = { en: describeReport(report, 'en'), zh: describeReport(report, 'zh') };
  const encoder = new TextEncoder();
  const saveReport = () => save('migration-report.zip', writeZip(Object.fromEntries([['MIGRATION.md', texts.en], ['MIGRATION_cn.md', texts.zh], ...oldCode].map(([path, text]) => [path, encoder.encode(text)]))));

  return { project, moved: { report: texts, saveReport } };
}

export async function openZip(zip: Blob): Promise<OpenedFiles> {
  const { found, project, manifest, notes, repository } = await openBundle(new Uint8Array(await zip.arrayBuffer()));
  if (!repository) return { files: toStored(project, manifest), notes: [found, ...notes] };

  const { project: next, moved } = await moveRepository(repository);
  return { files: toStored(next), notes, moved };
}

/** The finished website, or only what is different from the one that is online. */
export async function packWebsite(files: StoredFiles, options: Pick<PackRequest, 'online' | 'inParts'> = {}): Promise<Packed> {
  const request: PackRequest = { project: await toProject(files), ...options, page: document.baseURI };
  // Only now, because nobody would hear before that it could not start
  const worker = new Worker(new URL('./pack.worker.ts', import.meta.url), { type: 'module' });
  try {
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

/** Everything that is needed to go on working, with drafts. An update is still possible after it was opened again. */
export async function downloadProject(files: StoredFiles): Promise<void> {
  save('my-project.zip', packProject(await toProject(files), onlineOf(files)));
}

export async function downloadWebsite(files: StoredFiles, inParts = false): Promise<Omit<Packed, 'zip'>> {
  const { zip, ...about } = await packWebsite(files, { inParts });
  save(inParts ? 'my-website-in-parts.zip' : 'my-website.zip', zip);
  return about;
}

export async function downloadUpdate(files: StoredFiles): Promise<Note[]> {
  const { zip, notes } = await packWebsite(files, { online: onlineOf(files) });
  save('my-update.zip', zip);
  return notes;
}
