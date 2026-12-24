import type { Asset, ProjectFiles } from './project.ts';

/** Changes whenever the file does. Only compared, never read. */
export type Versions = Record<string, string>;

export interface Snapshot {
  files: ProjectFiles;
  versions: Versions;
  /** Files that can be read but not changed, because they lie outside of the project */
  readOnly?: string[];
  /** Texts in an old encoding. The website cannot read them until they are written again. */
  legacy?: string[];
}

export interface Stored {
  version: string;
  /** Where a picture or other file can be seen from now on, if that has changed */
  asset?: Asset;
}

/** Where the files of a project are kept: in a folder on this computer, or in the browser. */
export interface Storage {
  /** Stays in this browser, so the user has to download the work to keep it. */
  inBrowser: boolean;
  open(): Promise<Snapshot>;
  read(path: string): Promise<string | Asset>;
  /** Writes one file. Without `expected`, the file must not exist yet. */
  write(path: string, content: string | Asset, expected?: string): Promise<Stored>;
  /** Gives a file in public/ another name in one go, so that it is never missing. `expected` belongs to the new name. */
  move(from: string, to: string, asset: Asset, expected?: string): Promise<Stored>;
  remove(path: string, expected: string): Promise<void>;
  versions(): Promise<Versions>;
  /** Copies everything into a folder next to it, and returns its name. A browser has no room for that. */
  keep?(): Promise<string>;
}

/** Somebody else changed the file since it was read, so nothing was written. */
export class OutdatedError extends Error {
  readonly path: string;

  constructor(path: string) {
    super(`${path} has changed`);
    this.path = path;
  }
}

/** The Builder has to be opened again, because its server has stopped or started anew. */
export class DisconnectedError extends Error {}
