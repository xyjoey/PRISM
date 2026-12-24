// Reads zip files of any origin. Files are unpacked one by one, when somebody asks for them.
import { inflateSync } from 'fflate';
import { nameDecoder } from './encoding.ts';
import { BundleError } from './notes.ts';

export interface PackedFile {
  /** Name as it is stored, with "/" or "\" between the folders */
  path: string;
  /** Size in bytes when unpacked */
  size: number;
  packedSize?: number;
  /** Points to another file and has no content of its own */
  isLink?: boolean;
  read: () => Uint8Array | Promise<Uint8Array>;
}

const END = 0x06054b50;
const END_64 = 0x06064b50;
const END_64_LOCATOR = 0x07064b50;
const ENTRY = 0x02014b50;
const LOCAL_FILE = 0x04034b50;

const STORED = 0;
const DEFLATED = 8;

/** Systems that a zip file can name as its origin: MS-DOS, which Windows calls itself, and Windows */
const WINDOWS = new Set([0, 10, 11, 14]);

const EXTRA_64 = 0x0001;
const EXTRA_UNICODE_NAME = 0x7075;

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return ~crc >>> 0;
}

/** Additional fields of an entry, by their number. */
function readExtras(view: DataView, start: number, end: number): Map<number, DataView> {
  const extras = new Map<number, DataView>();
  for (let at = start; at + 4 <= end; ) {
    const size = Math.min(view.getUint16(at + 2, true), end - at - 4);
    extras.set(view.getUint16(at, true), new DataView(view.buffer, view.byteOffset + at + 4, size));
    at += 4 + size;
  }
  return extras;
}

/** Position and number of the entries in the directory at the end of the file. */
function findDirectory(view: DataView): { start: number; count: number } {
  // Only a comment of at most 64 kB can follow
  const first = Math.max(0, view.byteLength - 22 - 0xffff);
  let end = view.byteLength - 22;
  while (end >= first && view.getUint32(end, true) !== END) end--;
  if (end < first) throw new BundleError('not-zip');

  const locator = end - 20;
  if (locator >= 0 && view.getUint32(locator, true) === END_64_LOCATOR) {
    const end64 = Number(view.getBigUint64(locator + 8, true));
    if (view.getUint32(end64, true) === END_64) {
      return { start: Number(view.getBigUint64(end64 + 48, true)), count: Number(view.getBigUint64(end64 + 32, true)) };
    }
  }
  return { start: view.getUint32(end + 16, true), count: view.getUint16(end + 10, true) };
}

interface Entry {
  /** The name, if the zip file says how it is stored */
  name?: string;
  nameBytes: Uint8Array;
  isFromWindows: boolean;
  isLink: boolean;
  flags: number;
  method: number;
  crc: number;
  packed: number;
  size: number;
  /** Position of the content */
  at: number;
}

function readEntries(zip: Uint8Array, view: DataView): Entry[] {
  const { start, count } = findDirectory(view);
  const entries: Entry[] = [];

  for (let index = 0, at = start; index < count; index++) {
    if (view.getUint32(at, true) !== ENTRY) throw new BundleError('not-zip');
    const flags = view.getUint16(at + 8, true);
    const nameEnd = at + 46 + view.getUint16(at + 28, true);
    const extrasEnd = nameEnd + view.getUint16(at + 30, true);
    const extras = readExtras(view, nameEnd, extrasEnd);

    // Values that do not fit are in this field, in the same order
    const large = extras.get(EXTRA_64);
    let used = 0;
    const readSize = (place: number) => {
      const value = view.getUint32(at + place, true);
      if (value !== 0xffffffff || !large) return value;
      used += 8;
      return Number(large.getBigUint64(used - 8, true));
    };
    const size = readSize(24);
    const packed = readSize(20);
    const local = readSize(42);

    const nameBytes = zip.subarray(at + 46, nameEnd);
    const unicodeName = extras.get(EXTRA_UNICODE_NAME);
    const name = unicodeName && unicodeName.byteLength > 5
      ? new TextDecoder().decode(new Uint8Array(unicodeName.buffer, unicodeName.byteOffset + 5, unicodeName.byteLength - 5))
      : flags & 0x800 ? new TextDecoder().decode(nameBytes) : undefined;

    entries.push({
      name,
      nameBytes,
      isFromWindows: WINDOWS.has(view.getUint8(at + 5)),
      isLink: ((view.getUint32(at + 38, true) >>> 16) & 0o170000) === 0o120000,
      flags,
      method: view.getUint16(at + 10, true),
      crc: view.getUint32(at + 16, true),
      packed,
      size,
      at: local,
    });
    at = extrasEnd + view.getUint16(at + 32, true);
  }
  return entries;
}

function unpack(zip: Uint8Array, view: DataView, path: string, { flags, method, crc, packed, size, at }: Entry): Uint8Array {
  if (flags & 1) throw new BundleError('encrypted');
  if (method !== STORED && method !== DEFLATED) throw new BundleError('compression', { file: path });
  try {
    if (view.getUint32(at, true) === LOCAL_FILE) {
      const start = at + 30 + view.getUint16(at + 26, true) + view.getUint16(at + 28, true);
      const data = zip.subarray(start, start + packed);
      // Never writes more than the promised size
      const bytes = method === STORED ? data.slice() : inflateSync(data, { out: new Uint8Array(size) });
      if (bytes.length === size && crc32(bytes) === crc) return bytes;
    }
  } catch {
    // Same as for a wrong check sum
  }
  throw new BundleError('damaged', { file: path });
}

/** All files in a zip file. Folders have no entry of their own. */
export function listZip(zip: Uint8Array): PackedFile[] {
  if (zip.length < 22) throw new BundleError('not-zip');
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let entries: Entry[];
  try {
    entries = readEntries(zip, view);
  } catch (error) {
    // A cut off file leads to places behind its end
    throw error instanceof RangeError ? new BundleError('not-zip') : error;
  }
  const unclear = entries.filter(({ name }) => name === undefined);
  const decodeName = nameDecoder(unclear.map(({ nameBytes }) => nameBytes), unclear.some(({ isFromWindows }) => isFromWindows));

  return entries.flatMap((entry) => {
    const path = entry.name ?? decodeName(entry.nameBytes);
    if (/[/\\]$/.test(path)) return [];
    return [{ path, size: entry.size, packedSize: entry.packed, isLink: entry.isLink, read: () => unpack(zip, view, path, entry) }];
  });
}
