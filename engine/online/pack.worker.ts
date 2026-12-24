// Packs a website away from the page, so that the page does not stand still with large files.
import { BundleError, packSite, packUpdate, type Engine, type Manifest, type Note, type Project } from '../bundle/index.ts';
import { generate } from '../site/render.tsx';

export interface PackRequest {
  project: Project;
  /** The website that is online, for a zip with the changes only */
  online?: Manifest;
  /** Everything in folders of 100 files, which is what GitHub takes at once */
  inParts?: boolean;
  /** Address of the page, next to which the files of the engine lie */
  page: string;
}

export interface Packed {
  zip: Uint8Array;
  notes: Note[];
  /** How many files the whole website has */
  count: number;
}
export type PackResult = Packed | { error: Note };

/** The Vite plugin in engine/node/online.ts fills this in, and writes the files. */
declare const __PRISM_ENGINE__: { assets: Engine['assets']; files: string[] };

async function loadEngineFiles(page: string): Promise<Engine['files']> {
  const load = async (file: string) => {
    const response = await fetch(new URL(`engine/${file}`, page)).catch(() => undefined);
    // After an update of the Builder, the files of the old version are gone
    if (!response?.ok) throw new BundleError('engine-missing');
    return [file, new Uint8Array(await response.arrayBuffer())] as const;
  };
  return Object.fromEntries(await Promise.all(__PRISM_ENGINE__.files.map(load)));
}

async function pack({ project, online, inParts, page }: PackRequest): Promise<PackResult> {
  try {
    const site = await packSite(project, { generate, assets: __PRISM_ENGINE__.assets, files: await loadEngineFiles(page) });
    return { zip: online || inParts ? packUpdate(online, site).zip : site.zip, notes: site.notes, count: Object.keys(site.files).length };
  } catch (error) {
    if (error instanceof BundleError) return { error: error.note };
    throw error;
  }
}

self.onmessage = async ({ data }: MessageEvent<PackRequest>) => self.postMessage(await pack(data));
