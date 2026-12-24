// Two versions of PRISM and a website that was made with the first one.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { prepareRelease } from '../../engine/node/release.ts';
import { makeFolder, makeProject, read, replace, repository, write } from '../node/project.ts';

const parts = ['engine', 'docs', '.github', 'package.json', 'package-lock.json', 'AGENTS.md', 'CLAUDE.md', 'CHANGELOG.md', 'README.md', 'tsconfig.json', 'eslint.config.mjs', '.nvmrc', '.gitignore', '.gitattributes', 'tests/node/project.ts'];

export function git(folder: string, ...args: string[]): string {
  return execFileSync('git', ['-C', folder, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' });
}

export function commit(folder: string, message = 'Change') {
  git(folder, 'add', '-A');
  git(folder, 'commit', '-qm', message);
}

const copy = (from: string, to: string) => fs.cpSync(from, to, { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
const linkPackages = (folder: string) => fs.symlinkSync(fs.realpathSync(path.join(repository, 'node_modules')), path.join(folder, 'node_modules'), 'junction');

export const OLD = '9.0.0';
export const NEW = '9.1.0';

/** PRISM 9.1.0 in a folder, and how to make projects from PRISM 9.0.0 */
export async function makeVersions() {
  const next = makeFolder();
  for (const part of parts) copy(path.join(repository, part), path.join(next, part));
  git(next, 'init', '-q');
  commit(next, 'Before');
  write(next, 'engine/site/NotFound.tsx', `${read(next, 'engine/site/NotFound.tsx')}// One\n`);
  commit(next);
  await prepareRelease(next, OLD);
  commit(next, OLD);

  // Somebody can copy the repository between two versions
  const old = makeFolder();
  copy(next, old);
  fs.rmSync(path.join(old, '.git'), { recursive: true });
  write(next, 'engine/site/NotFound.tsx', `${read(next, 'engine/site/NotFound.tsx')}// Two\n`);
  commit(next);
  fs.copyFileSync(path.join(next, 'engine/site/NotFound.tsx'), path.join(old, 'engine/site/NotFound.tsx'));

  replace(next, 'engine/site/components/layout/Footer.tsx', '🚀', '🛰️');
  write(next, 'engine/site/new.ts', 'export {};\n');
  fs.rmSync(path.join(next, 'engine/site/announcer.ts'));
  replace(next, 'engine/site/client.tsx', "import { useAnnouncer } from './announcer';\n", 'const useAnnouncer = (page: PageData) => void page;\n');
  write(next, 'AGENTS.md', `${read(next, 'AGENTS.md')}\nNew advice.\n`);
  for (const page of ['All-fields', '全部字段']) write(next, `docs/wiki/${page}.md`, `${read(next, `docs/wiki/${page}.md`)}\nA new field.\n`);
  write(next, 'docs/wiki/New-page.md', 'New\n');
  fs.rmSync(path.join(next, 'docs/wiki/Home.md'));
  write(next, 'README.md', 'New README\n');
  write(next, '.github/workflows/deploy.yml', `${read(next, '.github/workflows/deploy.yml')}# New\n`);
  write(next, '.github/workflows/ci.yml', `${read(next, '.github/workflows/ci.yml')}# New\n`);
  write(next, 'CHANGELOG.md', `# CHANGELOG\n\n## v${NEW}\n- The footer has a satellite.\n\n## v${OLD}\n- Old news.\n`);
  commit(next);
  await prepareRelease(next, NEW);
  commit(next, NEW);

  /** A website of somebody who has used the template, without git */
  const makeSite = () => {
    const root = makeProject();
    copy(old, root);
    linkPackages(root);
    write(root, 'README.md', 'My website\n');
    return root;
  };
  return { next, makeSite };
}

/** Contents of all files, without the folders that are made again and again */
export function snapshot(folder: string, below = ''): Record<string, string> {
  return Object.fromEntries(fs.readdirSync(path.join(folder, below), { withFileTypes: true }).filter((entry) => !entry.isSymbolicLink() && !['node_modules', '.git', '.prism', 'out'].includes(entry.name)).flatMap((entry) => {
    const name = path.posix.join(below, entry.name);
    return entry.isDirectory() ? Object.entries(snapshot(folder, name)) : [[name, fs.readFileSync(path.join(folder, name), 'latin1')]];
  }));
}
