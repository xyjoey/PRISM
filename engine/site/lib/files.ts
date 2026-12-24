// The text files of the site, held in memory, because the engine also runs in browsers
import { composeFiles } from './letters';

let files: Record<string, string> = {};

const results = new Map<string, unknown>();

export function setFiles(next: Record<string, string>) {
  files = composeFiles(next);
  results.clear();
}

/** Keeps the result of slow work, such as reading a long list of papers, until there are other files. */
export function remember<Result>(key: string, work: () => Result): Result {
  if (!results.has(key)) results.set(key, work());
  return results.get(key) as Result;
}

/** Paths of all files. */
export const listFiles = () => Object.keys(files);

/** Text of a file such as "content/config.toml", or undefined if the site has no such file. */
export function readFile(path: string): string | undefined {
  return Object.hasOwn(files, path) ? files[path] : undefined;
}
