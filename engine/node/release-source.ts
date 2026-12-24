// Gets a version of PRISM from GitHub, or from a folder or zip file on this computer.
import fs from 'node:fs';
import path from 'node:path';
import { BundleError } from '../bundle/index.ts';
import { safePath } from '../bundle/names.ts';
import { listZip } from '../bundle/unzip.ts';
import { isRelevant, type Files } from '../upgrade/index.ts';
import { listFiles } from './content.ts';
import { UserError } from './user-error.ts';

export const REPOSITORY = 'https://github.com/xyjoey/PRISM';

const byHand = `You can also download the zip of a version from ${REPOSITORY}/releases and run: npm run upgrade -- --from PRISM.zip`;

async function ask(address: string, options?: RequestInit): Promise<Response> {
  try {
    return await fetch(address, { ...options, signal: AbortSignal.timeout(120_000) });
  } catch (error) {
    throw new UserError(`GitHub could not be reached, so nothing was changed. Check your internet connection and try again.\n${byHand}`, { cause: error });
  }
}

/** Number of the newest version, or undefined if there is none yet. */
export async function findLatest(repository = REPOSITORY): Promise<string | undefined> {
  // The address leads on to the one of the newest version, which works without a login
  const { headers } = await ask(`${repository}/releases/latest`, { redirect: 'manual' });
  return headers.get('location')?.match(/\/releases\/tag\/v?([^/]+)$/)?.[1];
}

export async function download(version: string, repository = REPOSITORY): Promise<Files> {
  const response = await ask(`${repository}/archive/refs/tags/v${version}.zip`);
  if (response.status === 404) throw new UserError(`There is no PRISM ${version}. All versions are listed at ${repository}/releases`);
  if (!response.ok) throw new UserError(`GitHub answered with the error ${response.status}, so nothing was changed. Try again later.\n${byHand}`);

  try {
    return await readZip(new Uint8Array(await response.arrayBuffer()));
  } catch (error) {
    if (error instanceof UserError) throw error;
    throw new UserError(`The download was cut off, so nothing was changed. Try again.\n${byHand}`, { cause: error });
  }
}

const CLI = 'engine/cli.mjs';
const notPrism = (place: string) => new UserError(`There is no PRISM 2 or newer in ${place}, so nothing was changed.`);

async function readZip(zip: Uint8Array, place = 'the downloaded file'): Promise<Files> {
  const entries = listZip(zip).flatMap((file) => {
    const name = safePath(file.path);
    return name && !file.isLink ? [{ name, file }] : [];
  });
  // GitHub puts everything into a folder such as PRISM-2.1.0/
  const top = entries.filter(({ name }) => name === CLI || name.endsWith(`/${CLI}`)).map(({ name }) => name.slice(0, -CLI.length)).sort((a, b) => a.length - b.length)[0];
  if (top === undefined) throw notPrism(place);

  const files: Files = {};
  for (const { name, file } of entries) {
    if (name.startsWith(top) && isRelevant(name.slice(top.length))) files[name.slice(top.length)] = await file.read();
  }
  return files;
}

const TOP_LEVEL = ['engine', 'docs', 'tests', '.github'];

/** The files of PRISM in a project folder. */
export function readFolder(folder: string): Files {
  const loose = fs.readdirSync(folder).filter((name) => fs.statSync(path.join(folder, name), { throwIfNoEntry: false })?.isFile());
  const deep = TOP_LEVEL.flatMap((name) => listFiles(path.join(folder, name)).map((file) => `${name}/${file}`));

  return Object.fromEntries([...loose, ...deep].filter(isRelevant).map((file) => [file, new Uint8Array(fs.readFileSync(path.join(folder, file)))]));
}

export async function readLocal(place: string): Promise<Files> {
  const stats = fs.statSync(place, { throwIfNoEntry: false });
  if (!stats) throw new UserError(`There is no file or folder ${place}`);
  if (stats.isDirectory()) {
    if (!fs.existsSync(path.join(place, CLI))) throw notPrism(place);
    return readFolder(place);
  }
  try {
    return await readZip(new Uint8Array(fs.readFileSync(place)), place);
  } catch (error) {
    throw error instanceof BundleError ? new UserError(error.message) : error;
  }
}
