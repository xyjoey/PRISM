import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zipSync } from 'fflate';
import { openZip } from '../../engine/online/transfer.ts';
import { checkContent } from '../../engine/schema/index.ts';
import { oldSite } from '../migrate/old-site.ts';

test('a website of PRISM 1 is moved when somebody opens it in the Builder', async () => {
  const more = { 'src/components/Map.tsx': 'export const Map = () => <p>Where I was</p>;\n', 'node_modules/next/index.js': 'x' };
  const packed = Object.fromEntries(Object.entries({ ...oldSite, ...more }).map(([path, text]) => [`site-main/${path}`, new TextEncoder().encode(text)]));
  const { files, moved, online } = await openZip(new Blob([zipSync(packed)]));

  assert.equal(online, undefined);
  assert.ok(Object.keys(files.texts).every((path) => path.startsWith('content')), Object.keys(files.texts).join());
  assert.match(files.texts['content/config.toml'], /avatar_position/);
  assert.deepEqual(Object.keys(files.assets), ['public/ada.jpg']);
  assert.deepEqual(checkContent(files.texts, { publicFiles: { 'ada.jpg': 1 } }).filter(({ severity }) => severity === 'error'), []);
  assert.match(moved!.report.en, /src\/components\/Map\.tsx/);
  assert.match(moved!.report.zh, /旧网站/);
});
