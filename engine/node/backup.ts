// A way back for everybody who upgrades: git, or a zip file.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Zip, ZipDeflate } from 'fflate';
import { listFiles } from './content.ts';

const git = (root: string, ...args: string[]) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });

/** Files with changes that git has not saved, or undefined if git does not look after this folder. */
export function unsavedFiles(root: string): string[] | undefined {
  // Also undefined where git is missing, as for people who use GitHub Desktop, and for a copy inside of another repository
  if (git(root, 'ls-files', '--error-unmatch', 'engine/cli.mjs').status !== 0) return undefined;

  return git(root, '-c', 'core.quotePath=false', 'status', '--porcelain', '--', '.').stdout.split('\n').filter(Boolean).map((line) => line.slice(3));
}

const NOT_NEEDED = /^(node_modules|\.git|\.prism|out|before-upgrade-.*\.zip)$/;

/** Files and folders at the top of the project, without those that are made again and again. */
export const listTop = (root: string): Array<{ name: string; isFolder: boolean }> => fs.readdirSync(root).flatMap((name) => {
  // Nothing is there at the end of a broken link
  const stats = NOT_NEEDED.test(name) ? undefined : fs.statSync(path.join(root, name), { throwIfNoEntry: false });
  return stats ? [{ name, isFolder: stats.isDirectory() }] : [];
});

/** A name that is not taken yet, such as "my-changes-2". */
export function freeName(root: string, name: string, ending = ''): string {
  let free = name + ending;
  for (let number = 2; fs.existsSync(path.join(root, free)); number++) free = `${name}-${number}${ending}`;
  return free;
}

/** Writes the whole project into a zip file, one file after the other, and returns its name. */
export function writeBackup(root: string, version: string): string {
  const name = freeName(root, `before-upgrade-${version}`, '.zip');
  const paths = listTop(root).flatMap(({ name: top, isFolder }) => (isFolder ? listFiles(path.join(root, top)).map((file) => `${top}/${file}`) : [top]));
  const target = fs.openSync(path.join(root, name), 'w');
  try {
    const zip = new Zip((error, chunk) => {
      if (error) throw error;
      fs.writeSync(target, chunk);
    });
    for (const file of paths) {
      // Files that seem to come from DOS, as they do without this, get wrong names from unzip on a Mac
      const unix = { os: 3, attrs: fs.statSync(path.join(root, file)).mode << 16 };
      const entry = Object.assign(new ZipDeflate(file, { level: 6 }), unix);
      zip.add(entry);
      entry.push(new Uint8Array(fs.readFileSync(path.join(root, file))), true);
    }
    zip.end();
    fs.closeSync(target);
  } catch (error) {
    fs.closeSync(target);
    // Half a backup would look like a good one
    fs.rmSync(path.join(root, name));
    throw error;
  }
  return name;
}
