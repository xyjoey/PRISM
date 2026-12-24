// For the makers of PRISM: node engine/node/release.ts 2.1.0
// Writes the version into all places, and the list by which an upgrade knows PRISM's own files. Commit and tag the result.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileId, isFromPrism, KNOWN, shortId, type Known } from '../upgrade/files.ts';
import { LOCK, PACKAGE } from '../upgrade/plan.ts';

const VERSION_FILE = 'engine/version.ts';

/** Puts the version into the files, and lists everything that the history of the repository knows. */
export async function prepareRelease(root: string, version: string) {
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
  const write = (file: string, text: string) => fs.writeFileSync(path.join(root, file), text);

  if (git('status', '--porcelain')) throw new Error('Commit all changes first, because the list of files is made from the history.');

  write(VERSION_FILE, read(VERSION_FILE).replace(/'[^']*'/, `'${version}'`));
  for (const file of [PACKAGE, LOCK]) {
    const data = JSON.parse(read(file));
    data.version = version;
    if (data.packages) data.packages[''].version = version;
    write(file, `${JSON.stringify(data, null, 2)}\n`);
  }

  const files: Record<string, Set<string>> = {};
  const packageFiles = [read(PACKAGE)];
  const add = (file: string, id: string) => (files[file] ??= new Set()).add(shortId(id));

  // One line for each change: ":100644 100644 <old id> <new id> M<tab>engine/cli.mjs"
  for (const line of git('-c', 'core.quotePath=false', 'log', '--raw', '--no-abbrev', '--no-renames', '-m', '--format=', 'HEAD').split('\n')) {
    const [, id, file] = line.match(/^:\d+ \d+ [\da-f]+ ([\da-f]+) [AMT]\t(.+)$/) ?? [];
    if (file === PACKAGE) packageFiles.push(git('cat-file', 'blob', id));
    else if (file === LOCK || (file && isFromPrism(file) && file !== KNOWN)) add(file, id);
  }
  for (const file of git('-c', 'core.quotePath=false', 'ls-files').split('\n')) {
    if ((file === LOCK || isFromPrism(file)) && file !== KNOWN) add(file, await fileId(fs.readFileSync(path.join(root, file))));
  }

  const collect = (fields: string[]) => {
    const all: Record<string, Set<string>> = {};
    for (const text of packageFiles) {
      const data = JSON.parse(text);
      for (const field of fields) for (const [name, value] of Object.entries<string>(data[field] ?? {})) (all[name] ??= new Set()).add(value);
    }
    return toLists(all);
  };
  const known: Known = { version, files: toLists(files), scripts: collect(['scripts']), dependencies: collect(['dependencies', 'devDependencies']) };
  write(KNOWN, print(known));
}

const toLists = (sets: Record<string, Set<string>>) => Object.fromEntries(Object.entries(sets).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, values]) => [name, [...values]]));

/** One line for each file, so that git shows what a release has added. */
function print({ version, ...tables }: Known): string {
  const parts = Object.entries(tables).map(([name, table]) => `  "${name}": {\n${Object.entries(table).map(([key, values]) => `    ${JSON.stringify(key)}: ${JSON.stringify(values)}`).join(',\n')}\n  }`);
  return `{\n  "version": ${JSON.stringify(version)},\n${parts.join(',\n')}\n}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const version = process.argv[2]?.replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version ?? '')) {
    console.error('Say which version this is, for example: node engine/node/release.ts 2.1.0');
    process.exit(1);
  }
  try {
    await prepareRelease(path.resolve(import.meta.dirname, '../..'), version);
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
  console.log(`This is PRISM ${version}. Write its changes into CHANGELOG.md, commit everything and tag the commit as v${version}.`);
}
