// Makes a new folder with a PRISM 2 website from the folder or zip file of a PRISM 1 website.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BundleError } from '../bundle/index.ts';
import { limit } from '../bundle/open.ts';
import { listZip } from '../bundle/unzip.ts';
import { countFindings, describeReport, isMade, migrate, MigrationError } from '../migrate/index.ts';
import { runCheck } from './check.ts';
import { isInside } from './content.ts';
import { UserError } from './user-error.ts';

const prism = fileURLToPath(new URL('../../', import.meta.url));

/** What a website needs besides its content */
const PRISM_FILES = ['.github', '.gitignore', '.nvmrc', 'AGENTS.md', 'CHANGELOG.md', 'CLAUDE.md', 'LICENSE', 'README.md', 'README_cn.md', 'engine', 'eslint.config.mjs', 'package-lock.json', 'package.json', 'tests', 'tsconfig.json'];
const WORKFLOW = '.github/workflows/deploy.yml';
const REPORTS = { 'MIGRATION.md': 'en', 'MIGRATION_cn.md': 'zh' } as const;

interface Repository {
  files: Record<string, Uint8Array>;
  /** Links that lead nowhere, or back to a folder around them */
  left: string[];
}

function readFolder(folder: string): Repository {
  const files: Repository['files'] = {};
  const left: string[] = [];
  const read = (inside: string, around: string[]) => {
    const here = fs.realpathSync(path.join(folder, inside));
    if (around.includes(here)) {
      left.push(inside);
      return;
    }
    for (const entry of fs.readdirSync(here)) {
      const name = inside ? `${inside}/${entry}` : entry;
      if (isMade(`${name}/`)) continue;
      const stats = fs.statSync(path.join(folder, name), { throwIfNoEntry: false });
      if (stats?.isDirectory()) read(name, [...around, here]);
      else if (stats?.isFile()) files[name] = fs.readFileSync(path.join(folder, name));
      else left.push(name);
    }
  };
  read('', []);
  return { files, left };
}

async function readZip(file: string): Promise<Repository> {
  const list = listZip(fs.readFileSync(file)).filter((packed) => !isMade(packed.path));
  const files = list.filter((packed) => !packed.isLink);
  limit(files);
  return {
    files: Object.fromEntries(await Promise.all(files.map(async (packed) => [packed.path, await packed.read()] as const))),
    left: list.filter((packed) => packed.isLink).map((packed) => packed.path),
  };
}

/** The real place of a path whose last folders may not exist yet. */
function realPath(place: string): string {
  return fs.existsSync(place) ? fs.realpathSync(place) : path.join(realPath(path.dirname(place)), path.basename(place));
}

function checkTarget(old: string, out: string) {
  const advice = 'Choose another one, for example: --out ../my-new-website';
  const [from, to] = [realPath(old), realPath(out)];
  if (from === to || isInside(from, to)) throw new UserError(`${out} is in the folder of the old website, which stays as it is. ${advice}`);
  if (!fs.existsSync(out)) return;
  if (!fs.statSync(out).isDirectory() || fs.readdirSync(out).some((name) => name !== '.DS_Store')) throw new UserError(`${out} is not empty, so nothing was written. ${advice}`);
}

function write(folder: string, name: string, content: string | Uint8Array) {
  const file = path.join(folder, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

const textIn = (files: Repository['files'], name: string) => {
  const found = Object.keys(files).filter((file) => file === name || file.endsWith(`/${name}`)).sort((a, b) => a.length - b.length)[0];
  return found === undefined ? undefined : new TextDecoder().decode(files[found]);
};

/** A website that was published with every push stays so. */
function publishOnPush(out: string, branches: string[]) {
  const file = path.join(out, WORKFLOW);
  const text = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, text.replace(/^on:\n(?:\s*#.*\n)*(?: {2}push:\n(?: {3,}.*\n)*)?/m, `on:\n  push:\n    branches: [${branches.map((branch) => JSON.stringify(branch)).join(', ')}]\n`));
}

export interface MoveResult {
  out: string;
  /** What to print */
  text: string;
}

/** Writes the new website. The old one is only read. */
export async function moveSite({ from, out }: { from: string; out?: string }): Promise<MoveResult> {
  const stats = fs.statSync(from, { throwIfNoEntry: false });
  if (!stats) throw new UserError(`There is no file or folder ${from}`);
  const target = out ?? `${from.replace(/\.zip$/i, '')}-prism2`;
  checkTarget(from, target);

  let old: Repository;
  let result: ReturnType<typeof migrate>;
  try {
    old = stats.isDirectory() ? readFolder(from) : await readZip(from);
    result = migrate(old.files);
  } catch (error) {
    throw error instanceof BundleError || error instanceof MigrationError ? new UserError(error.message) : error;
  }

  for (const name of PRISM_FILES) {
    if (fs.existsSync(path.join(prism, name))) fs.cpSync(path.join(prism, name), path.join(target, name), { recursive: true });
  }
  if (result.publishOnPush) publishOnPush(target, result.publishOnPush);
  if (old.left.length > 0) result.report.findings.push({ code: 'left-files', params: { files: old.left.join(', ') } });
  const readme = textIn(old.files, 'README.md');
  if (readme && !/^\W*PRISM\b/m.test(readme.slice(0, 600))) write(target, 'README.md', readme);

  for (const [name, text] of Object.entries(result.files)) write(target, name, text);
  for (const [name, bytes] of Object.entries(result.publicFiles)) write(target, `public/${name}`, bytes);
  for (const [name, locale] of Object.entries(REPORTS)) write(target, name, describeReport(result.report, locale));

  const { done, look, todo } = countFindings(result.report);
  const check = runCheck({ root: target });
  return {
    out: target,
    text: [
      `Your website is in ${target}. The old one was not changed.`,
      `\nTaken over with a change: ${done}. By a rule, please look: ${look}. Not taken over, please decide: ${todo}.\nMIGRATION.md in the new folder says what and where (in Chinese: MIGRATION_cn.md).`,
      `\nCheck of the content:\n${check.text}`,
      `\nNext:\n  cd ${JSON.stringify(target)}\n  npm ci\n  npm run dev`,
    ].join('\n'),
  };
}

/** Whether a folder holds a website of PRISM 1, which had its code in src/. */
export const isOldSite = (root: string) =>
  fs.existsSync(path.join(root, 'content/config.toml')) && !fs.existsSync(path.join(root, 'engine/cli.mjs')) && fs.existsSync(path.join(root, 'src/app/layout.tsx'));
