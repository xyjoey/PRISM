import type { Asset } from '../model/project.ts';

export const isPicture = (path: string) => /\.(svg|png|jpe?g|webp|gif|avif)$/i.test(path);
/** Files that people upload for their visitors */
export const isDocument = (path: string) => /\.(pdf|docx?|pptx?|xlsx?|key|csv|bib|zip|gz|ipynb|mp4|webm|mov|mp3)$/i.test(path);
export const MAX_FILE_SIZE = 25 * 1024 * 1024;

export class BadPicture extends Error {}

export async function openPicture(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new BadPicture();
  }
}

export async function drawPicture(source: ImageBitmap, [x, y, width, height]: number[], size: { width: number; height: number }, type: string): Promise<Asset> {
  const canvas = Object.assign(document.createElement('canvas'), size);
  const context = canvas.getContext('2d')!;
  context.imageSmoothingQuality = 'high';
  if (type === 'image/jpeg') {
    context.fillStyle = 'white';
    context.fillRect(0, 0, size.width, size.height);
  }
  context.drawImage(source, x, y, width, height, 0, 0, size.width, size.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.88));
  if (!blob) throw new BadPicture();
  return { size: blob.size, blob };
}

const MAX_WIDTH = 1600;
const ENDINGS: Record<string, string> = { 'image/png': '.png', 'image/webp': '.webp', 'image/jpeg': '.jpg' };

/** What a WebP file says about itself in its first bytes */
const MOVES = 2;
const HAS_HIDDEN_DATA = 4 | 8;
async function readFlags(file: Blob): Promise<number> {
  const head = new Uint8Array(await file.slice(0, 21).arrayBuffer());
  return String.fromCharCode(...head.subarray(12, 16)) === 'VP8X' ? head[20] : 0;
}

/**
 * A picture for the website, and its name. Photos are drawn again, which makes them smaller and takes out hidden data
 * such as the place where they were taken. Drawings and animations stay as they are.
 */
export async function preparePicture(file: File): Promise<{ name: string; asset: Asset }> {
  const original = { name: file.name, asset: { size: file.size, blob: file } };
  const type = /\.png$/i.test(file.name) ? 'image/png' : /\.webp$/i.test(file.name) ? 'image/webp' : 'image/jpeg';
  const flags = type === 'image/webp' ? await readFlags(file) : 0;
  if (/\.(svg|gif)$/i.test(file.name) || flags & MOVES) return original;

  const source = await openPicture(file);
  const scale = Math.min(1, MAX_WIDTH / Math.max(source.width, source.height));
  const drawn = await drawPicture(source, [0, 0, source.width, source.height], { width: Math.round(source.width * scale), height: Math.round(source.height * scale) }, type);
  // A drawing can grow when it is drawn again. So does WebP in Safari, which can only write PNG instead.
  if (type !== 'image/jpeg' && !(flags & HAS_HIDDEN_DATA) && file.size < drawn.size) return original;
  return { name: file.name.replace(/\.[^.]*$/, '') + ENDINGS[drawn.blob!.type], asset: drawn };
}
