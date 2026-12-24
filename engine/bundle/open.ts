import { decodeText } from './encoding.ts';
import { hashOf, MANIFEST, newManifest, readManifest, SOURCE, type Manifest } from './manifest.ts';
import { checkNames, isJunk, safePath } from './names.ts';
import { BundleError, notesAbout, type Note } from './notes.ts';
import { isContentText, isUserFile, withPlainNames, type Project } from './project.ts';
import { listZip, type PackedFile } from './unzip.ts';

type Files = Map<string, PackedFile>;

export interface Opened {
  /** What it is: "site", "project", "repository" or "old-repository" */
  found: Note;
  project: Project;
  /** The website as it is in here, for packUpdate(). A project remembers the website that it was opened from. */
  manifest?: Manifest;
  /** What the user should know. Show them with describeNote(). */
  notes: Note[];
  /** Everything in an old repository, for migrate() */
  repository?: Files;
}

const CONFIG = 'content/config.toml';
const MAX_FILES = 50_000;
const MAX_MB = 500;
const MB = 1024 * 1024;

/** Packed folders of developers are full of other links. */
const LINK_THAT_MATTERS = /^(?!.*node_modules\/)(.*\/)?(content(_[\w-]+)?|public|custom)(\/|$)/;

const read = async (file: PackedFile) => new TextDecoder().decode(await file.read());

function indexFiles(list: PackedFile[], notes: Note[]): Files {
  const files: Files = new Map();
  const unsafe: string[] = [];
  const duplicates: string[] = [];
  const links: string[] = [];

  for (const file of list) {
    const path = safePath(file.path);
    if (path === undefined) unsafe.push(file.path);
    else if (file.isLink) links.push(path);
    else if (!isJunk(path)) {
      if (files.has(path)) duplicates.push(path);
      files.set(path, file);
    }
  }
  notes.push(...notesAbout({ 'unsafe-names': unsafe, duplicates, links: links.filter((path) => LINK_THAT_MATTERS.test(path)) }));

  return files;
}

/** Has to be called before files are read. */
export function limit(files: PackedFile[]) {
  const size = files.reduce((sum, file) => sum + file.size, 0);
  const packedSize = files.reduce((sum, file) => sum + (file.packedSize ?? file.size), 0);
  // Large videos are fine when the zip file is large as well
  if (files.length > MAX_FILES || size > Math.max(MAX_MB * MB, packedSize * 2)) throw new BundleError('too-large', { files: MAX_FILES, size: MAX_MB });
  // Zip files make text about 10 times smaller, and never 100 times
  if (size > 50 * MB && size > packedSize * 100) throw new BundleError('bomb');
}

/** Folders with a PRISM website or project, the outermost first. Each ends with "/", or is empty for the top. */
function findRoots(files: Files): string[] {
  const roots = [...files.keys()].flatMap((path) => path.match(/^((?:.*\/)?)(?:prism\/source\.zip|content\/config\.toml)$/)?.[1] ?? []);
  const depth = (root: string) => root.split('/').length;

  return [...new Set(roots)].filter((root) => !root.includes('node_modules/')).sort((a, b) => depth(a) - depth(b) || (a < b ? -1 : 1));
}

/** The files in a folder. packUpdate() divides a large website into "upload-1/", "upload-2/" and so on, which are one folder here. */
function below(files: Files, root: string): Files {
  const [, parent = root, part] = /^((?:.*\/)?)(upload-\d+\/)$/.exec(root) ?? [];
  return new Map([...files].flatMap(([path, file]) => {
    const inside = path.startsWith(parent) ? path.slice(parent.length) : '';
    const name = part ? /^upload-\d+\/(.+)$/.exec(inside)?.[1] : inside;
    return name ? [[name, file]] : [];
  }));
}

/** The files of the user, and what PRISM noted about them. */
async function readContent(files: Files, notes: Note[]): Promise<{ project: Project; manifest?: Manifest }> {
  const own = [...files].filter(([path]) => isUserFile(path) || path === MANIFEST);
  limit(own.map(([, file]) => file));

  const project: Project = { files: {}, binaries: {} };
  const converted: string[] = [];
  let manifest: Manifest | undefined;

  for (const [path, file] of own) {
    if (path === MANIFEST) {
      manifest = readManifest(await read(file));
    } else if (isContentText(path)) {
      const { text, isUtf8 } = decodeText(await file.read());
      project.files[path] = text;
      if (!isUtf8) converted.push(path);
    } else {
      project.binaries[path] = await file.read();
    }
  }
  notes.push(...notesAbout({ converted }));

  return { project, manifest };
}

/** GitHub and its users add these. They have nothing to do with the website, and stay where they are. */
const OF_REPOSITORY = /^\.git|^(readme|license)(\.(md|txt))?$/i;

/** Whether PRISM made a file that its list does not name, such as a page of an older version. */
async function isFromPrism(path: string, file: PackedFile): Promise<boolean> {
  if (/^prism\/|^(agents\.md|\.nojekyll)$/i.test(path)) return true;

  return path.endsWith('.html') && (await read(file)).includes('id="prism-data"');
}

