import fs from 'node:fs';
import path from 'node:path';

const CONTENT_FOLDER = /^content(_[\w-]+)?$/;
const TEXT_FILE = /\.(toml|md|bib)$/;

export function listFiles(folder: string): string[] {
  if (!fs.existsSync(folder)) return [];

  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
}

export function contentFolders(root: string): string[] {
  return fs.readdirSync(root).filter((name) => CONTENT_FOLDER.test(name));
}

/** All text files in content/ and its translations, by path from the project folder. */
export function readContent(root: string): Record<string, string> {
  const files: Record<string, string> = {};

  for (const folder of contentFolders(root)) {
    for (const file of listFiles(path.join(root, folder))) {
      if (TEXT_FILE.test(file)) files[`${folder}/${file}`] = fs.readFileSync(path.join(root, folder, file), 'utf8');
    }
  }

  return files;
}
