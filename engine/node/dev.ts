// Preview while editing: draws each page from the current files and reloads it when they change.
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { createServer, type ViteDevServer } from 'vite';
import { describeIssue, type Issue, type Locale } from '../schema/index.ts';
import { runCheck, type CheckResult } from './check.ts';
import { isUserFile, readContent } from './content.ts';
import { previewOwnSections } from './own-sections-preview.ts';
import { readPictures } from './pictures.ts';
import { readAddress, redirect, sendStatic } from './serve.ts';
import { DEV_BASE, devServer, MATH_ENTRY } from './vite-config.ts';

const reloadScripts =
  `<script type="module">${react.preambleCode.replace('__BASE__', DEV_BASE)}</script>` +
  `<script type="module" src="${DEV_BASE}@vite/client"></script>`;

// The styles are a link and not only an import of the script, so that no page shows without them
const assets = {
  scripts: [`${DEV_BASE.slice(1)}engine/site/client.tsx`],
  styles: [`${DEV_BASE.slice(1)}engine/site/styles/globals.css`],
  math: [`${DEV_BASE.slice(1)}${MATH_ENTRY}`],
};

const problemStyles =
  'body{margin:0;font:16px/1.6 system-ui,sans-serif;color:#1e293b;background:#f8fafc}' +
  'main{max-width:46rem;margin:10vh auto;padding:0 1.5rem}h1{font-size:1.5rem}' +
  'section{margin:1rem 0;padding:.75rem 1.25rem;background:#fff;border:1px solid #e2e8f0;border-left:4px solid #ef4444;border-radius:6px}' +
  'h2,section p{margin:0;font-size:1rem;overflow-wrap:anywhere}';

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const problemTexts = {
  en: { title: 'There is a problem in your content', line: (line: number) => `, line ${line}`, advice: 'Correct the file and save it. This page then updates by itself.' },
  zh: { title: '内容存在错误', line: (line: number) => ` 第 ${line} 行`, advice: '修正并保存文件后，此页面会自动更新。' },
};

function problemPage(root: string, locale: Locale): string {
  const texts = problemTexts[locale];
  const { issues } = JSON.parse(runCheck({ root, format: 'json' }).text) as { issues: Issue[] };
  const errors = issues
    .filter(({ severity }) => severity === 'error')
    .map((issue) => `<section><h2>${escapeHtml(issue.file)}${issue.line ? texts.line(issue.line) : ''}</h2><p>${escapeHtml(describeIssue(issue, locale))}</p></section>`);

  return (
    `<!DOCTYPE html><html lang="${locale}"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>` +
    `<title>${texts.title}</title><style>${problemStyles}</style></head><body><main>` +
    `<h1>${texts.title}</h1>${errors.join('')}<p>${texts.advice}</p></main></body></html>`
  );
}

function connect(server: ViteDevServer, root: string, own: ReturnType<typeof previewOwnSections>) {
  let last: CheckResult | undefined;
  const check = () => {
    try {
      const result = runCheck({ root });
      // Hints alone are only worth a look at the start
      const isNews = !last || result.errors + result.warnings + last.errors + last.warnings > 0;
      if (isNews && result.text !== last?.text) console.log(result.text);
      last = result;
    } catch (error) {
      // A file can disappear while it is read, and then the next change starts another check
      console.error(error);
    }
  };
  check();

  // The last page could not be drawn, for example because of a mistake in a component
  let failed = false;
  let timer: NodeJS.Timeout | undefined;

  server.watcher.add(root);
  server.watcher.on('all', (_event, file) => {
    if (!isUserFile(root, file) && !failed) return;

    own.forget();
    // Editors and git touch several files at once
    clearTimeout(timer);
    timer = setTimeout(() => {
      check();
      server.ws.send({ type: 'full-reload' });
    }, 50);
  });

  server.middlewares.use(async (request, response, next) => {
    const target = readAddress(request);
    if (!target || target.address.startsWith(DEV_BASE)) return next();

    const { address, withSlash } = target;
    const name = address.slice(1);
    const sendPublicFile = () => sendStatic(request, response, path.join(root, 'public'), name, withSlash);
    const sendPage = (status: number, html: string) => {
      const type = name.endsWith('.css') ? 'text/css' : name.endsWith('.xml') ? 'application/xml' : 'text/html';
      response.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' });
      response.end(html.replace('<head>', (tag) => tag + reloadScripts));
    };

    // Pages and the own CSS come first, as in the finished website, but a picture needs no page to be drawn
    const isPage = address.endsWith('/') || ['', '.html', '.css'].includes(path.posix.extname(address));
    if (!isPage && sendPublicFile()) return;

    try {
      if (last?.errors) return sendPage(500, problemPage(root, /^zh/i.test(request.headers['accept-language'] ?? '') ? 'zh' : 'en'));

      const load = () => server.ssrLoadModule('/engine/site/render.tsx') as Promise<typeof import('../site/render.tsx')>;
      const pages = await own.draw(server, load, readContent(root), assets, { drafts: true, pictures: readPictures(root) });
      failed = false;

      const page = pages[address.endsWith('/') ? `${name}index.html` : name];
      if (page !== undefined) sendPage(200, page);
      else if (pages[`${name}/index.html`]) redirect(response, withSlash);
      else if (!sendPublicFile()) sendPage(404, pages[`${name.split('/')[0]}/404.html`] ?? pages['404.html']);
    } catch (error) {
      failed = true;
      server.ssrFixStacktrace(error as Error);
      next(error);
    }
  });
}

export async function startDevServer({ root, port }: { root: string; port: number }): Promise<{ url: string; close: () => Promise<void> }> {
  const own = previewOwnSections(root);
  const plugin = { name: 'prism', configureServer: (server: ViteDevServer) => connect(server, root, own) };
  const server = await createServer(devServer([plugin, own.plugin], port));
  try {
    await server.listen();
  } catch (error) {
    // Otherwise it goes on watching the files, and the command never ends
    await server.close();
    throw error;
  }

  // Gets the first page ready while the browser is still opening. Mistakes show up on the page itself
  server.ssrLoadModule('/engine/site/render.tsx').catch(() => {});
  void server.warmupRequest('/engine/site/client.tsx');

  return { url: new URL('/', server.resolvedUrls!.local[0]).href, close: () => server.close() };
}
