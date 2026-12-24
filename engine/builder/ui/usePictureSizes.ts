import { useEffect, useState } from 'react';
import { isPicture, readPicture, type Picture } from '../../site/lib/pictures.ts';
import type { Asset, ProjectFiles } from '../model/project.ts';

/** Each file is read once, and a changed file is another object. */
const known = new WeakMap<Asset, Promise<Picture | undefined>>();

/** Reads a file only up to the place that says how large the picture is. */
async function readSize({ blob, url }: Asset): Promise<Picture | undefined> {
  const stream = blob?.stream() ?? (url === undefined ? null : (await fetch(url)).body);
  const reader = stream?.getReader();
  let bytes = new Uint8Array();
  for (let part = await reader?.read(); part?.value; part = await reader!.read()) {
    const longer = new Uint8Array(bytes.length + part.value.length);
    longer.set(bytes);
    longer.set(part.value, bytes.length);
    bytes = longer;
    const picture = readPicture(bytes);
    if (picture) {
      void reader!.cancel();
      return picture;
    }
  }
  return undefined;
}

const sizeOf = (asset: Asset) => {
  if (!known.has(asset)) known.set(asset, readSize(asset).catch(() => undefined));
  return known.get(asset)!;
};

/** More than a thousand at the same time would leave no connection for the preview. */
const AT_ONCE = 8;

/** Sizes of the pictures in public/, by their paths there. The first pages are drawn without them. */
export function usePictureSizes(assets: ProjectFiles['assets']): Record<string, Picture> {
  const [sizes, setSizes] = useState<Record<string, Picture>>({});

  useEffect(() => {
    let isCurrent = true;
    const found: Record<string, Picture> = {};
    const left = Object.keys(assets).filter(isPicture).reverse();
    const readNext = async () => {
      for (let path = left.pop(); path !== undefined && isCurrent; path = left.pop()) {
        const size = await sizeOf(assets[path]);
        if (size) found[path.slice('public/'.length)] = size;
      }
    };
    void Promise.all(Array.from({ length: AT_ONCE }, readNext)).then(() => isCurrent && setSizes(found));
    return () => void (isCurrent = false);
  }, [assets]);

  return sizes;
}
