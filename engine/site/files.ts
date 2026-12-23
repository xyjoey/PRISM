// The site's text files, held in memory. Takes the place of node:fs, because the engine also runs in browsers.
let files: Record<string, string> = {};

export function setFiles(next: Record<string, string>) {
  files = next;
}

export function readFileSync(path: string): string {
  const key = path.replace(/^\/+/, '');
  if (Object.hasOwn(files, key)) return files[key];

  throw Object.assign(new Error(`ENOENT: no such file, ${key}`), { code: 'ENOENT' });
}

const fs = { readFileSync };
export default fs;
