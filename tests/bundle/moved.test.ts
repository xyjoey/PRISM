import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zipSync } from 'fflate';
import { packProject, packSite } from '../../engine/bundle/index.ts';
import { onlineOf, openZip } from '../../engine/online/transfer.ts';
import { checkContent } from '../../engine/schema/index.ts';
import { oldSite } from '../migrate/old-site.ts';
import { engine, makeProject } from './site.ts';

test('a website of PRISM 1 is moved when somebody opens it in the Builder', async () => {
  const more = { 'src/components/Map.tsx': 'export const Map = () => <p>Where I was</p>;\n', 'node_modules/next/index.js': 'x' };
  const packed = Object.fromEntries(Object.entries({ ...oldSite, ...more }).map(([path, text]) => [`site-main/${path}`, new TextEncoder().encode(text)]));
  const { files, moved } = await openZip(new Blob([zipSync(packed)]));

  assert.equal(files.manifest, undefined);
  assert.ok(Object.keys(files.texts).every((path) => path.startsWith('content')), Object.keys(files.texts).join());
  assert.match(files.texts['content/config.toml'], /avatar_position/);
  assert.deepEqual(Object.keys(files.assets), ['public/ada.jpg']);
  assert.deepEqual(checkContent(files.texts, { publicFiles: { 'ada.jpg': 1 } }).filter(({ severity }) => severity === 'error'), []);
  assert.match(moved!.report.en, /src\/components\/Map\.tsx/);
  assert.match(moved!.report.zh, /旧网站/);
});

test('the website that was opened is remembered with the files, and in a copy of them', async () => {
  const site = await packSite(makeProject(), engine);
  const { files } = await openZip(new Blob([site.zip as BlobPart]));
  assert.deepEqual(onlineOf(files)?.site, site.manifest.site);

  const copy = await openZip(new Blob([packProject(makeProject(), onlineOf(files)) as BlobPart]));
  assert.deepEqual(onlineOf(copy.files)?.site, site.manifest.site);
  assert.equal((await openZip(new Blob([packProject(makeProject()) as BlobPart]))).files.manifest, undefined);
  assert.equal(onlineOf({ manifest: '{"format":99,"prism":"9.0.0","site":{}}' }), undefined);
});
