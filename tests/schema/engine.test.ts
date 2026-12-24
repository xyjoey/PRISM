import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { renderBuild } from '../../engine/node/vite-config.ts';
import { checkContent } from '../../engine/schema/index.ts';
import type { generate as Generate } from '../../engine/site/render.tsx';
import { files, publicFiles, type Files } from './example-site.ts';

// The check has to report everything that stops the engine or replaces a page by “not found”. So it is compared here
// with what the engine really does when single fields are gone or hold something else.
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-schema-'));
let generate: typeof Generate;

before(async () => {
  await build(renderBuild(folder));
  ({ generate } = await import(pathToFileURL(path.join(folder, 'render.js')).href));
});
after(() => fs.rmSync(folder, { recursive: true, force: true }));

const assets = { scripts: ['site.js'], styles: ['site.css'] };

/** Why the engine cannot build all pages of the site, if it cannot. */
function failure(site: Files): string | undefined {
  // Expected mistakes would fill the test output
  const { error, warn } = console;
  console.error = console.warn = () => {};
  try {
    const pages = generate(site, assets, { base: '/' });
    const missing = Object.keys(pages).find((page) => !/(^|\/)404/.test(page) && pages[page].includes('"view":"not-found"'));
    return missing && `${missing} says “not found”`;
  } catch (thrown) {
    return String(thrown);
  } finally {
    Object.assign(console, { error, warn });
  }
}

function compare(site: Files, change: string) {
  const reason = failure(site);
  const isReported = checkContent(site, { publicFiles }).some(({ severity }) => severity === 'error');
  if (reason) assert.ok(isReported, `${change} is not reported, but: ${reason}`);
}

test('the engine builds the example site', () => {
  assert.equal(failure(files), undefined);
});

const tomlFiles = Object.keys(files).filter((file) => file.endsWith('.toml'));

describe('whatever stops the engine is reported', () => {
  test('when a line is gone', () => {
    for (const file of Object.keys(files)) {
      const lines = files[file].split('\n');
      lines.forEach((line, index) => {
        if (line.trim()) compare({ ...files, [file]: lines.toSpliced(index, 1).join('\n') }, `${file} without “${line}”`);
      });
    }
  });

  test('when a value is of another kind', () => {
    const values = ['""', '"text"', '5', 'true', '2025-11-18', '[]', '["one", "two"]', '[1]', '{ en = "text" }', '[{ en = "text" }]'];

    for (const file of tomlFiles) {
      const lines = files[file].split('\n');
      lines.forEach((line, index) => {
        const [, key] = line.match(/^(\w+) = /) ?? [];
        if (!key) return;
        for (const value of values) compare({ ...files, [file]: lines.with(index, `${key} = ${value}`).join('\n') }, `${file}, line ${index + 1}: ${key} = ${value}`);
      });
    }
  });

  test('when a block has another name or another kind', () => {
    for (const file of tomlFiles) {
      const lines = files[file].split('\n');
      lines.forEach((line, index) => {
        const [, open, name, close] = line.match(/^(\[+)([\w.]+)(\]+)$/) ?? [];
        if (!name) return;
        for (const other of [`${open}other${close}`, open === '[' ? `[[${name}]]` : `[${name}]`]) {
          compare({ ...files, [file]: lines.with(index, other).join('\n') }, `${file}, line ${index + 1}: ${other}`);
        }
      });
    }
  });

  test('when a file is gone, empty or starts with a byte order mark', () => {
    for (const file of Object.keys(files)) {
      const rest = Object.fromEntries(Object.entries(files).filter(([name]) => name !== file));
      compare(rest, `no ${file}`);
      compare({ ...files, [file]: '' }, `empty ${file}`);
      compare({ ...files, [file]: `\uFEFF${files[file]}` }, `${file} with a mark`);
    }
  });
});
