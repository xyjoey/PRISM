// package.json belongs to both: PRISM needs its commands and packages in it, and the owner can add others.
import type { Known } from './files.ts';

type Table = Record<string, string>;

export interface PackageFile extends Record<string, unknown> {
  version?: string;
  scripts?: Table;
  dependencies?: Table;
  devDependencies?: Table;
  overrides?: Record<string, unknown>;
}

interface Options {
  installed: string;
  known: Pick<Known, 'scripts' | 'dependencies'>;
  /** Whether the owner's own components import this package */
  isUsed: (name: string) => boolean;
}

export interface MergedPackage {
  file: PackageFile;
  /** Commands that the owner has changed. They stay. */
  keptScripts: string[];
  /** Packages that the owner had set to another version than PRISM */
  replacedPackages: string[];
}

const knows = (list: Record<string, string[]>, name: string, value?: string) => Object.hasOwn(list, name) && (value === undefined || list[name].includes(value));
const sorted = (table: Table): Table => Object.fromEntries(Object.entries(table).sort(([a], [b]) => (a < b ? -1 : 1)));

export function mergePackage(mine: PackageFile, next: PackageFile, { installed, known, isUsed }: Options): MergedPackage {
  const scripts: Table = { ...next.scripts };
  const keptScripts: string[] = [];
  for (const [name, command] of Object.entries(mine.scripts ?? {})) {
    if (command === scripts[name] || knows(known.scripts, name, command)) continue;
    if (name in scripts) keptScripts.push(name);
    scripts[name] = command;
  }

  const needed = { ...next.dependencies, ...next.devDependencies };
  const replacedPackages: string[] = [];
  const mergePackages = (field: 'dependencies' | 'devDependencies'): Table => {
    const own = Object.entries(mine[field] ?? {}).filter(([name, range]) => {
      if (name in needed) {
        if (range !== needed[name] && !knows(known.dependencies, name, range)) replacedPackages.push(name);
        return false;
      }
      return !knows(known.dependencies, name) || isUsed(name);
    });
    return sorted({ ...next[field], ...Object.fromEntries(own) });
  };

  const { version, type, engines } = next;
  const file = {
    ...mine,
    // People can count the versions of their own website here
    ...(mine.version === installed && { version }),
    type,
    scripts,
    dependencies: mergePackages('dependencies'),
    devDependencies: mergePackages('devDependencies'),
    // The lock file of PRISM fits only together with them
    ...((mine.overrides ?? next.overrides) && { overrides: { ...mine.overrides, ...next.overrides } }),
    engines,
  };
  return { file, keptScripts, replacedPackages };
}

interface LockFile extends Record<string, unknown> {
  packages: Record<string, Record<string, unknown>>;
}

const ROOT_FIELDS = ['name', 'version', 'dependencies', 'devDependencies', 'engines'];

/** package-lock.json repeats a part of package.json. */
export function withRoot(lock: LockFile, file: PackageFile): LockFile {
  const { name, version } = file;
  const root = { ...lock.packages[''], ...Object.fromEntries(ROOT_FIELDS.filter((field) => file[field] !== undefined).map((field) => [field, file[field]])) };
  return { ...lock, ...(name !== undefined && { name }), ...(version !== undefined && { version }), packages: { ...lock.packages, '': root } };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const packagesOf = ({ packages }: LockFile) => Object.entries(packages).filter(([place]) => place !== '').sort(([a], [b]) => (a < b ? -1 : 1));
const listOf = ({ dependencies = {}, devDependencies = {} }: PackageFile) => [sorted(dependencies), sorted(devDependencies)];

/** The lock file for the merged package.json, and whether npm has to install something. */
export function mergeLock(merged: PackageFile, mine: { file: PackageFile; lock?: LockFile; isUntouched: boolean }, next: { file: PackageFile; lock: LockFile }): { lock: LockFile; needsInstall: boolean } {
  const hasOwnPackages = !same(listOf(merged), listOf(next.file));
  // Lists the owner's packages too, which the one of PRISM does not
  if (mine.lock && !mine.isUntouched && same(listOf(merged), listOf(mine.file))) return { lock: withRoot(mine.lock, merged), needsInstall: false };

  const lock = withRoot(next.lock, merged);
  return { lock, needsInstall: hasOwnPackages || !mine.lock || !same(packagesOf(lock), packagesOf(mine.lock)) };
}
