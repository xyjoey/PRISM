// Writes baseline.json from the 1.x releases in the history of this repository: node engine/migrate/make-baseline.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const target = new URL('./baseline.json', import.meta.url);
writeFileSync(target, '{"releases":[],"files":{},"lines":{}}');
const { fingerprint, lineFingerprint } = await import('./baseline.ts');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 28 });
const tags = git('tag', '--list', 'v1.*', '--sort=version:refname').trim().split('\n');
const commits = git('rev-list', tags.at(-1)).trim().split('\n');
const isText = (path) => /\.(tsx?|mjs|css|toml|md|bib|json|yml|svg)$/.test(path) && path !== 'package-lock.json';

const files = {};
const lines = {};
for (const commit of commits) {
  const bit = tags.findIndex((tag) => git('rev-parse', `${tag}^{commit}`).trim() === commit);
  for (const path of git('ls-tree', '-r', '-z', '--name-only', commit).split('\0').filter(isText)) {
    const text = git('show', `${commit}:${path}`);
    const id = fingerprint(text);
    files[path] ??= {};
    files[path][id] = (files[path][id] ?? 0) | (bit < 0 ? 0 : 1 << bit);
    if (/^(src|content[^/]*)\/|config\.\w+$|^package\.json$/.test(path)) {
      lines[path] ??= new Set();
      text.split('\n').filter((line) => /[\p{L}\p{N}]/u.test(line)).forEach((line) => lines[path].add(lineFingerprint(line)));
    }
  }
}

writeFileSync(target, `${JSON.stringify({ releases: tags.map((tag) => tag.slice(1)), files, lines: Object.fromEntries(Object.entries(lines).map(([path, own]) => [path, [...own].join('')])) })}\n`);
