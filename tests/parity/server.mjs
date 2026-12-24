// Serves a finished site the way GitHub Pages does.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const types = {
  '.bib': 'application/x-bibtex',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/vnd.microsoft.icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** Request header of visitors without JavaScript. */
export const NO_SCRIPTS = 'x-parity-no-scripts';

const isFile = (file) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

export async function serve(folder, base) {
  const server = http.createServer((request, response) => {
    const { pathname, search } = new URL(request.url, 'http://localhost');
    const isPicture = request.headers['sec-fetch-dest'] === 'image';
    const send = (status, file) => {
      response.writeHead(status, {
        'content-type': types[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': status === 404 && isPicture ? 'no-store' : 'max-age=600',
        ...(request.headers[NO_SCRIPTS] && { 'content-security-policy': "script-src 'none'" }),
      });
      fs.createReadStream(file).pipe(response);
    };
    const redirect = (to) => response.writeHead(301, { location: to + search }).end();

    if (`${pathname}/` === base) return redirect(base);

    const file = path.join(folder, decodeURIComponent(pathname.slice(base.length - 1)));
    if (pathname.startsWith(base) && file.startsWith(folder)) {
      if (isFile(file)) return send(200, file);
      if (isFile(path.join(file, 'index.html'))) {
        return pathname.endsWith('/') ? send(200, path.join(file, 'index.html')) : redirect(`${pathname}/`);
      }
    }
    // A missing picture must fail after the scripts have started. Before that, it is a matter of luck who notices.
    setTimeout(() => send(404, path.join(folder, '404.html')), isPicture ? 1000 : 0);
  });

  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
