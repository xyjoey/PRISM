import { checkContent, type Issue } from '../schema/index.ts';
import { isPicture, readPicture } from '../site/lib/pictures.ts';
import type { Assets, generate } from '../site/render.tsx';
import { agentsFile } from './agents-file.ts';
import { baseOf, siteAddress } from './base.ts';
import { hashAll, MANIFEST, manifestBytes, newManifest, SOURCE, type Manifest } from './manifest.ts';
import { checkNames, safePath } from './names.ts';
import { BundleError, notesAbout, type Note } from './notes.ts';
import { findDrafts, isContentFile, projectBytes, publicFiles, withPlainNames, type Project } from './project.ts';
import { writeZip } from './zip.ts';

type Files<T> = Record<string, T>;

/** The compiled engine. In Node, buildEngine() makes it. In browsers, generate() can run in a worker, and loadEngineFiles() gets the rest. */
export interface Engine {
  generate: (...args: Parameters<typeof generate>) => Files<string> | Promise<Files<string>>;
  assets: Assets;
  /** Script, style and font files for visitors, by path from the site root */
  files: Files<Uint8Array>;
  /** Names of the components in custom/ that it can draw. The Builder has none. */
  components?: string[];
}

export interface Site {
  /** The finished website with its content, ready to be unpacked on any host */
  zip: Uint8Array;
  /** What is in the zip */
  files: Files<Uint8Array>;
  /** Keep it, because packUpdate() needs it next time. openBundle() finds it in the zip, too. */
  manifest: Manifest;
  notes: Note[];
}

export interface PackOptions {
  /** Folder that the site is served from, such as "/my-repo/". By default, it follows from the address in config.toml. */
  base?: string;
}

const MB = 1024 * 1024;

/** Styles and fonts for formulas. A website without formulas does without them. */
const MATH_FOLDER = 'prism/math/';

const without = <T>(files: Files<T>, paths: string[]): Files<T> => {
  const left = new Set(paths);
  return Object.fromEntries(Object.entries(files).filter(([path]) => !left.has(path)));
};

function checkPages(pages: string[], own: Files<Uint8Array>) {
  for (const page of pages) {
    if (safePath(page) !== page) throw new BundleError('page-address', { file: page });
    const address = page.replace(/\/index\.html$/, '');
    if (address !== page && Object.hasOwn(own, address)) throw new BundleError('page-is-file', { file: address });
  }
}

function checkUpload(files: Files<Uint8Array>, own: string[]): Note[] {
  const between = (low: number, high: number) => Object.keys(files).filter((path) => files[path].length > low * MB && files[path].length <= high * MB);

  return [
    ...notesAbout({ 'large-files': between(25, 100), 'huge-files': between(100, Infinity), 'hidden-names': own.filter((path) => /(^|\/)_/.test(path)) }),
    ...checkNames(Object.keys(files)),
  ];
}

/** Files in the content folders that no page shows. */
const findUnused = (issues: Issue[], { binaries }: Project): string[] => [
  ...issues.filter(({ code }) => code === 'unused-file').map(({ file }) => file),
  ...Object.keys(binaries).filter(isContentFile),
];

async function makePages(engine: Engine, files: Files<string>, own: Files<Uint8Array>, base: string): Promise<Files<string>> {
  const pictures = Object.entries(own).filter(([path]) => isPicture(path)).map(([path, bytes]) => [path, readPicture(bytes)] as const);
  try {
    return await engine.generate(files, engine.assets, { base, pictures: Object.fromEntries(pictures.flatMap(([path, picture]) => (picture ? [[path, picture]] : []))) });
  } catch (error) {
    throw new BundleError('broken-content', { reason: error instanceof Error ? error.message : String(error) }, { cause: error });
  }
}

export async function packSite(original: Project, engine: Engine, { base = baseOf(siteAddress(original.files)) }: PackOptions = {}): Promise<Site> {
  const encoder = new TextEncoder();
  const project = withPlainNames(original);
  const own = publicFiles(project);
  const pages = await makePages(engine, project.files, own, base);
  checkPages(Object.keys(pages), own);

  const hasMath = Object.values(pages).some((page) => page.includes(MATH_FOLDER));
  const site: Files<Uint8Array> = {
    'AGENTS.md': encoder.encode(agentsFile),
    // Tells GitHub Pages to publish the files as they are
    '.nojekyll': new Uint8Array(),
    ...own,
    ...without(engine.files, hasMath ? [] : Object.keys(engine.files).filter((path) => path.startsWith(MATH_FOLDER))),
    ...Object.fromEntries(Object.entries(pages).map(([path, text]) => [path, encoder.encode(text)])),
  };

  // Anyone can download the source from the website, so drafts stay out of it
  const drafts = findDrafts(project.files);
  const issues = checkContent(without(project.files, drafts), { components: engine.components ?? [] });
  const unused = findUnused(issues, project);
  const leftOut = issues.filter(({ code }) => code === 'component-missing' || code === 'component-similar').map(({ params }) => String(params.value));
  const shared = Object.keys(own).filter((path) => site[path] === own[path]).sort();
  const manifest = newManifest({ site: await hashAll(site), public: shared, ...(drafts.length > 0 && { drafts: drafts.length }) });
  const source = without(projectBytes(project), [...drafts, ...shared.map((path) => `public/${path}`)]);
  const files = { ...site, [SOURCE]: writeZip({ ...source, [MANIFEST]: manifestBytes(manifest) }) };

  return {
    zip: writeZip(files),
    files,
    manifest,
    notes: [
      { code: 'public-source' },
      ...notesAbout({ 'sections-left-out': [...new Set(leftOut)], 'unused-files': unused }),
      ...(drafts.length > 0 ? [{ code: 'drafts', params: { count: drafts.length } } satisfies Note] : []),
      ...notesAbout({ 'file-is-page': Object.keys(own).filter((path) => site[path] !== own[path]) }),
      ...checkUpload(files, Object.keys(own)),
    ],
  };
}

/**
 * All content with its drafts. Can be unpacked into a PRISM repository.
 * With the manifest of the website that is online, it can still be updated after the project was opened again.
 */
export function packProject(project: Project, published?: Manifest): Uint8Array {
  return writeZip({ ...projectBytes(project), [MANIFEST]: manifestBytes(newManifest(published?.site && { site: published.site })) });
}
