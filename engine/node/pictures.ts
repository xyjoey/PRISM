import fs from 'node:fs';
import path from 'node:path';
import { HEAD_BYTES, isPicture, readPicture, type Picture } from '../site/lib/pictures.ts';
import { listFiles } from './content.ts';

/** What was found in a file, with the state of the file at that time */
const known = new Map<string, { state: string; picture?: Picture }>();

function readFile(file: string, size: number): Picture | undefined {
  const bytes = Buffer.alloc(Math.min(size, HEAD_BYTES));
  const handle = fs.openSync(file, 'r');
  try {
    fs.readSync(handle, bytes, 0, bytes.length, 0);
  } finally {
    fs.closeSync(handle);
  }
  return readPicture(bytes) ?? (size > HEAD_BYTES ? readPicture(fs.readFileSync(file)) : undefined);
}

/** Sizes of the pictures in public/, by their paths there. Reads each file again only after it has changed. */
export function readPictures(root: string): Record<string, Picture> {
  const folder = path.join(root, 'public');

  return Object.fromEntries(listFiles(folder).filter(isPicture).flatMap((name) => {
    const file = path.join(folder, name);
    const stats = fs.statSync(file, { throwIfNoEntry: false });
    if (!stats) return [];
    const state = `${stats.size} ${stats.mtimeMs}`;
    if (known.get(file)?.state !== state) known.set(file, { state, picture: readFile(file, stats.size) });
    const { picture } = known.get(file)!;
    return picture ? [[name, picture]] : [];
  }));
}
