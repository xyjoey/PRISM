import fs from 'node:fs';
import path from 'node:path';
import { decodeText } from '../bundle/encoding.ts';
import { isContentText } from '../bundle/project.ts';

const CONTENT_FOLDER = /^content(_[\w-]+)?$/;

/** Paths of all files below a folder, links followed. */
export function listFiles(folder: string): string[] {
  if (!fs.existsSync(folder)) return [];

  return fs.readdirSync(folder).flatMap((name) => {
    const stats = fs.statSync(path.join(folder, name), { throwIfNoEntry: false });
    if (!stats || name === '.DS_Store') return [];

    return stats.isDirectory() ? listFiles(path.join(folder, name)).map((file) => `${name}/${file}`) : [name];
  });
}

export function isInside(folder: string, file: string): boolean {
  const relative = path.relative(folder, file);

  return relative !== '' && relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
}

/** Whether the website changes when this file changes. */
export function isUserFile(root: string, file: string): boolean {
  const [folder] = path.relative(root, file).split(path.sep);

  return folder === 'public' || folder === 'custom' || CONTENT_FOLDER.test(folder);
}

export function contentFolders(root: string): string[] {
  return fs.readdirSync(root).filter((name) => CONTENT_FOLDER.test(name));
}

/** All text files in content/ and its translations, by path from the project folder. */
export function readContent(root: string): Record<string, string> {
  const files: Record<string, string> = {};

  for (const folder of contentFolders(root)) {
    for (const file of listFiles(path.join(root, folder)).map((name) => `${folder}/${name}`)) {
      if (isContentText(file)) files[file] = decodeText(fs.readFileSync(path.join(root, file))).text;
    }
  }

  return files;
}
