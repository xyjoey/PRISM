import packageInfo from '../../package.json' with { type: 'json' };
import { BundleError } from './notes.ts';

/** Stored next to the content, in prism/source.zip and in project files. */
export const MANIFEST = 'prism.json';
/** The content of a website, inside of the website. One file, because GitHub Pages would make pages from loose Markdown files. */
export const SOURCE = 'prism/source.zip';

const FORMAT = 1;

export interface Manifest {
  format: number;
  /** Version of PRISM that wrote it */
  prism: string;
  /** SHA-256 of every file of the website that was made last, except the source */
  site?: Record<string, string>;
  /** Files of public/ that are not in the same zip, because the website has them already */
  public?: string[];
  /** Number of drafts that were left out */
  drafts?: number;
}

export const newManifest = (details: Omit<Manifest, 'format' | 'prism'> = {}): Manifest => ({ format: FORMAT, prism: packageInfo.version, ...details });

export const manifestBytes = (manifest: Manifest) => new TextEncoder().encode(`${JSON.stringify(manifest, null, 2)}\n`);

const isTable = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whatever is not as expected is ignored, because the content can be opened without it. */
export function readManifest(text: string): Manifest | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isTable(data) || typeof data.format !== 'number') return undefined;

  const prism = String(data.prism);
  if (data.format > FORMAT) throw new BundleError('newer', { version: prism });

  return {
    format: data.format,
    prism,
    ...(isTable(data.site) && { site: Object.fromEntries(Object.entries(data.site).map(([path, hash]) => [path, String(hash)])) }),
    ...(Array.isArray(data.public) && { public: data.public.map(String) }),
    ...(typeof data.drafts === 'number' && { drafts: data.drafts }),
  };
}

export async function hashOf(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const hashAll = async (files: Record<string, Uint8Array>): Promise<Record<string, string>> =>
  Object.fromEntries(await Promise.all(Object.keys(files).sort().map(async (path) => [path, await hashOf(files[path])])));
