// Lets the Builder in the browser work with the files of this project. Only this computer can reach it, and only the page
// that was opened with the key in its address can read or change files.
import { spawn } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { sendStatic } from '../../node/serve.ts';
import { buildBuilder } from './build.ts';
import { ForbiddenPath, keepAll, moveOne, readContent, readOne, readProject, readVersions, removeOne, writeOne } from './project-folder.ts';

const HOST = '127.0.0.1';
/** New files are much smaller. A large one that was there already comes back this way when its deletion is undone. */
const MAX_SIZE = 1024 ** 3;

const makeKey = () => randomBytes(24).toString('base64url');

function isKey(given: string | undefined, key: string): boolean {
  const [a, b] = [Buffer.from(given ?? ''), Buffer.from(key)];
  return a.length === b.length && timingSafeEqual(a, b);
}

const pagePolicy = [
  `default-src 'none'`,
  `script-src 'self'`,
  `worker-src 'self'`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob:`,
  `font-src 'self'`,
  // Where papers are looked up
  `connect-src 'self' https://doi.org https://api.crossref.org https://data.crosscite.org`,
  `frame-src 'self'`,
  `base-uri 'none'`,
  `form-action 'none'`,
  `frame-ancestors 'none'`,
].join('; ');

/** The preview can contain any code, so it is cut off from the Builder, also when another website opens it. */
const framePolicy = `sandbox allow-scripts; connect-src 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'self'`;

async function readBody(request: IncomingMessage): Promise<Buffer | undefined> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > MAX_SIZE) return undefined;
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export interface BuilderServer {
  /** Address to open, with the key in it */
  url: string;
  /** Leads there once. Everybody on this computer can see with which address the browser is started. */
  startUrl: string;
  close: () => Promise<void>;
}

/** Serves the compiled Builder from `app` and the files of the project in `root`. */
export async function serveBuilder({ root, app, port }: { root: string; app: string; port: number }): Promise<BuilderServer> {
  const key = makeKey();
  // Pictures cannot send a key along, so it is part of their address. It opens nothing else.
  const filesKey = makeKey();
  let ticket: string | undefined = makeKey();
  let origins: string[] = [];

  const sendJson = (response: ServerResponse, status: number, data: unknown) =>
    void response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(data));
  const refuse = (response: ServerResponse, status: number, error: string) => sendJson(response, status, { error });

  async function answerApi(request: IncomingMessage, response: ServerResponse, address: string) {
    const { method, headers } = request;
    if (headers.origin && !origins.includes(headers.origin)) return refuse(response, 403, 'origin');
    if (!isKey(headers.authorization?.replace(/^Bearer /, ''), key)) return refuse(response, 401, 'key');

    if (method === 'GET' && address === 'project') return sendJson(response, 200, { ...readProject(root), filesAddress: `/files/${filesKey}/`, name: path.basename(root) });
    if (method === 'GET' && address === 'versions') return sendJson(response, 200, readVersions(root));
    if (method === 'POST' && address === 'keep') return sendJson(response, 200, { folder: keepAll(root) });
    if (!address.startsWith('files/')) return refuse(response, 404, 'address');

    const name = address.slice('files/'.length);
    const expected = headers['if-match'];
    if (method === 'GET') {
      const found = readOne(root, name);
      if (!found) return refuse(response, 404, 'missing');
      return void response.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', etag: found.version }).end(readContent(name, found.file));
    }
    if (method === 'PUT') {
      const content = await readBody(request);
      if (!content) return refuse(response, 413, 'size');
      const version = writeOne(root, name, content, expected);
      return version ? sendJson(response, 200, { version }) : refuse(response, 412, 'changed');
    }
    if (method === 'MOVE') {
      if (!readOne(root, name)) return refuse(response, 404, 'missing');
      const version = moveOne(root, name, decodeURIComponent(String(headers.destination)), expected);
      return version ? sendJson(response, 200, { version }) : refuse(response, 412, 'changed');
    }
    if (method === 'DELETE') return removeOne(root, name, expected ?? '') ? sendJson(response, 200, {}) : refuse(response, 412, 'changed');
    return refuse(response, 405, 'method');
  }

  function sendPage(response: ServerResponse, file: string) {
    const html = fs.readFileSync(path.join(app, file), 'utf8').replace('name="prism-storage" content="browser"', 'name="prism-storage" content="folder"');
    response.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'content-security-policy': file === 'index.html' ? pagePolicy : framePolicy,
      ...(file === 'index.html' && { 'cross-origin-opener-policy': 'same-origin' }),
    }).end(html);
  }

  const server = createServer(async (request, response) => {
    try {
      // Other names could belong to a website that points its own name at this computer
      if (!origins.includes(`http://${request.headers.host}`)) return refuse(response, 403, 'host');
      let address: string;
      try {
        address = decodeURIComponent(request.url!.replace(/[?#].*$/, '')).slice(1);
      } catch {
        return refuse(response, 400, 'address');
      }

      if (address.startsWith('api/')) return await answerApi(request, response, address.slice('api/'.length));
      if (request.method !== 'GET' && request.method !== 'HEAD') return refuse(response, 405, 'method');
      if (address === '' || address === 'index.html') return sendPage(response, 'index.html');
      if (address === 'frame.html') return sendPage(response, 'frame.html');

      response.setHeader('x-content-type-options', 'nosniff');
      const [folder, given, ...rest] = address.split('/');
      if (folder === 'start') {
        const isRight = ticket !== undefined && isKey(given, ticket);
        if (isRight) ticket = undefined;
        return void response.writeHead(303, { location: isRight ? `/#key=${key}` : '/', 'cache-control': 'no-store' }).end();
      }
      if (folder === 'files') {
        if (!isKey(given, filesKey) || !readOne(root, `public/${rest.join('/')}`)) return refuse(response, 404, 'missing');
        // A picture or page with scripts in it must not act as the Builder. PDF viewers need no such limit, and do not work with it.
        if (!/\.pdf$/i.test(address)) response.setHeader('content-security-policy', `sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:`);
        sendStatic(request, response, path.join(root, 'public'), rest.join('/'), '');
        return;
      }

      // The preview is cut off from the Builder, so for the browser its scripts and fonts come from another website
      response.setHeader('access-control-allow-origin', '*');
      if (!sendStatic(request, response, app, address, '')) refuse(response, 404, 'missing');
    } catch (error) {
      if (error instanceof ForbiddenPath) return refuse(response, 403, 'path');
      console.error(error);
      if (response.headersSent) response.destroy();
      else refuse(response, 500, 'server');
    }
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
  const { port: used } = server.address() as AddressInfo;
  origins = [`http://${HOST}:${used}`, `http://localhost:${used}`];

  return {
    url: `http://${HOST}:${used}/#key=${key}`,
    startUrl: `http://${HOST}:${used}/start/${ticket}`,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, 'close');
    },
  };
}

function openInBrowser(url: string) {
  const [command, ...args] = process.platform === 'darwin' ? ['open', url] : process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler', url] : ['xdg-open', url];
  // Without a browser, the address in the terminal is enough
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}

export async function startBuilder({ root, port, open }: { root: string; port: number; open: boolean }): Promise<BuilderServer> {
  const server = await serveBuilder({ root, app: await buildBuilder(), port });
  if (open) openInBrowser(server.startUrl);
  return server;
}
