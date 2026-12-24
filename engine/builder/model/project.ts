import { MANIFEST } from '../../bundle/manifest.ts';
import { isContentText } from '../../bundle/project.ts';

/** A picture, PDF or other file in public/. It has an address if it is stored already, or its data if it was just added. */
export interface Asset {
  size: number;
  url?: string;
  blob?: Blob;
}

/** All files of a website, by path from the project folder. They are never changed, only replaced by a new object. */
export interface ProjectFiles {
  /** What is written in content/ and its translations */
  texts: Record<string, string>;
  /** Files in public/ */
  assets: Record<string, Asset>;
  /** The text of prism.json. It describes the website that this one was opened from, and so tells what has changed since then. */
  manifest?: string;
}

export type FileContent = string | Asset;

/** Files that were rewritten leave their old text in a copy that ends with .bak. */
export const isText = (path: string) => path === MANIFEST || isContentText(path.replace(/\.bak$/, ''));

export function toFiles({ [MANIFEST]: manifest, ...others }: Record<string, FileContent>): ProjectFiles {
  const [texts, assets] = [true, false].map((wanted) => Object.fromEntries(Object.entries(others).filter(([, content]) => (typeof content === 'string') === wanted)));
  return { texts, assets, ...(typeof manifest === 'string' && { manifest }) } as ProjectFiles;
}

export function getFile(files: ProjectFiles, path: string): FileContent | undefined {
  if (path === MANIFEST) return files.manifest;
  const folder: Record<string, FileContent> = isText(path) ? files.texts : files.assets;
  return Object.hasOwn(folder, path) ? folder[path] : undefined;
}

/** The project with one file added, replaced, or removed if there is no content. */
export function withFile(files: ProjectFiles, path: string, content: FileContent | undefined): ProjectFiles {
  if (path === MANIFEST) return { ...files, manifest: content as string | undefined };
  const change = <Content>(folder: Record<string, Content>, next: Content | undefined) => {
    const copy = { ...folder };
    if (next === undefined) delete copy[path];
    else copy[path] = next;
    return copy;
  };

  return isText(path)
    ? { ...files, texts: change(files.texts, content as string | undefined) }
    : { ...files, assets: change(files.assets, content as Asset | undefined) };
}

/** Name of a text without its content folder. All languages of a text have the same one. */
export const nameIn = (path: string) => path.slice(path.indexOf('/') + 1);

/** The text with another name in the content folder of this one */
export const beside = (path: string, name: string) => path.slice(0, path.indexOf('/') + 1) + name;

export const withoutFiles = (files: ProjectFiles, paths: string[]) => paths.reduce((all, path) => withFile(all, path, undefined), files);

/** Paths that differ. New files come first and removed ones last, so that a half-saved project has no missing pages. */
export function changedPaths(before: ProjectFiles, after: ProjectFiles): string[] {
  if (before === after) return [];
  const paths = [...[before.texts, after.texts, before.assets, after.assets].flatMap(Object.keys), MANIFEST];
  const changed = [...new Set(paths)].filter((path) => getFile(before, path) !== getFile(after, path));
  const rank = (path: string) => (getFile(before, path) === undefined ? 0 : getFile(after, path) === undefined ? 2 : 1);

  return changed.sort((a, b) => rank(a) - rank(b));
}

/** Names that Windows keeps for its devices, with any ending */
export const isDeviceName = (name: string) => /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name);

const everyPart = (path: string, test: (name: string) => boolean) => path.split('/').every(test);

/** Whether the local Builder works with a file. It leaves hidden files alone. */
// eslint-disable-next-line no-control-regex
export const isBuilderFile = (path: string) => (isText(path) || path.startsWith('public/')) && everyPart(path, (name) => !/^\.|^$|[\u0000-\u001f\\]/.test(name));

/** Whether a file can have the path on Windows, too */
export const isPortable = (path: string) => everyPart(path, (name) => !/[<>:"|?*]|[. ]$/.test(name) && !isDeviceName(name));

/** The name of a new file without its ending, but not one of a device: "aux" becomes "aux-2". */
export const toFileStem = (name: string) => (isDeviceName(name) ? name.replace(/^[^.]+/, '$&-2') : name);

/** The first of the wanted names that is free, also on disks that see no difference between capital and small letters */
export function freeName(names: string[], wanted: (number: number) => string): string {
  const taken = new Set(names.map((name) => name.toLowerCase()));
  for (let number = 1; ; number++) if (!taken.has(wanted(number).toLowerCase())) return wanted(number);
}

/** A path in public/ that no other file has. A folder that is there with other capital letters keeps them. */
export function freePath(files: ProjectFiles, folder: string, name: string): string {
  const paths = Object.keys(files.assets);
  const same = paths.filter((path) => path.toLowerCase().startsWith(`${folder.toLowerCase()}/`)).map((path) => path.slice(0, folder.length));
  const place = same.includes(folder) ? folder : same[0] ?? folder;
  const [, stem, ending] = name.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}._-]+/gu, '-').match(/^(.*?)((?:\.[a-z0-9]+)?)$/u)!;
  const base = toFileStem(stem.replace(/^[-.]+|[-.]+$/g, '') || 'file');
  return freeName(paths, (number) => `${place}/${base}${number > 1 ? `-${number}` : ''}${ending}`);
}
