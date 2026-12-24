// Compares the project with another version of PRISM and decides what happens to each file. Changes nothing itself.
import { ENGINE, fileId, isAlwaysReplaced, isFromPrism, KNOWN, knownBy, type Files } from './files.ts';
import { mergeLock, mergePackage, type PackageFile } from './package-file.ts';

export const PACKAGE = 'package.json';
export const LOCK = 'package-lock.json';

/** Whether an upgrade reads this file. */
export const isRelevant = (path: string) => isFromPrism(path) || path === PACKAGE || path === LOCK;

export interface Plan {
  from: string;
  to: string;
  /** All files that are new or different, with the whole folder engine/ */
  write: Files;
  /** Files outside of engine/ that the new version does without */
  remove: string[];
  /** Files in engine/ and docs/ that the owner has changed, and that need another place because the new version replaces them. */
  changed: string[];
  /** Other files that both the owner and PRISM have changed. Those of the owner stay. */
  kept: string[];
  keptScripts: string[];
  replacedPackages: string[];
  needsInstall: boolean;
}

interface Options {
  /** Version of the engine that is in the project */
  installed: string;
  /** Text of all components of the owner, to see which packages they use */
  ownCode: string;
}

const readJson = (bytes: Uint8Array | undefined) => (bytes ? JSON.parse(new TextDecoder().decode(bytes)) : undefined);
const writeJson = (value: unknown) => new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`);

export async function planUpgrade(mine: Files, next: Files, { installed, ownCode }: Options): Promise<Plan> {
  const known = knownBy(mine, next);
  const { files: knew } = knownBy(mine);
  const folders = new Set(Object.keys(mine).map((path) => path.split('/')[0]));
  const has = (files: object, path: string) => Object.hasOwn(files, path);

  const isSame = async (path: string) => has(mine, path) && has(next, path) && (await fileId(mine[path])) === (await fileId(next[path]));
  const isUntouched = async (path: string) => (has(known.files, path) && known.files[path].includes(await fileId(mine[path]))) || (await isSame(path));

  const write: Files = {};
  const remove: string[] = [];
  const changed: string[] = [];
  const kept: string[] = [];

  for (const path of Object.keys(next).filter(isFromPrism)) {
    // Whoever has deleted the tests or a workflow does not want them back
    const isWanted = has(mine, path) || (!has(knew, path) && (!path.includes('/') || folders.has(path.split('/')[0])));
    if (path.startsWith(ENGINE) || (isWanted && !(await isSame(path)))) write[path] = next[path];
  }
  for (const path of Object.keys(mine).filter(isFromPrism).sort()) {
    if (path === KNOWN || (await isUntouched(path))) {
      if (!has(next, path) && !path.startsWith(ENGINE)) remove.push(path);
    } else if (path.startsWith(ENGINE) || (isAlwaysReplaced(path) && has(next, path))) {
      changed.push(path);
    } else if (has(next, path)) {
      delete write[path];
      if (!(knew[path] ?? []).includes(await fileId(next[path]))) kept.push(path);
    }
  }

  const [mineFile, nextFile]: PackageFile[] = [mine, next].map((files) => readJson(files[PACKAGE]));
  const isUsed = (name: string) => [`'${name}`, `"${name}`].some((start) => [`'`, `"`, '/'].some((end) => ownCode.includes(start + end)));
  const { file, keptScripts, replacedPackages } = mergePackage(mineFile, nextFile, { installed, known, isUsed });
  const { lock, needsInstall } = mergeLock(
    file,
    { file: mineFile, lock: readJson(mine[LOCK]), isUntouched: has(mine, LOCK) && (await isUntouched(LOCK)) },
    { file: nextFile, lock: readJson(next[LOCK]) },
  );
  write[PACKAGE] = writeJson(file);
  write[LOCK] = writeJson(lock);

  return { from: installed, to: nextFile.version!, write, remove, changed, kept, keptScripts, replacedPackages, needsInstall };
}
