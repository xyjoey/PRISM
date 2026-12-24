// The online Builder as static files, for any web host.
import fs from 'node:fs';
import path from 'node:path';
import { build, defaultClientConditions, type InlineConfig, type Plugin } from 'vite';
import { buildEngine, type Engine } from './build.ts';
import { readProject } from './bundle.ts';
import { UserError } from './user-error.ts';
import { baseConfig } from './vite-config.ts';

const engineFolder = path.resolve(import.meta.dirname, '..');
const settings = path.join(engineFolder, 'online');
const HEADERS = '_headers';

/** Gives an app the files that visitors of a website need. engine/online/pack.worker.ts reads them. */
export const engineFiles = ({ assets, files }: Pick<Engine, 'assets' | 'files'>): Plugin => ({
  name: 'prism-engine-files',
  config: () => ({ define: { __PRISM_ENGINE__: JSON.stringify({ assets, files: Object.keys(files) }) } }),
  generateBundle() {
    for (const [file, source] of Object.entries(files)) this.emitFile({ type: 'asset', fileName: `engine/${file}`, source });
  },
});

const appBuild = (app: string, outDir: string, engine: Engine): InlineConfig => ({
  ...baseConfig,
  root: app,
  logLevel: 'warn',
  // The pages are made in a worker, which has no document
  resolve: { ...baseConfig.resolve, conditions: ['worker', ...defaultClientConditions] },
  plugins: [baseConfig.plugins, engineFiles(engine)],
  worker: { format: 'es', plugins: () => baseConfig.plugins ?? [] },
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: Infinity,
    target: ['chrome111', 'safari16.4', 'firefox128'],
    rolldownOptions: {
      ...baseConfig.build?.rolldownOptions,
      input: ['index.html', 'frame.html'].map((file) => path.join(app, file)),
    },
  },
});

/** The website that a new project starts from, for the Builder. */
function writeTemplate(out: string) {
  const { files, binaries } = readProject(path.dirname(engineFolder));
  fs.writeFileSync(path.join(out, 'template.json'), JSON.stringify({ texts: files, assets: Object.keys(binaries) }));
  for (const [file, bytes] of Object.entries(binaries)) {
    const target = path.join(out, 'template', file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
}

export async function writeOnline(out: string): Promise<string> {
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0 && !fs.existsSync(path.join(out, HEADERS))) {
    throw new UserError(`${out} contains files that PRISM did not make, so nothing was changed there. Choose a new or empty folder.`);
  }
  const builder = path.join(engineFolder, 'builder');
  const engine = await buildEngine();
  await build(appBuild(fs.existsSync(path.join(builder, 'index.html')) ? builder : settings, out, engine));
  writeTemplate(out);
  fs.copyFileSync(path.join(settings, HEADERS), path.join(out, HEADERS));

  return out;
}
