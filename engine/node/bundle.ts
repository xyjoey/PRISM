// Websites as zip files, for the command line.
import fs from 'node:fs';
import path from 'node:path';
import { BundleError, describeNote, openBundle, openFolder, packSite, packUpdate, type Note, type Opened, type PackOptions, type Project } from '../bundle/index.ts';
import { MANIFEST, manifestBytes, SOURCE } from '../bundle/manifest.ts';
import { decodeText } from '../bundle/encoding.ts';
import { isContentText } from '../bundle/project.ts';
import { notesAbout } from '../bundle/notes.ts';
import { listZip } from '../bundle/unzip.ts';
import { freeName } from './backup.ts';
import type { Engine } from './build.ts';
import { contentFolders, isInside, listFiles } from './content.ts';
import { UserError } from './user-error.ts';

const userFolders = (root: string) => [...contentFolders(root), 'public', 'custom'].filter((folder) => fs.existsSync(path.join(root, folder)));

export function readProject(root: string): Project {
  const paths = userFolders(root).flatMap((folder) => listFiles(path.join(root, folder)).map((file) => `${folder}/${file}`));
  const read = (file: string) => fs.readFileSync(path.join(root, file));

  return {
    files: Object.fromEntries(paths.filter(isContentText).map((file) => [file, decodeText(read(file)).text])),
    binaries: Object.fromEntries(paths.filter((file) => !isContentText(file)).map((file) => [file, read(file)])),
  };
}

const printNotes = (notes: Note[]) => notes.forEach((note) => console.log(describeNote(note, 'en')));

/** Opens a zip or an unpacked one. */
async function openPath(place: string): Promise<Opened> {
  const stats = fs.statSync(place, { throwIfNoEntry: false });
  if (!stats) throw new UserError(`There is no file or folder ${place}`);
  try {
    if (!stats.isDirectory()) return await openBundle(fs.readFileSync(place));

    return await openFolder(listFiles(place).map((file) => {
      const full = path.join(place, file);
      return { path: file, size: fs.statSync(full).size, read: () => fs.readFileSync(full) };
    }));
  } catch (error) {
    throw error instanceof BundleError ? new UserError(error.message) : error;
  }
}

/** Puts the content of a website into the project folder. What was there before is kept in the folder `backup`. */
export async function openInto(root: string, place: string): Promise<{ backup?: string; isOld: boolean }> {
  const { found, project, manifest, notes } = await openPath(place);
  const earlier = userFolders(root);
  const backup = earlier.length > 0 ? freeName(root, 'old-content') : undefined;

  if (backup) {
    fs.mkdirSync(path.join(root, backup));
    for (const name of [...earlier, MANIFEST]) if (fs.existsSync(path.join(root, name))) fs.renameSync(path.join(root, name), path.join(root, backup, name));
  }
  for (const [file, content] of Object.entries({ ...project.files, ...project.binaries })) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  // The Builder can then make an update for the website
  if (manifest?.site) fs.writeFileSync(path.join(root, MANIFEST), manifestBytes(manifest));
  // Only the PRISM on a computer runs it, and the Builder does not
  const code = Object.keys(project.binaries).filter((file) => /^custom\/.*\.[cm]?[jt]sx?$/.test(file));
  printNotes([found, ...notes, ...notesAbout({ 'own-code': code })]);

  return { backup, isOld: found.code === 'old-repository' };
}

/** Only zip files that PRISM made are replaced, and nothing goes into the folders of the user. */
function checkTarget(root: string, out: string) {
  const advice = 'Choose another name, for example: --out my-website.zip';
  if (!/\.zip$/i.test(out) || fs.statSync(out, { throwIfNoEntry: false })?.isDirectory()) throw new UserError(`${out} is not the name of a zip file. ${advice}`);
  if (userFolders(root).some((folder) => isInside(path.join(root, folder), out))) throw new UserError(`${out} is in a folder with your own files. ${advice}`);
  if (fs.existsSync(out) && !isFromPrism(out)) throw new UserError(`${out} is a file that PRISM did not make, so it was not changed. ${advice}`);
}

function isFromPrism(zip: string): boolean {
  try {
    return listZip(fs.readFileSync(zip)).some((file) => file.path.endsWith(SOURCE));
  } catch {
    return false;
  }
}

/** Writes the website as one zip file, or only what is different from the website in `update`. */
export async function writeBundle(engine: Engine, { root, out, update, base }: PackOptions & { root: string; out: string; update?: string }) {
  checkTarget(root, out);
  try {
    const online = update === undefined ? undefined : await openPath(update);
    const site = await packSite(readProject(root), engine, { base });
    const changes = online && packUpdate(online.manifest, site);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, (changes ?? site).zip);
    printNotes(site.notes);
    if (online && !online.manifest?.site) console.log(`${update} is not a website that was made by PRISM 2, so the update holds all files.`);
    if (changes) console.log(`\n${changes.guide.en}`);
  } catch (error) {
    throw error instanceof BundleError ? new UserError(error.message) : error;
  }
}
