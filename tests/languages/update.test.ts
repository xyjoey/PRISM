import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packSite, packUpdate, type Engine } from '../../engine/bundle/index.ts';
import { drawSite } from '../writing/site.ts';

const engine: Engine = { assets: { scripts: ['prism/a.js'], styles: [] }, files: { 'prism/a.js': new Uint8Array(1) }, generate: (files) => drawSite(files).pages };
const pack = (files: Record<string, string>, binaries = {}) => packSite({ files: { ...drawSite.site, ...files }, binaries }, engine);

test('an update for a website that gives up a language deletes its folder', async () => {
  const both = await pack({});
  const one = await pack({ 'content/config.toml': drawSite.site['content/config.toml'].replace('enabled = true', 'enabled = false') });
  assert.ok(both.files['zh/cv/index.html'] && both.files['zh/404.html']);
  assert.deepEqual(packUpdate(both.manifest, one).remove, ['zh/']);
});

test('a file with the name of a language stops the website, and pages replace files in such a folder', async () => {
  await assert.rejects(pack({}, { 'public/zh': new Uint8Array(1) }), { name: 'BundleError', message: /same name as the page/ });
  const { notes } = await pack({}, { 'public/zh/index.html': new Uint8Array(1), 'public/zh/map.png': new Uint8Array(1) });
  assert.deepEqual(notes.find(({ code }) => code === 'file-is-page')?.files, ['zh/index.html']);
});
