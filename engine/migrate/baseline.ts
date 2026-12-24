// What PRISM 1.x itself consisted of. Whatever a site has beyond this was made by its owner.
import data from './baseline.json' with { type: 'json' };

interface Baseline {
  /** Releases, oldest first */
  releases: string[];
  /** Fingerprints of all versions of a file. The number has one bit for each release that had this version. */
  files: Record<string, Record<string, number>>;
  /** Fingerprints of all lines that a file ever had, joined to one text */
  lines: Record<string, string>;
}

const { releases, files, lines } = data as Baseline;
const LINE_SIZE = 5;

/** Two mixed 32-bit sums (cyrb53), which are the same in Node and in browsers and need no waiting. */
function sum(text: string): number {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let index = 0; index < text.length; index++) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & b) + (a >>> 0);
}

const plain = (line: string) => line.replace(/\s+/g, ' ').trim();

/** Line endings and spaces at line ends make no difference. */
export const fingerprint = (text: string) => sum(text.split('\n').map((line) => line.trimEnd()).join('\n').trimEnd()).toString(36);
export const lineFingerprint = (line: string) => (sum(plain(line)) % 36 ** LINE_SIZE).toString(36).padStart(LINE_SIZE, '0');

export const isPrismFile = (path: string) => Object.hasOwn(files, path);
export const isUnchanged = (path: string, text: string) => isPrismFile(path) && Object.hasOwn(files[path], fingerprint(text));

const knownLines = new Map<string, Set<string>>();

function linesOf(path: string): Set<string> {
  if (!knownLines.has(path)) knownLines.set(path, new Set(lines[path]?.match(new RegExp(`.{${LINE_SIZE}}`, 'g'))));
  return knownLines.get(path)!;
}

/** Whether PRISM never had this line in this file. Lines without a word say nothing. */
export const isOwnLine = (path: string, line: string) => /[\p{L}\p{N}]/u.test(line) && !linesOf(path).has(lineFingerprint(line));

/** The release that a site started from, by its package.json or else by the files that it did not change. */
export function findRelease(texts: Record<string, string>): string | undefined {
  const version = texts['package.json']?.match(/"version"\s*:\s*"([^"]+)"/)?.[1];
  if (version && releases.includes(version)) return version;

  const counts = releases.map((_, bit) => Object.entries(texts).filter(([path, text]) => isPrismFile(path) && (files[path][fingerprint(text)] ?? 0) & (1 << bit)).length);
  const most = Math.max(...counts);
  return most > 0 ? releases[counts.lastIndexOf(most)] : undefined;
}