/**
 * Takes the files of public/ from the website around the source, also when they were changed or added there.
 * Returns the website as it really is, so that an update can repair it.
 */
async function readPublished(site: Files, { site: hashes = {}, public: shared = [] }: Manifest, project: Project, notes: Note[]) {
  const online: Record<string, string> = {};
  const isShared = new Set(shared);
  const isInRepository = site.has(CONFIG);
  const [changed, added, edited, beside]: string[][] = [[], [], [], []];

  for (const [path, file] of site) {
    const isKnown = Object.hasOwn(hashes, path);
    if (path === SOURCE || (!isKnown && OF_REPOSITORY.test(path))) continue;
    if (!isKnown && isInRepository) {
      beside.push(path.replace(/\/.*/, '/'));
      continue;
    }

    const bytes = await file.read();
    online[path] = await hashOf(path, bytes);
    if (isShared.has(path)) {
      project.binaries[`public/${path}`] = bytes;
      if (online[path] !== hashes[path]) changed.push(path);
    } else if (isKnown) {
      if (online[path] !== hashes[path]) edited.push(path);
    } else if (!(await isFromPrism(path, file))) {
      project.binaries[`public/${path}`] = bytes;
      added.push(path);
    }
  }
  const missing = shared.filter((path) => !site.has(path));
  notes.push(...notesAbout({ 'project-beside': [...new Set(beside)].sort(), 'files-missing': missing, 'files-changed': changed, 'files-added': added, 'pages-edited': edited }));

  return online;
}

/** The files in prism/source.zip, or none if it is damaged. */
async function listSource(file: PackedFile): Promise<PackedFile[]> {
  try {
    return listZip(await file.read());
  } catch {
    return [];
  }
}

async function openSite(site: Files, notes: Note[]): Promise<Opened> {
  limit([...site.values()]);
  const source = indexFiles(await listSource(site.get(SOURCE)!), notes);
  // It has a folder around the content when somebody unpacked and packed it again
  const root = findRoots(source).find((folder) => source.has(folder + CONFIG));
  if (root === undefined) throw new BundleError('no-source');

  const { project, manifest = newManifest() } = await readContent(below(source, root), notes);
  const online = await readPublished(site, manifest, project, notes);
  if (manifest.drafts) notes.push({ code: 'drafts-missing', params: { count: manifest.drafts } });

  return { found: { code: 'site', params: { version: manifest.prism } }, project, manifest: { ...manifest, site: online }, notes };
}

async function openRepository(files: Files, notes: Note[]): Promise<Opened> {
  const { project, manifest } = await readContent(files, notes);
  const missing = (manifest?.public ?? []).filter((path) => !Object.hasOwn(project.binaries, `public/${path}`));
  notes.push(...notesAbout({ 'files-missing': missing }));

  const isOld = !files.has('engine/cli.mjs') && [...files.keys()].some((path) => /^(src|app)\/|^next\.config\.\w+$/.test(path));
  const code = files.has('engine/cli.mjs') ? 'repository' : isOld ? 'old-repository' : 'project';

  return { found: { code }, project, manifest, notes, ...(isOld && { repository: files }) };
}

/** Says what else it could be. */
function explain(files: Files): BundleError {
  if (files.size === 0) return new BundleError('empty');

  const paths = [...files.keys()];
  if (paths.some((path) => /(^|\/)_next\/static\//.test(path))) return new BundleError('old-site');
  if (paths.some((path) => /(^|\/)prism\/site-[^/]+\.js$/.test(path))) return new BundleError('no-source');
  return new BundleError(paths.some((path) => /(^|\/)index\.html?$/.test(path)) ? 'other-website' : 'unknown');
}

async function openFiles(list: PackedFile[], isInside = false): Promise<Opened> {
  const notes: Note[] = [];
  const files = indexFiles(list, notes);
  const [root, ...others] = findRoots(files);

  if (root === undefined) {
    // Some programs put a zip into another zip
    const zips = [...files].filter(([path]) => /\.zip$/i.test(path)).map(([, file]) => file);
    if (isInside || zips.length !== 1) throw explain(files);
    limit(zips);
    return openFiles(listZip(await zips[0].read()), true);
  }
  if (others.length > 0) notes.push({ code: 'also-found', params: { used: root || '/' }, files: others.map((other) => other || '/') });

  const found = below(files, root);
  const opened = await (found.has(SOURCE) ? openSite(found, notes) : openRepository(found, notes));
  const project = withPlainNames(opened.project);
  notes.push(...checkNames(Object.keys({ ...project.files, ...project.binaries })));

  return { ...opened, project };
}

/** Opens a website, a project or a repository. Throws a BundleError if there is nothing from PRISM in the zip. */
export const openBundle = async (zip: Uint8Array): Promise<Opened> => openFiles(listZip(zip));

/** Same as openBundle() for a folder, such as the one that Safari makes of a downloaded zip. */
export const openFolder = (files: PackedFile[]): Promise<Opened> => openFiles(files);
