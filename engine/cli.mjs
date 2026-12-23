#!/usr/bin/env node
import path from 'node:path';
import { parseArgs } from 'node:util';

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 18)) {
  console.error(`PRISM needs Node.js 22.18 or newer. This is ${process.versions.node}.`);
  process.exit(1);
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'out' },
    base: { type: 'string', default: process.env.PRISM_BASE },
    port: { type: 'string', default: '3000' },
  },
});
const root = process.cwd();
const [command] = positionals;

if (command === 'build') {
  const { buildEngine, normalizeBase, writeSite } = await import('./node/build.ts');
  const start = performance.now();
  const pages = writeSite(await buildEngine(), { root, out: path.resolve(root, values.out), base: normalizeBase(values.base) });
  console.log(`Built ${pages.length} pages into ${values.out}/ in ${((performance.now() - start) / 1000).toFixed(1)} s`);
} else {
  console.log('Usage: prism build [--out out] [--base /my-repo/]');
  process.exitCode = command ? 1 : 0;
}
