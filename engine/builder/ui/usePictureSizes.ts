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

/** Sizes of the pictures in public/, by their paths there. The first pages are drawn without them. */
export function usePictureSizes(assets: ProjectFiles['assets']): Record<string, Picture> {
  const [sizes, setSizes] = useState<Record<string, Picture>>({});

  useEffect(() => {
    let isCurrent = true;
    const pictures = Object.entries(assets).filter(([path]) => isPicture(path));
    void Promise.all(pictures.map(async ([path, asset]) => [path.slice('public/'.length), await sizeOf(asset)] as const)).then((found) => {
      if (isCurrent) setSizes(Object.fromEntries(found.flatMap(([path, size]) => (size ? [[path, size]] : []))));
    });
    return () => void (isCurrent = false);
  }, [assets]);

  return sizes;
}
