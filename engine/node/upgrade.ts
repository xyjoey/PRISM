// Replaces PRISM in a project by another version, and leaves everything of the owner alone.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { changesBetween, compareVersions, ENGINE, planUpgrade, type Files, type Plan } from '../upgrade/index.ts';
import { version as installed } from '../version.ts';
import { freeName, listTop, unsavedFiles, writeBackup } from './backup.ts';
import { listFiles } from './content.ts';
import { download, findLatest, readFolder, readLocal, REPOSITORY } from './release-source.ts';
import { HalfwayError, swap } from './swap.ts';
import { UserError } from './user-error.ts';

/** The folder that this engine is in */
const project = path.resolve(import.meta.dirname, '../..');

interface UpgradeOptions {
  root: string;
  /** A version such as 2.1.0. The newest one if left out. */
  to?: string;
  /** A folder or zip file with PRISM in it, instead of a download */
  from?: string;
  /** Only say what would happen */
  dryRun?: boolean;
}

const list = (title: string, files: string[]) => (files.length > 0 ? `${title}\n${files.map((file) => `  ${file}`).join('\n')}` : '');
const paragraphs = (...texts: string[]) => texts.filter(Boolean).join('\n\n');

function askToSave(files: string[]): UserError {
  const shown = files.length > 10 ? [...files.slice(0, 10), `and ${files.length - 10} more`] : files;
  return new UserError(paragraphs(
    list('These files have changes that are not committed yet, so nothing was upgraded:', shown),
    'Commit them first, so that you can always go back: in GitHub Desktop, or with\n  git add -A\n  git commit -m "Before the upgrade"\nThen start the upgrade again.',
  ));
}

function run(command: string, args: string[], cwd: string) {
  const { status, stdout, stderr, error } = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { ok: status === 0, output: `${stdout ?? ''}${stderr ?? ''}${error?.message ?? ''}`.trim() };
}

const prism = (root: string, ...args: string[]) => run(process.execPath, [path.join(root, 'engine/cli.mjs'), ...args], root);

function npmInstall(folder: string) {
  const args = ['install', '--no-audit', '--no-fund', '--loglevel=error'];
  // npm tells its scripts where it is. On Windows it cannot be started by its name alone.
  const npm = process.env.npm_execpath;
  if (npm?.endsWith('.js')) return run(process.execPath, [npm, ...args], folder);
  return process.platform === 'win32' ? run('cmd.exe', ['/d', '/s', '/c', 'npm', ...args], folder) : run('npm', args, folder);
}

/** Scripts, and names such as 论文.md: git and GitHub only pack files with this mark in a way that a Mac can unpack. */
const isExecutable = (file: string) => /\.sh$|[^\0-\x7f]/.test(file);

/** Builds the website with the new version in a folder of its own, before anything in the project changes. */
function prepare(root: string, next: string, { write, remove, needsInstall, to }: Plan) {
  for (const [file, bytes] of Object.entries(write)) {
    fs.mkdirSync(path.dirname(path.join(next, file)), { recursive: true });
    fs.writeFileSync(path.join(next, file), bytes, { mode: isExecutable(file) ? 0o777 : 0o666 });
  }
  // Whatever else is there can be needed too, such as data for a component or a script that package.json names
  for (const { name, isFolder } of listTop(root)) {
    const [from, to] = [path.join(root, name), path.join(next, name)];
    if (remove.includes(name) || fs.existsSync(to)) continue;
    // Components find the packages next to them, so they have to be where the new ones are
    if (name === 'custom') fs.cpSync(from, to, { recursive: true, dereference: true, filter: (file) => fs.existsSync(file) });
    // "junction" needs no special rights on Windows
    else if (isFolder) fs.symlinkSync(from, to, 'junction');
    else fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE);
  }

  if (needsInstall) {
    console.log('Installing the packages of the new version ...');
    const { ok, output } = npmInstall(next);
    if (!ok) throw new UserError(`The packages of PRISM ${to} could not be installed, so nothing was changed. npm says why:\n\n${output}`);
  } else {
    fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(next, 'node_modules'), 'junction');
  }

  console.log('Building your website with it, to see whether it works ...');
  const { ok, output } = prism(next, 'build');
  if (!ok) throw new UserError(`PRISM ${to} cannot build your website as it is, so nothing was changed. Correct this and start the upgrade again:\n\n${output}`);
}

/** What the owner has to know about files that both sides have changed. */
function describe({ changed, kept, keptScripts, replacedPackages, to }: Plan, folder: string, isDone: boolean): string {
  return paragraphs(
    list(`You have changed or added these files of PRISM. ${isDone ? `The new version has replaced them, and yours are in ${folder}/` : `The new version replaces them, and yours go to ${folder}/`}:`, changed),
    changed.some((file) => file.startsWith(ENGINE)) ? 'Look first whether content/config.toml, content/custom.css or a component in custom/ can do the same. They stay when you upgrade.' : '',
    list(`You have changed these files, so they stay as they are. The new ones are at ${REPOSITORY}/tree/v${to}:`, kept),
    list('You have changed these commands in package.json, so they stay as they are:', keptScripts),
    list('PRISM needs other versions of these packages than you had set in package.json:', replacedPackages),
  );
}

