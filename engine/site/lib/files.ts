// The text files of the site, held in memory, because the engine also runs in browsers
import { composeFiles } from './letters';

let files: Record<string, string> = {};

export function setFiles(next: Record<string, string>) {
  files = composeFiles(next);
}

/** Text of a file such as "content/config.toml", or undefined if the site has no such file. */
export function readFile(path: string): string | undefined {
  return Object.hasOwn(files, path) ? files[path] : undefined;
}
