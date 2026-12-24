import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { writeZip } from '../../engine/bundle/zip.ts';
import { download, findLatest } from '../../engine/node/release-source.ts';
import { fileId } from '../../engine/upgrade/files.ts';
import { mergeLock, mergePackage, type PackageFile } from '../../engine/upgrade/package-file.ts';
import { changesBetween, compareVersions } from '../../engine/upgrade/versions.ts';
import { version } from '../../engine/version.ts';
import { read, repository } from '../node/project.ts';

const bytes = (text: string) => new TextEncoder().encode(text);

test('the engine, package.json and the lists of a release have the same version', () => {
  assert.equal(JSON.parse(read(repository, 'package.json')).version, version);
  const lock = JSON.parse(read(repository, 'package-lock.json'));
  assert.deepEqual([lock.version, lock.packages[''].version], [version, version]);
  // Without it, an upgrade takes every file for one that the owner has changed
  if (!version.includes('-')) assert.equal(JSON.parse(read(repository, 'engine/upgrade/known.json')).version, version, 'run: node engine/node/release.ts');
});

test('all packages come from the registry of npm, which everyone can reach', () => {
  // npm writes the mirror of whoever ran it into this file
  const { packages } = JSON.parse(read(repository, 'package-lock.json')) as { packages: Record<string, { resolved?: string }> };
  const others = Object.values(packages).map(({ resolved }) => resolved).filter((address) => address && !address.startsWith('https://registry.npmjs.org/'));
  assert.deepEqual(others, []);
});

test('versions are in the right order', () => {
  const versions = ['1.3.4', '2.0.0-alpha.0', '2.0.0-beta.2', '2.0.0-beta.10', '2.0.0', '2.0.1', '2.9.0', '2.10.0', '10.0.0'];
  assert.deepEqual([...versions].reverse().sort(compareVersions), versions);
  assert.equal(compareVersions('v2.1.0', '2.1.0'), 0);
});

test('only the changes since the installed version are shown', () => {
  const changelog = '# CHANGELOG\n\n## v2.2.0 (unreleased)\n- C\n\n## v2.1.0 on May 1, 2027\n- B\n- B2\n\n## v2.0.0 on Jan 1, 2027\n- A\n';
  assert.equal(changesBetween(changelog, '2.0.0', '2.1.0'), '## v2.1.0 on May 1, 2027\n- B\n- B2');
  assert.equal(changesBetween(changelog, '2.0.0-beta.1', '2.2.0').match(/^- /gm)!.length, 4);
  assert.equal(changesBetween('', '2.0.0', '2.1.0'), '');
});

test('files have the ids that git gives them, whichever line ends they have', async () => {
  // printf 'one\ntwo\n' | git hash-object --stdin
  const id = '814f4a422927b82f5f8a43f8fab6d3839e3983f2'.slice(0, 10);
  assert.equal(await fileId(bytes('one\ntwo\n')), id);
  assert.equal(await fileId(bytes('one\r\ntwo\r\n')), id);
  assert.notEqual(await fileId(bytes('one\r\ntwo\0')), await fileId(bytes('one\ntwo\0')), 'pictures and fonts are not text');
});

const known = { scripts: { build: ['next build', 'prism build'], export: ['next export'] }, dependencies: { react: ['^18.0.0', '^19.0.0'], motion: ['^1.0.0'], clsx: ['^2.0.0'] } };
const next = { version: '2.1.0', type: 'module', scripts: { build: 'prism build --all', dev: 'prism dev' }, dependencies: { react: '^20.0.0' }, devDependencies: { vite: '^9.0.0' }, overrides: { katex: '$katex' }, engines: { node: '>=24' } };
const mine = {
  name: 'ada', version: '2.0.0', private: true,
  scripts: { build: 'prism build', dev: 'prism dev --port 4000', export: 'next export', publish: 'rsync out' },
  dependencies: { react: '19.0.1', motion: '^1.0.0', clsx: '^2.0.0', leaflet: '^1.9.0' },
  devDependencies: { vite: '^8.0.0' },
  overrides: { katex: '0.16.0', leaflet: '$leaflet' },
};

