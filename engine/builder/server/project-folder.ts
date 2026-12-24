// Reads and writes the user's files. Apart from content/, its translations and public/, only prism.json can be reached.
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { decodeText } from '../../bundle/encoding.ts';
import { MANIFEST } from '../../bundle/manifest.ts';
import { freeName } from '../../node/backup.ts';
import { contentFolders, isInside, listFiles } from '../../node/content.ts';
import { isText } from '../model/project.ts';

const PUBLIC_FILE = /^public\/.+$/;
// Control characters, names that Windows reserves, and signs that it does not allow
// eslint-disable-next-line no-control-regex
const BAD_NAME = /[\u0000-\u001f<>:"|?*\\]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

export class ForbiddenPath extends Error {}

/** The file for a path from the Builder. */
function locate(root: string, name: string): string {
  const parts = name.split('/');
  const isAllowed = isText(name) || PUBLIC_FILE.test(name);
  if (!isAllowed || parts.some((part) => part === '' || part.startsWith('.') || BAD_NAME.test(part))) throw new ForbiddenPath(name);

  return path.join(root, ...parts);
}

/** The user can link to other folders to publish what is there, but nothing is changed behind such a link. */
function leadsElsewhere(root: string, name: string): boolean {
  const file = path.join(root, name);
  const top = path.join(root, name.split('/')[0]);
  const realTop = fs.existsSync(top) ? fs.realpathSync(top) : top;
  let existing = file;
  while (!fs.existsSync(existing) && existing !== top) existing = path.dirname(existing);
  const real = fs.existsSync(existing) ? fs.realpathSync(existing) : existing;
  return real !== realTop && !isInside(realTop, real);
}

/** The file for a path that is to be changed. */
function locateOwn(root: string, name: string): string {
  const file = locate(root, name);
  if (leadsElsewhere(root, name)) throw new ForbiddenPath(name);
  return file;
}

function versionOf(name: string, file: string): string | undefined {
  const stats = fs.statSync(file, { throwIfNoEntry: false });
  if (!stats?.isFile()) return undefined;
  // Large files would take long to read every time
  if (!isText(name)) return `${stats.size}-${stats.mtimeMs}`;
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 24);
}

/** Paths of all files that the Builder works with. */
const listProject = (root: string) =>
  [MANIFEST, ...[...contentFolders(root), 'public'].flatMap((folder) => listFiles(path.join(root, folder)).map((file) => `${folder}/${file}`))]
    .filter((name) => isText(name) || (PUBLIC_FILE.test(name) && !name.split('/').some((part) => part.startsWith('.') || BAD_NAME.test(part))));

export function readVersions(root: string): Record<string, string> {
  return Object.fromEntries(listProject(root).flatMap((name) => {
    const version = versionOf(name, path.join(root, name));
    return version ? [[name, version]] : [];
  }));
}

export interface ProjectListing {
  texts: Record<string, string>;
  /** Sizes of the files in public/ */
  assets: Record<string, number>;
  versions: Record<string, string>;
  /** Files that can be read but not changed */
  readOnly: string[];
  /** Texts that are not stored as UTF-8, so the website cannot read them */
  legacy: string[];
}

export function readProject(root: string): ProjectListing {
  const versions = readVersions(root);
  const names = Object.keys(versions);
  const texts = names.filter(isText).map((name) => ({ name, ...readText(path.join(root, name)) }));
  return {
    texts: Object.fromEntries(texts.map(({ name, text }) => [name, text])),
    assets: Object.fromEntries(names.filter((name) => !isText(name)).map((name) => [name, fs.statSync(path.join(root, name)).size])),
    versions,
    readOnly: names.filter((name) => leadsElsewhere(root, name)),
    legacy: texts.filter(({ isUtf8 }) => !isUtf8).map(({ name }) => name),
  };
}

export function readOne(root: string, name: string): { file: string; version: string } | undefined {
  const file = locate(root, name);
  const version = versionOf(name, file);
  return version ? { file, version } : undefined;
}

const readText = (file: string) => decodeText(fs.readFileSync(file));

/** The content of a file, texts always as UTF-8. */
export const readContent = (name: string, file: string): string | Buffer => (isText(name) ? readText(file).text : fs.readFileSync(file));

/** A text in an old encoding could have been read in the wrong way, so it is kept when it is written as UTF-8. */
function keepOriginal(file: string) {
  for (let number = 1; ; number++) {
    try {
      return fs.copyFileSync(file, `${file}.old${number > 1 ? number : ''}`, fs.constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}

/** Writes the whole file or nothing. Returns the new version, or nothing if the file is not the expected one any more. */
export function writeOne(root: string, name: string, content: Uint8Array, expected: string | undefined): string | undefined {
  const file = locateOwn(root, name);
  if (versionOf(name, file) !== expected) return undefined;

  // Links stay links, and the file behind them changes
  const target = fs.existsSync(file) ? fs.realpathSync(file) : file;
  if (expected !== undefined && isText(name) && !readText(target).isUtf8) keepOriginal(target);
  const temporary = path.join(path.dirname(target), `.${path.basename(target)}.${randomUUID()}.tmp`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    fs.writeFileSync(temporary, content, { flush: true, mode: fs.statSync(target, { throwIfNoEntry: false })?.mode });
    fs.renameSync(temporary, target);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  return versionOf(name, file);
}

/** Whether two names lead to one file, as Photo.png and photo.png do on many disks */
function isOneFile(a: string, b: string): boolean {
  const [first, second] = [a, b].map((file) => fs.lstatSync(file, { bigint: true, throwIfNoEntry: false }));
  return first !== undefined && second !== undefined && first.ino === second.ino && first.dev === second.dev;
}

/** Gives a file another name in its folder. Returns the version, or nothing if another file has that name and is not the expected one. */
export function moveOne(root: string, from: string, to: string, expected: string | undefined): string | undefined {
  const [file, target] = [locateOwn(root, from), locateOwn(root, to)];
  if (!isOneFile(file, target) && versionOf(to, target) !== expected) return undefined;
  fs.renameSync(file, target);
  return versionOf(to, target);
}

/** Deletes a file and the folders that are empty without it. Returns false if it is not the expected one any more. */
export function removeOne(root: string, name: string, expected: string): boolean {
  const file = locateOwn(root, name);
  if (versionOf(name, file) !== expected) return false;

  fs.rmSync(file);
  const top = path.join(root, name.split('/')[0]);
  for (let folder = path.dirname(file); isInside(top, folder) && fs.readdirSync(folder).every((entry) => entry === '.DS_Store'); folder = path.dirname(folder)) {
    fs.rmSync(folder, { recursive: true });
  }
  // A translation without files is no translation
  if (name.startsWith('content_') && fs.existsSync(top) && !fs.lstatSync(top).isSymbolicLink() && listFiles(top).length === 0) fs.rmSync(top, { recursive: true });
  return true;
}

/** Copies all files into a folder of their own, before another website takes their place. Returns its name. */
export function keepAll(root: string): string {
  const folder = freeName(root, 'old-content');
  try {
    for (const name of [...contentFolders(root), 'public', MANIFEST]) {
      // What is behind a link can change, too. Nothing is there at the end of a broken one.
      if (fs.existsSync(path.join(root, name))) fs.cpSync(path.join(root, name), path.join(root, folder, name), { recursive: true, dereference: true, filter: fs.existsSync });
    }
  } catch (error) {
    fs.rmSync(path.join(root, folder), { recursive: true, force: true });
    throw error;
  }
  return folder;
}
