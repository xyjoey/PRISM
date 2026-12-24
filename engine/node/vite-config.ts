import path from 'node:path';
import tailwind from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import { normalizePath, type InlineConfig, type Plugin, type PluginOption } from 'vite';
import { UserError } from './user-error.ts';

const engine = path.resolve(import.meta.dirname, '..');
const project = path.dirname(engine);
const site = (file: string) => path.join(engine, 'site', file);
/** In a replacement, a single $ would stand for something else. */
const siteAlias = `${normalizePath(engine).replaceAll('$', '$$$$')}/site/`;

// Vite reads paths as web addresses, where these two signs end the path
if (/[#?]/.test(project)) throw new UserError(`PRISM cannot work in a folder with # or ? in its path. Please rename the folder: ${project}`);

export const CACHE_FOLDER = path.join(project, '.prism');

/** Engine assets go here. It has no leading underscore, because GitHub Pages can drop such folders. */
export const ASSET_FOLDER = 'prism';

/** Styles for formulas */
export const MATH_ENTRY = 'node_modules/katex/dist/katex-swap.min.css';

/** Styles and fonts of KaTeX. A website without formulas does without this folder. */
export const MATH_FOLDER = `${ASSET_FOLDER}/math/`;

const isMathFile = (name: string) => /^(?:math\.|katex)/i.test(name);

/** All browsers that PRISM supports take the smallest format, WOFF2. */
const onlyWoff2: Plugin = {
  name: 'prism-woff2',
  enforce: 'pre',
  transform: (code, id) => (id.includes(MATH_ENTRY) ? code.replace(/,url\([^)]+\.(?:woff|ttf)\) format\("[^"]+"\)/g, '') : undefined),
};

export const baseConfig: InlineConfig = {
  configFile: false,
  root: project,
  base: './',
  publicDir: false,
  // Fast Refresh would run the entry file a second time, and with it the start of the whole page
  plugins: [react({ refreshExclude: [/\/node_modules\//, /\/engine\/site\/client\.tsx$/] }), onlyWoff2],
  css: { postcss: { plugins: [tailwind({ optimize: true })] } },
  resolve: { alias: [{ find: /^@\//, replacement: siteAlias }] },
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        // Libraries carry directives such as "use client", which mean nothing here
        if (log.code !== 'MODULE_LEVEL_DIRECTIVE') handler(level, log);
      },
    },
  },
};

/** The script and styles that visitors download. */
export const clientBuild = (outDir: string): InlineConfig => ({
  ...baseConfig,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: Infinity,
    manifest: 'manifest.json',
    // Same browsers as Tailwind CSS 4
    target: ['chrome111', 'safari16.4', 'firefox128'],
    // Tailwind has already minified the styles
    cssMinify: false,
    assetsInlineLimit: 0,
    rolldownOptions: {
      ...baseConfig.build?.rolldownOptions,
      input: { client: site('client.tsx'), math: path.join(project, MATH_ENTRY) },
      output: {
        entryFileNames: `${ASSET_FOLDER}/site-[hash].js`,
        chunkFileNames: `${ASSET_FOLDER}/[name]-[hash].js`,
        assetFileNames: ({ names: [name] }) => `${isMathFile(name) ? MATH_FOLDER : `${ASSET_FOLDER}/`}[name]-[hash][extname]`,
      },
    },
  },
});

/** Address of the engine's own files while developing. The rest of the site keeps its real addresses. */
export const DEV_BASE = '/@prism/';

const ignoredFolders = ['.prism', 'out'].map((name) => path.join(project, name));

/** Serves the engine from its sources, and swaps components and styles in the open page. */
export const devServer = (plugins: PluginOption, port: number): InlineConfig => ({
  ...baseConfig,
  plugins: [baseConfig.plugins, plugins],
  mode: 'development',
  logLevel: 'warn',
  clearScreen: false,
  appType: 'custom',
  base: DEV_BASE,
  cacheDir: path.join(CACHE_FOLDER, 'dev'),
  envDir: false,
  optimizeDeps: { entries: ['engine/site/client.tsx'] },
  server: {
    host: '127.0.0.1',
    port,
    watch: { ignored: (file) => ignoredFolders.includes(path.resolve(file)) },
  },
});

/** generate(), as one file that runs in Node and in browsers. */
export const renderBuild = (outDir: string): InlineConfig => ({
  ...baseConfig,
  logLevel: 'warn',
  resolve: { ...baseConfig.resolve, conditions: ['worker', 'module', 'browser', 'production'] },
  build: {
    outDir,
    emptyOutDir: true,
    chunkSizeWarningLimit: Infinity,
    rolldownOptions: {
      ...baseConfig.build?.rolldownOptions,
      input: site('render.tsx'),
      preserveEntrySignatures: 'strict',
      output: { entryFileNames: 'render.js' },
    },
  },
});
