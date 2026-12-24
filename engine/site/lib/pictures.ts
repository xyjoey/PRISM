// Width and height of pictures, so that a page keeps their place free while they load. Node runs it as it is, so it imports nothing from "@/".
import { composeLetters } from './letters.ts';

export interface Picture {
  width: number;
  height: number;
  /** The page can be seen through it, as in many plots */
  transparent?: boolean;
}

export const isPicture = (path: string) => /\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(path);

/** The first part of a file says how large the picture is, unless a camera or an editor has put much else in front. */
export const HEAD_BYTES = 64 * 1024;

const letters = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

function readPng(data: DataView, bytes: Uint8Array): Picture {
  // Two kinds have a channel for it, and the others name a colour in front of the picture
  let transparent = [4, 6].includes(data.getUint8(25));
  for (let at = 33; !transparent && at + 8 <= bytes.length; at += 12 + data.getUint32(at)) {
    const chunk = letters(bytes, at + 4, at + 8);
    if (chunk === 'IDAT') break;
    transparent = chunk === 'tRNS';
  }
  return { width: data.getUint32(16), height: data.getUint32(20), ...(transparent && { transparent }) };
}

/** Whether a camera was held upright, so that the photo is stored lying on its side. */
function isTurned(data: DataView, bytes: Uint8Array, start: number): boolean {
  if (letters(bytes, start, start + 4) !== 'Exif') return false;
  const base = start + 6;
  const little = data.getUint16(base) === 0x4949;
  const directory = base + data.getUint32(base + 4, little);
  for (let entry = 0; entry < data.getUint16(directory, little); entry++) {
    const at = directory + 2 + entry * 12;
    if (data.getUint16(at, little) === 0x0112) return data.getUint16(at + 8, little) >= 5;
  }
  return false;
}

function readJpeg(data: DataView, bytes: Uint8Array): Picture | undefined {
  let turned = false;
  for (let at = 2; at + 9 < bytes.length; ) {
    const marker = data.getUint8(at + 1);
    if (data.getUint8(at) !== 0xff) return undefined;
    // Bytes that only fill a gap
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const [height, width] = [data.getUint16(at + 5), data.getUint16(at + 7)];
      return turned ? { width: height, height: width } : { width, height };
    }
    if (marker === 0xe1) turned ||= isTurned(data, bytes, at + 4);
    at += 2 + data.getUint16(at + 2);
  }
  return undefined;
}

function readWebp(data: DataView, bytes: Uint8Array): Picture | undefined {
  const kind = letters(bytes, 12, 16);
  const uint24 = (at: number) => data.getUint16(at, true) + (data.getUint8(at + 2) << 16);
  if (kind === 'VP8 ') return { width: data.getUint16(26, true) & 0x3fff, height: data.getUint16(28, true) & 0x3fff };
  if (kind === 'VP8X') return { width: uint24(24) + 1, height: uint24(27) + 1, ...(data.getUint8(20) & 0x10 && { transparent: true }) };
  if (kind !== 'VP8L') return undefined;

  const bits = data.getUint32(21, true);
  return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, ...((bits >>> 28) & 1 && { transparent: true }) };
}

/** AVIF names the sizes of its parts, and the largest one is the picture. */
function readAvif(data: DataView, bytes: Uint8Array): Picture | undefined {
  const head = letters(bytes.subarray(0, 4096), 0, 4096);
  const sizes = [...head.matchAll(/ispe/g)].filter(({ index }) => index + 16 <= bytes.length).map(({ index }) => [data.getUint32(index + 8), data.getUint32(index + 12)]);
  const [width, height] = sizes.sort((a, b) => b[0] * b[1] - a[0] * a[1])[0] ?? [];
  if (!width) return undefined;

  const turn = head.indexOf('irot');
  const turned = turn > 0 && data.getUint8(turn + 4) % 2 === 1;
  return { width: turned ? height : width, height: turned ? width : height, ...(head.includes('auxiliary:alpha') && { transparent: true }) };
}

const PIXELS: Record<string, number> = { '': 1, px: 1, pt: 96 / 72, pc: 16, em: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };

/** An SVG without a size of its own fills its place, so only its shape counts. */
const FULL_WIDTH = 1600;

function readSvg(text: string): Picture | undefined {
  const [tag] = text.replace(/<!--[^]*?-->/g, '').match(/<svg\b[^>]*>/i) ?? [];
  if (!tag) return undefined;
  const attribute = (name: string) => tag.match(new RegExp(`\\s${name}\\s*=\\s*["']\\s*([^"']*?)\\s*["']`, 'i'))?.[1] ?? '';
  const pixels = (name: string) => {
    const value = attribute(name);
    if (!value || value.endsWith('%')) return undefined;
    const [, number, unit] = value.match(/^([\d.]+)([a-z]*)$/i) ?? [];
    return Number(number) * PIXELS[unit?.toLowerCase()];
  };
  const [, , boxWidth, boxHeight] = attribute('viewBox').split(/[\s,]+/).map(Number);
  const ratio = boxWidth / boxHeight;
  const [width, height] = [pixels('width'), pixels('height')];
  // Only the browser knows a size in "ex" or in a style
  if ([width, height].some(Number.isNaN) || /(?:^|;)\s*(?:width|height)\s*:/i.test(attribute('style'))) return undefined;
  const size = width && height ? [width, height] : width ? [width, width / ratio] : height ? [height * ratio, height] : [FULL_WIDTH, FULL_WIDTH / ratio];

  return size.every((side) => side > 0 && side < Infinity) ? { width: Math.round(size[0]) || 1, height: Math.round(size[1]) || 1, transparent: true } : undefined;
}

function readHead(bytes: Uint8Array): Picture | undefined {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (letters(bytes, 1, 4) === 'PNG') return readPng(data, bytes);
  if (data.getUint16(0) === 0xffd8) return readJpeg(data, bytes);
  if (letters(bytes, 0, 3) === 'GIF') return { width: data.getUint16(6, true), height: data.getUint16(8, true) };
  if (letters(bytes, 8, 12) === 'WEBP') return readWebp(data, bytes);
  if (letters(bytes, 4, 8) === 'ftyp') return readAvif(data, bytes);
  return readSvg(new TextDecoder().decode(bytes.subarray(0, HEAD_BYTES)));
}

/** Reads the start of a PNG, JPEG, GIF, WebP, AVIF or SVG file. Nothing if the size is not in this part, or it is something else. */
export function readPicture(bytes: Uint8Array): Picture | undefined {
  try {
    const picture = readHead(bytes);
    return picture && picture.width > 0 && picture.height > 0 ? picture : undefined;
  } catch (error) {
    // The file ends too early
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}

let pictures: Record<string, Picture> = {};
let version = 0;

/** The pictures in public/, by their paths there. */
export function setPictures(files: Record<string, Picture> = {}) {
  const next = Object.fromEntries(Object.entries(files).map(([path, picture]) => [composeLetters(path), picture]));
  if (JSON.stringify(next) !== JSON.stringify(pictures)) version++;
  pictures = next;
}

/** Another number after each change, for what is kept from one drawing to the next. */
export const picturesVersion = () => version;

/** Size of a picture in public/, by its address on the site, such as "/blog/engine.jpg". */
export function sizeOf(address: string): Picture | undefined {
  try {
    const path = decodeURIComponent(address.replace(/[?#].*$/, '').replace(/^\//, ''));
    return Object.hasOwn(pictures, path) ? pictures[path] : undefined;
  } catch {
    // "%" by itself is no address
    return undefined;
  }
}
