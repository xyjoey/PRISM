import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, type Manifest } from 'vite';
import { readContent } from './content.ts';
import { clientBuild, renderBuild } from './vite-config.ts';

export interface BuildOptions {
  /** Project folder with content/ and public/ */
  root: string;
  out: string;
  base: string;
}

/** "my-repo", "/my-repo" and "https://me.github.io/my-repo" all mean "/my-repo/". */
export function normalizeBase(value: string | undefined): string {
  if (!value) return '/';
  const pathname = /^https?:\/\//.test(value) ? new URL(value).pathname : value;
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');

  return trimmed ? `/${trimmed}/` : '/';
}

/** Compiles the engine into .prism/ in the engine's own project folder. */
export async function buildEngine() {
  const cache = path.resolve(import.meta.dirname, '../../.prism');
  const client = path.join(cache, 'client');
  const render = path.join(cache, 'render');
  Object.assign(process.env, { NODE_ENV: 'production' });
  await Promise.all([build(clientBuild(client)), build(renderBuild(render))]);

  const manifest: Manifest = JSON.parse(fs.readFileSync(path.join(client, 'manifest.json'), 'utf8'));
  const entry = Object.values(manifest).find((chunk) => chunk.isEntry)!;
  const { generate } = (await import(`${pathToFileURL(path.join(render, 'render.js'))}?t=${Date.now()}`)) as typeof import('../site/render.tsx');

  return { generate, client, assets: { scripts: [entry.file], styles: entry.css ?? [] } };
}

export type Engine = Awaited<ReturnType<typeof buildEngine>>;

/** Writes the finished website to the output folder. */
export function writeSite(engine: Engine, { root, out, base }: BuildOptions): string[] {
  const pages = engine.generate(readContent(root), engine.assets, { base });

  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });

  const publicFolder = path.join(root, 'public');
  if (fs.existsSync(publicFolder)) {
    fs.cpSync(publicFolder, out, { recursive: true, filter: (file) => path.basename(file) !== '.DS_Store' });
  }
  fs.cpSync(engine.client, out, { recursive: true, filter: (file) => path.basename(file) !== 'manifest.json' });

  for (const [file, html] of Object.entries(pages)) {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.writeFileSync(path.join(out, file), html);
  }
  // Tells GitHub Pages to publish the files as they are
  fs.writeFileSync(path.join(out, '.nojekyll'), '');

  return Object.keys(pages);
}
