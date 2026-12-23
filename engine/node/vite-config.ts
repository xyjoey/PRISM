import path from 'node:path';
import tailwind from '@tailwindcss/postcss';
import react from '@vitejs/plugin-react';
import type { InlineConfig } from 'vite';

const engine = path.resolve(import.meta.dirname, '..');
const project = path.dirname(engine);
const site = (file: string) => path.join(engine, 'site', file);

/** Engine assets go here. It has no leading underscore, because GitHub Pages can drop such folders. */
export const ASSET_FOLDER = 'prism';

export const baseConfig: InlineConfig = {
  configFile: false,
  root: project,
  base: './',
  publicDir: false,
  plugins: [react()],
  css: { postcss: { plugins: [tailwind()] } },
  resolve: {
    alias: [
      { find: /^@\//, replacement: `${project}/src/` },
      { find: 'next/link', replacement: site('Link.tsx') },
      { find: 'next/image', replacement: site('Image.tsx') },
      { find: 'next/navigation', replacement: site('navigation.ts') },
      { find: /^fs$/, replacement: site('files.ts') },
      { find: /^path$/, replacement: site('path.ts') },
    ],
  },
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        // Libraries carry directives such as "use client", which mean nothing here
        if (log.code !== 'MODULE_LEVEL_DIRECTIVE') handler(level, log);
      },
    },
  },
  define: {
    'process.env.NEXT_PUBLIC_BASE_PATH': '""',
    'process.cwd': 'String',
  },
};

/** The script and styles that visitors download. */
export const clientBuild = (outDir: string): InlineConfig => ({
  ...baseConfig,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    manifest: 'manifest.json',
    // Same browsers as Tailwind CSS 4
    target: ['chrome111', 'safari16.4', 'firefox128'],
    // Tailwind has already minified the styles
    cssMinify: false,
    assetsInlineLimit: 0,
    rolldownOptions: {
      ...baseConfig.build?.rolldownOptions,
      input: site('client.tsx'),
      output: {
        entryFileNames: `${ASSET_FOLDER}/site-[hash].js`,
        chunkFileNames: `${ASSET_FOLDER}/[name]-[hash].js`,
        assetFileNames: `${ASSET_FOLDER}/[name]-[hash][extname]`,
      },
    },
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
    rolldownOptions: {
      ...baseConfig.build?.rolldownOptions,
      input: site('render.tsx'),
      preserveEntrySignatures: 'strict',
      output: { entryFileNames: 'render.js' },
    },
  },
});
