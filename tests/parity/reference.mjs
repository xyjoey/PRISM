// Builds sites with PRISM 1.3.4, the release that the engine has to match.
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { project, work } from './folders.mjs';

const VERSION = 'v1.3.4';
const run = promisify(execFile);

/** Returns a folder with the source of 1.3.4 and its installed packages. */
export function prepareReference() {
  if (process.env.PRISM_PARITY_REF) return path.resolve(process.env.PRISM_PARITY_REF);

  const folder = path.join(work, VERSION);
  // npm writes this file last
  if (fs.existsSync(path.join(folder, 'node_modules/.package-lock.json'))) return folder;

  const git = (...args) => execFileSync('git', ['-C', project, ...args], { stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1e8 });
  try {
    git('rev-parse', '--verify', '--quiet', `${VERSION}^{commit}`);
  } catch {
    throw new Error(`The tag ${VERSION} is missing here. Run "git fetch --tags" and try again.`);
  }

  console.log(`Installing PRISM ${VERSION} into ${path.relative(project, folder)}/ (once)`);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  execFileSync('tar', ['-x', '-C', folder], { input: git('archive', VERSION) });
  execFileSync('npm', ['ci', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: folder, stdio: 'inherit' });
  return folder;
}

const isContent = (name) => /^content(_[\w-]+)?$/.test(name) || name === 'public';

function buildKey(site) {
  const hash = createHash('sha256').update(fs.readFileSync(import.meta.filename)).update(site.base);
  const files = fs.readdirSync(site.folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());

  for (const file of files.map((entry) => path.join(entry.parentPath, entry.name)).sort()) {
    hash.update(path.relative(site.folder, file)).update(fs.readFileSync(file));
  }

  // Pages show the day of the build when last_updated is missing, and papers without a year get the current one
  const config = fs.readFileSync(path.join(site.folder, 'content/config.toml'), 'utf8');
  const day = new Date().toDateString();
  hash.update(/^\s*last_updated/m.test(config) ? day.slice(-4) : day);

  return `${site.name}-${hash.digest('hex').slice(0, 12)}`;
}

/** Runs "next build" for a site and returns the folder with the finished pages. */
export async function buildReference(reference, site) {
  const key = buildKey(site);
  const finished = path.join(work, 'reference', key);
  if (fs.existsSync(finished)) return finished;

  const copy = path.join(work, 'build', key);
  fs.rmSync(copy, { recursive: true, force: true });
  fs.mkdirSync(copy, { recursive: true });

  for (const name of fs.readdirSync(reference)) {
    if (isContent(name) || ['.git', '.next', 'node_modules', 'out'].includes(name)) continue;
    fs.cpSync(path.join(reference, name), path.join(copy, name), { recursive: true });
  }
  for (const name of fs.readdirSync(site.folder).filter(isContent)) {
    fs.cpSync(path.join(site.folder, name), path.join(copy, name), { recursive: true });
  }
  fs.symlinkSync(path.join(reference, 'node_modules'), path.join(copy, 'node_modules'));

  if (site.base !== '/') {
    const file = path.join(copy, 'next.config.ts');
    const config = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, config.replace('trailingSlash: true,', `trailingSlash: true,\n  basePath: '${site.base.slice(0, -1)}',`));
  }

  try {
    await run(path.join(copy, 'node_modules/.bin/next'), ['build', '--no-lint'], {
      cwd: copy,
      env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1' },
      maxBuffer: 1e8,
    });
  } catch (error) {
    throw new Error(`PRISM ${VERSION} cannot build "${site.name}":\n${error.stdout ?? ''}${error.stderr ?? error}`);
  }

  fs.mkdirSync(path.dirname(finished), { recursive: true });
  for (const old of fs.readdirSync(path.dirname(finished))) {
    if (old.slice(0, -13) === site.name) fs.rmSync(path.join(path.dirname(finished), old), { recursive: true, force: true });
  }
  fs.renameSync(path.join(copy, 'out'), finished);
  fs.rmSync(copy, { recursive: true, force: true });
  return finished;
}