test('package.json gets the packages of PRISM and keeps those of the owner', () => {
  const { file, keptScripts, replacedPackages } = mergePackage(mine, next, { installed: '2.0.0', known, isUsed: (name) => name === 'motion' });
  assert.deepEqual(file, {
    name: 'ada', version: '2.1.0', private: true, type: 'module', engines: { node: '>=24' },
    scripts: { build: 'prism build --all', dev: 'prism dev --port 4000', publish: 'rsync out' },
    dependencies: { leaflet: '^1.9.0', motion: '^1.0.0', react: '^20.0.0' },
    devDependencies: { vite: '^9.0.0' },
    overrides: { katex: '$katex', leaflet: '$leaflet' },
  });
  assert.deepEqual(keptScripts, ['dev']);
  assert.deepEqual(replacedPackages, ['react', 'vite']);
  assert.equal(mergePackage({ ...mine, version: '7.0.0' }, next, { installed: '2.0.0', known, isUsed: () => false }).file.version, '7.0.0', 'the own count of versions stays');
});

test('npm is only needed when packages are different', () => {
  const lock = (react: string, more = {}) => ({ version: '2.0.0', packages: { '': {}, 'node_modules/react': { version: react }, ...more } });
  const plain = { name: 'ada', version: '2.1.0', dependencies: { react: '^20.0.0' }, devDependencies: {} };
  const merge = (merged: PackageFile, own: { file: PackageFile; lock?: ReturnType<typeof lock>; isUntouched: boolean }, react = '20.0.0') => mergeLock(merged, own, { file: plain, lock: lock(react) });

  assert.deepEqual(merge(plain, { file: plain, lock: lock('20.0.0'), isUntouched: true }), {
    needsInstall: false,
    lock: { name: 'ada', version: '2.1.0', packages: { '': { name: 'ada', version: '2.1.0', dependencies: { react: '^20.0.0' }, devDependencies: {} }, 'node_modules/react': { version: '20.0.0' } } },
  });
  assert.equal(merge(plain, { file: plain, lock: lock('20.0.0'), isUntouched: true }, '20.0.1').needsInstall, true);
  assert.equal(merge(plain, { file: plain, isUntouched: false }).needsInstall, true);

  const withMap = { ...plain, dependencies: { leaflet: '^1.9.0', react: '^20.0.0' } };
  const ownLock = lock('20.0.0', { 'node_modules/leaflet': { version: '1.9.4' } });
  const kept = merge(withMap, { file: withMap, lock: ownLock, isUntouched: false }, '20.0.1');
  assert.deepEqual([kept.needsInstall, 'node_modules/leaflet' in kept.lock.packages], [false, true]);
  assert.equal(merge(withMap, { file: { ...withMap, dependencies: { leaflet: '^1.9.0', react: '^19.0.0' } }, lock: ownLock, isUntouched: false }).needsInstall, true);
});

test('versions come from the releases on GitHub', async () => {
  const zip = writeZip({ 'PRISM-2.1.0/engine/cli.mjs': bytes('cli'), 'PRISM-2.1.0/package.json': bytes('{}'), 'PRISM-2.1.0/content/bio.md': bytes('John Doe'), 'PRISM-2.1.0/README.md': bytes('PRISM') });
  const server = createServer(({ url }, response) => {
    if (url === '/PRISM/releases/latest') response.writeHead(302, { location: '/PRISM/releases/tag/v2.1.0' }).end();
    else if (url === '/none/releases/latest') response.writeHead(302, { location: '/none/releases' }).end();
    else if (url?.startsWith('/PRISM/archive/refs/tags/v2.1.')) response.writeHead(200).end(url.includes('2.1.0') ? zip : zip.subarray(0, 100));
    else response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  assert.equal(await findLatest(`${address}/PRISM`), '2.1.0');
  assert.equal(await findLatest(`${address}/none`), undefined);
  assert.deepEqual(Object.keys(await download('2.1.0', `${address}/PRISM`)).sort(), ['engine/cli.mjs', 'package.json'], 'only what belongs to PRISM');
  await assert.rejects(download('2.1.1', `${address}/PRISM`), { name: 'UserError', message: /download was cut off/ });
  await assert.rejects(download('3.0.0', `${address}/PRISM`), { name: 'UserError', message: /There is no PRISM 3\.0\.0/ });

  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(findLatest(address), { name: 'UserError', message: /could not be reached/ });
});