async function findNext({ to, from }: Pick<UpgradeOptions, 'to' | 'from'>): Promise<Files | undefined> {
  if (from !== undefined) return readLocal(from);

  const wanted = to?.replace(/^v/, '') ?? (await findLatest());
  if (wanted === undefined) throw new UserError(`No version was found at ${REPOSITORY}/releases, so nothing was changed.`);
  if (to === undefined ? compareVersions(wanted, installed) <= 0 : wanted === installed) return undefined;

  console.log(`Downloading PRISM ${wanted} ...`);
  return download(wanted);
}

/** Prints what it does. Throws an error, with everything as it was, if the new version does not work. */
export async function upgrade({ root, to, from, dryRun }: UpgradeOptions) {
  if (fs.realpathSync(root) !== fs.realpathSync(project)) throw new UserError(`Start the upgrade in the folder of your website, which is ${project}`);
  const unsaved = unsavedFiles(root);
  if (!dryRun && unsaved?.length) throw askToSave(unsaved);

  const next = await findNext({ to, from });
  if (!next) return console.log(to ? `You have PRISM ${installed} already.` : `You have PRISM ${installed}, and there is no newer version.`);

  const ownCode = listFiles(path.join(root, 'custom')).filter((file) => /\.[cm]?[jt]sx?$/.test(file)).map((file) => fs.readFileSync(path.join(root, 'custom', file), 'utf8')).join('\n');
  const plan = await planUpgrade(readFolder(root), next, { installed, ownCode });
  const news = changesBetween(new TextDecoder().decode(next['CHANGELOG.md']), plan.from, plan.to);
  const changesFolder = freeName(root, 'my-changes');

  if (dryRun) {
    const facts = `You have PRISM ${plan.from}, and this is ${plan.to}. ${plan.needsInstall ? 'It needs other packages, which npm downloads. ' : ''}Your content, public/, custom/ and README stay as they are.`;
    return console.log(paragraphs(facts, news, describe(plan, changesFolder, false), `Nothing was changed. To upgrade, run the same command without --check.`));
  }

  // On the same disk, so that files can be moved at once
  fs.mkdirSync(path.join(root, '.prism'), { recursive: true });
  const work = fs.mkdtempSync(path.join(root, '.prism/upgrade-'));
  const [folder, old] = ['next', 'old'].map((name) => path.join(work, name));
  let backup: string | undefined;
  let isHalfway = false;
  let isStopped = false;
  // Without this, Ctrl+C would end the program before it can clean up
  process.once('SIGINT', () => { isStopped = true; });
  /** Signals that came during other work arrive a moment later. */
  const stopIfAsked = async () => {
    await setTimeout(50);
    if (isStopped) throw new UserError('The upgrade was stopped, and nothing was changed.');
  };
  try {
    prepare(root, folder, plan);
    if (!unsaved) backup = writeBackup(root, plan.from);
    await stopIfAsked();

    for (const file of plan.changed) {
      fs.mkdirSync(path.dirname(path.join(root, changesFolder, file)), { recursive: true });
      fs.copyFileSync(path.join(root, file), path.join(root, changesFolder, file));
    }
    const beside = Object.keys(plan.write).filter((file) => !file.startsWith(ENGINE));
    // npm has completed the lock file, if there was something to install
    const replace = [ENGINE.slice(0, -1), ...beside, ...(plan.needsInstall ? ['node_modules'] : [])];
    swap({ root, next: folder, old, replace, remove: plan.remove });
  } catch (error) {
    isHalfway = error instanceof HalfwayError;
    if (isHalfway) throw error;
    for (const file of [changesFolder, ...(backup ? [backup] : [])]) fs.rmSync(path.join(root, file), { recursive: true, force: true });
    await stopIfAsked();
    throw error;
  } finally {
    if (!isHalfway) fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }

  const goBack = backup
    ? `Your whole website as it was before is in ${backup}. To go back, unpack it into a new folder, run "npm ci" in there and go on with that folder. Delete the zip when you do not need it.`
    : `Then commit the upgrade, for example with\n  git add -A\n  git commit -m "Upgrade PRISM to ${plan.to}"\nTo go back instead, run "git stash -u" and then "npm ci".`;
  console.log(paragraphs(
    '',
    `PRISM ${plan.to} is installed. You had ${plan.from}. Your content was not touched.`,
    news,
    describe(plan, changesFolder, true),
    prism(root, 'check').output,
    `Look at your website with "npm run dev". ${goBack}`,
  ));
}
