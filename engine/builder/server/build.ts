import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { build, defaultClientConditions, type InlineConfig, type Plugin } from 'vite';
import { buildEngine, type Engine } from '../../node/build.ts';
import { listFiles } from '../../node/content.ts';
import { baseConfig, CACHE_FOLDER } from '../../node/vite-config.ts';
import { readProject } from './project-folder.ts';

const engine = path.resolve(import.meta.dirname, '../..');
const project = path.dirname(engine);
const builder = path.join(engine, 'builder');

/** Puts the example website next to the Builder, where main.tsx finds it when there is no folder to work in. */
export const exampleSite = (root: string): Plugin => ({
  name: 'prism-example-site',
  generateBundle() {
    const { texts, assets } = readProject(root);
    this.emitFile({ type: 'asset', fileName: 'template.json', source: JSON.stringify({ texts, assets: Object.keys(assets) }) });
    for (const file of Object.keys(assets)) this.emitFile({ type: 'asset', fileName: `template/${file}`, source: fs.readFileSync(path.join(root, file)) });
  },
});

/** The files that visitors of a website need. engine/online/pack.worker.ts puts them into the websites that it packs. */
export const engineFiles = ({ assets, files }: Engine): Plugin => ({
  name: 'prism-engine-files',
  config: () => ({ define: { __PRISM_ENGINE__: JSON.stringify({ assets, files: Object.keys(files) }) } }),
  generateBundle() {
    for (const [file, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `engine/${file}`, source });
  },
});

/** The Builder as static files: index.html, frame.html and what they load. */
export const builderBuild = (outDir: string, plugins: Plugin[] = []): InlineConfig => ({
  ...baseConfig,
  plugins: [baseConfig.plugins, plugins],
  root: builder,
  logLevel: 'warn',
  // The pages are drawn in a worker, which has no document
  resolve: { ...baseConfig.resolve, conditions: ['worker', ...defaultClientConditions] },
  worker: { format: 'es', plugins: () => baseConfig.plugins ?? [] },
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: Infinity,
    target: ['chrome111', 'safari16.4', 'firefox128'],
    rolldownOptions: {
      ...baseConfig.build?.rolldownOptions,
      input: [path.join(builder, 'index.html'), path.join(builder, 'frame.html')],
    },
  },
});

/** Changes with every file that the Builder is made of. */
function sourceState(): string {
  const sources = ['site', 'builder', 'online', 'edit', 'schema', 'bundle', 'migrate'].flatMap((name) => listFiles(path.join(engine, name)).map((file) => path.join(engine, name, file)));
  return [...sources, path.join(project, 'package-lock.json')]
    .filter((file) => fs.existsSync(file))
    .map((file) => `${path.relative(project, file)} ${fs.statSync(file).size} ${fs.statSync(file).mtimeMs}`)
    .join('\n');
}

const DAY = 24 * 60 * 60 * 1000;

/** Compiles the Builder, unless nothing has changed since the last time. Returns the folder with the files. */
export async function buildBuilder(): Promise<string> {
  // Each version has a folder of its own, because an earlier one can still be open in another window
  const folder = path.join(CACHE_FOLDER, `builder-${createHash('sha256').update(sourceState()).digest('hex').slice(0, 12)}`);
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(CACHE_FOLDER, { recursive: true });
    const fresh = fs.mkdtempSync(path.join(CACHE_FOLDER, 'build-'));
    Object.assign(process.env, { NODE_ENV: 'production' });
    try {
      await build(builderBuild(fresh, [engineFiles(await buildEngine())]));
      fs.renameSync(fresh, folder);
    } catch (error) {
      // Somebody else can have made the same one in the meantime
      if (!fs.existsSync(folder)) throw error;
    } finally {
      fs.rmSync(fresh, { recursive: true, force: true });
    }
  }

  const now = new Date();
  fs.utimesSync(folder, now, now);
  for (const name of fs.readdirSync(CACHE_FOLDER).filter((name) => name.startsWith('builder'))) {
    const other = path.join(CACHE_FOLDER, name);
    if (now.getTime() - fs.statSync(other).mtimeMs > DAY) fs.rmSync(other, { recursive: true, force: true });
  }
  return folder;
}
