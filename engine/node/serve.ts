// Shows a finished website the way GitHub Pages does, on this computer only.
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { pipeline } from 'node:stream';

const HOST = '127.0.0.1';

const CONTENT_TYPES: Record<string, string> = {
  avif: 'image/avif',
  css: 'text/css; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  gif: 'image/gif',
  htm: 'text/html; charset=utf-8',
  html: 'text/html; charset=utf-8',
  ico: 'image/vnd.microsoft.icon',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  otf: 'font/otf',
  pdf: 'application/pdf',
  png: 'image/png',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  txt: 'text/plain; charset=utf-8',
  wasm: 'application/wasm',
  webm: 'video/webm',
  webmanifest: 'application/manifest+json; charset=utf-8',
  webp: 'image/webp',
  woff: 'font/woff',
  woff2: 'font/woff2',
  xml: 'application/xml; charset=utf-8',
  zip: 'application/zip',
};

const isFile = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;
const isFolder = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.isDirectory() ?? false;

/**
 * Follows an address name by name through the folder listings. Because of that, ".." leads nowhere,
 * and neither does a wrong upper or lower case, which macOS and Windows would accept but GitHub Pages does not.
 */
function locate(folder: string, address: string): string | undefined {
  let place = folder;

  for (const part of address.split('/').filter(Boolean)) {
    const name = isFolder(place) && fs.readdirSync(place).find((entry) => entry.normalize() === part.normalize());
    if (!name) return undefined;
    place = path.join(place, name);
  }

  return place;
}

/** Browsers ask for videos in parts, as "bytes=0-1023", "bytes=1024-" or "bytes=-512". */
function readRange(header: string | undefined, size: number): { start: number; end: number } | undefined {
  const [, first, last] = header?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (!first && !last) return undefined;

  const start = first ? Number(first) : Math.max(size - Number(last), 0);
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start <= end ? { start, end } : undefined;
}

function sendFile(request: IncomingMessage, response: ServerResponse, file: string, status = 200) {
  const { size } = fs.statSync(file);
  const range = status === 200 ? readRange(request.headers.range, size) : undefined;

  response.writeHead(range ? 206 : status, {
    'content-type': CONTENT_TYPES[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream',
    'content-length': range ? range.end - range.start + 1 : size,
    'cache-control': 'no-cache',
    'accept-ranges': 'bytes',
    ...(range ? { 'content-range': `bytes ${range.start}-${range.end}/${size}` } : {}),
  });
  if (request.method === 'HEAD') response.end();
  else pipeline(fs.createReadStream(file, range), response, () => {});
}

export function redirect(response: ServerResponse, location: string) {
  response.writeHead(301, { location }).end();
}

/** Splits a request into the readable address and the query. Returns null for an address that is not valid. */
export function readAddress(request: IncomingMessage): { address: string; withSlash: string } | null {
  const [, raw, query] = request.url!.match(/^\/*([^?]*)(.*)$/)!;
  try {
    return { address: `/${decodeURIComponent(raw)}`, withSlash: `/${raw}/${query}` };
  } catch {
    return null;
  }
}

/** Answers with a file of the folder. Returns false when the address leads to none. */
export function sendStatic(request: IncomingMessage, response: ServerResponse, folder: string, address: string, withSlash: string): boolean {
  const place = locate(folder, address);
  const slash = address === '' || address.endsWith('/');

  if (!slash && place && isFile(place)) {
    sendFile(request, response, place);
    return true;
  }
  if (place && isFile(path.join(place, 'index.html'))) {
    if (slash) sendFile(request, response, path.join(place, 'index.html'));
    else redirect(response, withSlash);
    return true;
  }
  // GitHub Pages shows about.html at /about
  const page = slash ? undefined : locate(folder, `${address}.html`);
  if (page && isFile(page)) {
    sendFile(request, response, page);
    return true;
  }

  return false;
}

export interface ServeOptions {
  /** Folder with the finished website */
  folder: string;
  /** Path in front of every address, such as "/my-repo/" */
  base?: string;
  /** The next free port is used when this one is taken. 0 means any port. */
  port?: number;
}

export async function serve({ folder, base = '/', port = 3000 }: ServeOptions): Promise<{ url: string; close: () => Promise<void> }> {
  const sendText = (response: ServerResponse, status: number, text: string) =>
    response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' }).end(`${text}\n`);

  const server = createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return sendText(response, 405, 'This server only shows files.');

    const target = readAddress(request);
    if (!target) return sendText(response, 400, 'This address is not valid.');

    const { address, withSlash } = target;
    if (`${address}/` === base) return redirect(response, withSlash);
    if (!address.startsWith(base)) return sendText(response, 404, `The website starts at ${base}`);
    if (sendStatic(request, response, folder, address.slice(base.length), withSlash)) return;

    // Below "/zh/", it is the Chinese one, as on most hosts
    const language = address.slice(base.length).match(/^[a-z-]+(?=\/)/)?.[0] ?? '';
    const notFound = [language, ''].map((place) => path.join(folder, place, '404.html')).find(isFile);
    if (notFound) sendFile(request, response, notFound, 404);
    else sendText(response, 404, 'There is no such page.');
  });

  for (let next = port; ; next++) {
    try {
      server.listen(next, HOST);
      await once(server, 'listening');
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw error;
    }
  }

  return {
    url: `http://${HOST}:${(server.address() as AddressInfo).port}${base}`,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    },
  };
}
