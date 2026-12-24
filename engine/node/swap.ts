// Replaces files so that either all of them are new or none.
import fs from 'node:fs';
import path from 'node:path';
import { UserError } from './user-error.ts';

interface Swap {
  /** Project folder */
  root: string;
  /** Folder with the new files, on the same disk */
  next: string;
  /** Empty folder for what was there before */
  old: string;
  /** Files and folders that `next` has */
  replace: string[];
  remove: string[];
}

/** The files of before could not all be moved back, so the folder with them is still needed. */
export class HalfwayError extends UserError {}

export function swap({ root, next, old, replace, remove }: Swap) {
  const undo: Array<() => void> = [];
  const move = (from: string, to: string) => {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
    undo.unshift(() => fs.renameSync(to, from));
  };

  try {
    for (const name of [...replace, ...remove]) {
      if (fs.lstatSync(path.join(root, name), { throwIfNoEntry: false })) move(path.join(root, name), path.join(old, name));
    }
    for (const name of replace) move(path.join(next, name), path.join(root, name));
  } catch (error) {
    try {
      for (const step of undo) step();
    } catch {
      throw new HalfwayError(`The upgrade stopped halfway (${(error as Error).message}). The files that were there before are in ${old}. Move them back into ${root}, or ask for help.`, { cause: error });
    }
    throw new UserError(
      `Nothing was changed, because a file could not be replaced (${(error as Error).message}). Stop "npm run dev" and close other programs that use this folder. Then try again.`,
      { cause: error },
    );
  }
}
