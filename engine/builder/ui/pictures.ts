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

/**
 * A picture for the website. Photos are drawn again, which makes them smaller and takes out hidden data such as the
 * place where they were taken. Drawings and animations stay as they are.
 */
export async function preparePicture(file: File): Promise<Asset> {
  if (/\.(svg|gif)$/i.test(file.name)) return { size: file.size, blob: file };

  const source = await openPicture(file);
  const scale = Math.min(1, MAX_WIDTH / Math.max(source.width, source.height));
  const type = /\.(png|webp)$/i.test(file.name) ? 'image/png' : 'image/jpeg';
  const drawn = await drawPicture(source, [0, 0, source.width, source.height], { width: Math.round(source.width * scale), height: Math.round(source.height * scale) }, type);
  // A small drawing can grow when it is drawn again, and it carries no hidden data worth the size
  return type === 'image/png' && scale === 1 && file.size < drawn.size && /\.png$/i.test(file.name) ? { size: file.size, blob: file } : drawn;
}

/** The name for a prepared picture, whose format may have changed */
export const pictureName = (name: string) => (/\.(svg|gif|png)$/i.test(name) ? name : `${name.replace(/\.[^.]*$/, '')}${/\.webp$/i.test(name) ? '.png' : '.jpg'}`);
