import { zipSync, type Zippable } from 'fflate';

const PACKED_ALREADY = /\.(png|jpe?g|gif|webp|avif|pdf|zip|gz|docx|pptx|xlsx|mp3|mp4|mov|webm|woff2?)$/i;

const byName = ([a]: [string, unknown], [b]: [string, unknown]) => (a < b ? -1 : a > b ? 1 : 0);

/** The same files always give the same bytes: sorted, and all with the same date. */
export function writeZip(files: Record<string, Uint8Array>): Uint8Array {
  // Zip files hold local times, and so does this date
  const mtime = new Date(2026, 0, 1);
  // Files that seem to come from DOS get wrong names from unzip on a Mac, unless they are all in English
  const unix = { os: 3, attrs: 0o100644 << 16 };
  const entries = Object.entries(files).sort(byName).map(([path, bytes]) => [path, [bytes, { ...unix, mtime, level: PACKED_ALREADY.test(path) ? 0 : 6 }]]);

  return zipSync(Object.fromEntries(entries) as Zippable);
}
