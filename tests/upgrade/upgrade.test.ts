import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { listZip } from '../../engine/bundle/unzip.ts';
import { writeBackup } from '../../engine/node/backup.ts';
import { swap } from '../../engine/node/swap.ts';
import { makeFolder, prism, read, replace, write } from '../node/project.ts';
import { commit, git, makeVersions, NEW, OLD, snapshot } from './repository.ts';

let next: string;
let makeSite: () => string;
before(async () => {
  ({ next, makeSite } = await makeVersions());
});

const run = (root: string, args: string[], env?: Record<string, string>) => prism(root, args, env, path.join(root, 'engine/cli.mjs'));
const upgrade = (root: string, args: string[] = [], env?: Record<string, string>) => run(root, ['upgrade', '--from', next, ...args], env);
const exists = (root: string, file: string) => fs.existsSync(path.join(root, file));

describe('an upgrade', () => {
  test('replaces PRISM and keeps everything of the owner', async () => {
    const root = makeSite();
    replace(root, 'content/bio.md', 'I write', 'I still write');
    write(root, 'data/笔记.json', '{ "year": 1843 }\n');
    write(root, 'custom/sections/Hello.tsx', "import { Markdown, type SectionProps } from '@/custom';\nimport notes from '../../data/笔记.json';\nexport default ({ content }: SectionProps) => <><p>{notes.year}</p><Markdown content={content!} /></>;\n");
    write(root, 'custom/sections/Unfinished.tsx', 'export default <p\n');
    fs.symlinkSync('/nowhere/at/all', path.join(root, 'custom/broken-link'));
    fs.symlinkSync('/nowhere/at/all', path.join(root, 'broken-link'));
    write(root, 'content/about.toml', `${read(root, 'content/about.toml')}\n[[sections]]\ntype = "custom"\ncomponent = "Hello"\ncontent = "Hello from me"\n`);
    write(root, 'engine/site/NotFound.tsx', read(root, 'engine/site/NotFound.tsx').replace('404', 'Oh no'));
    write(root, 'engine/site/mine.ts', 'export const mine = 1;\n');
    replace(root, '.github/workflows/deploy.yml', 'name: Deploy to GitHub Pages', 'name: My website');
    fs.rmSync(path.join(root, 'tests'), { recursive: true });
    write(root, 'docs/wiki/All-fields.md', 'I know them all.\n');
    write(root, 'docs/wiki/My-notes.md', 'Mine\n');
    // As git on Windows does it
    write(root, 'AGENTS.md', read(root, 'AGENTS.md').replaceAll('\n', '\r\n'));
    const packageFile = JSON.parse(read(root, 'package.json'));
    packageFile.name = 'my-site';
    packageFile.scripts.publish = 'echo publish';
    packageFile.scripts.build += ' --base me';
    write(root, 'package.json', JSON.stringify(packageFile, null, 2));
    const before = snapshot(root);

    const { code, output } = await upgrade(root);
    assert.equal(code, 0, output);
    assert.equal((await run(root, ['--version'])).output.trim(), NEW);

    const after = snapshot(root);
    for (const file of Object.keys(before).filter((name) => /^(content|public|custom|README|docs\/wiki\/My-notes|\.github\/workflows\/deploy)/.test(name))) assert.equal(after[file], before[file], file);
    const newOnes = snapshot(next);
    for (const file of Object.keys(newOnes).filter((name) => /^(engine\/|docs\/|AGENTS|CHANGELOG|\.github\/workflows\/ci)/.test(name))) assert.equal(after[file], newOnes[file], file);
    assert.ok(!exists(root, 'engine/site/announcer.ts') && !exists(root, 'docs/wiki/Home.md') && !exists(root, 'tests'));
    assert.deepEqual(fs.readdirSync(path.join(root, 'my-changes/docs/wiki')), ['All-fields.md']);

    assert.deepEqual(fs.readdirSync(path.join(root, 'my-changes/engine/site')).sort(), ['NotFound.tsx', 'mine.ts'], 'and nothing that PRISM itself has changed');
    assert.match(read(root, 'my-changes/engine/site/NotFound.tsx'), /Oh no/);
    assert.match(output, /my-changes\/:\n {2}docs\/wiki\/All-fields\.md\n {2}engine\/site\/NotFound\.tsx\n {2}engine\/site\/mine\.ts\n/);
    assert.match(output, /stay as they are\. The new ones are at .*v9\.1\.0:\n {2}\.github\/workflows\/deploy\.yml\n\n/);
    assert.match(output, /The footer has a satellite/);
    assert.doesNotMatch(output, /Old news/);

    const merged = JSON.parse(read(root, 'package.json'));
    assert.deepEqual([merged.name, merged.version, merged.scripts.publish, merged.scripts.build], ['my-site', NEW, 'echo publish', 'node engine/cli.mjs build --base me']);
    assert.match(output, /commands in package\.json.*\n {2}build\n/);
    assert.equal(JSON.parse(read(root, 'package-lock.json')).packages[''].version, NEW);

    const zip = `before-upgrade-${OLD}.zip`;
    const saved = Object.fromEntries(await Promise.all(listZip(fs.readFileSync(path.join(root, zip))).map(async (file) => [file.path, Buffer.from(await file.read()).toString('latin1')])));
    assert.deepEqual(saved, before, 'the zip file has everything as it was');
    // The one of macOS stops at names in Chinese if the zip seems to come from DOS
    if (spawnSync('unzip', ['-v']).status === 0) {
      const folder = makeFolder();
      const { status, stderr } = spawnSync('unzip', ['-q', path.join(root, zip), '-d', folder], { encoding: 'utf8' });
      assert.equal(status, 0, stderr);
      assert.deepEqual(snapshot(folder), before);
    }

    const built = await run(root, ['build']);
    assert.equal(built.code, 0, built.output);
    assert.match(read(root, 'out/index.html'), /I still write[^]*1843[^]*Hello from me[^]*🛰️/u);
    assert.deepEqual(fs.readdirSync(path.join(root, '.prism')).filter((name) => name.startsWith('upgrade-')), []);
  });

  test('only reports a file of the owner when PRISM has a new one', async () => {
    const root = makeSite();
    replace(root, '.github/workflows/deploy.yml', 'name: Deploy to GitHub Pages', 'name: My website');
    assert.equal((await upgrade(root)).code, 0);
    const { code, output } = await upgrade(root);
    assert.equal(code, 0, output);
    assert.doesNotMatch(output, /deploy\.yml/);
    assert.match(read(root, '.github/workflows/deploy.yml'), /^name: My website/m);
  });

  test('leaves no damaged zip behind when a file cannot be saved', () => {
    const root = makeFolder();
    write(root, 'a.txt', 'one');
    write(root, 'b.txt', 'two');
    fs.chmodSync(path.join(root, 'b.txt'), 0);
    // Nothing is forbidden to an administrator, and Windows knows no such files
    if (process.platform !== 'win32' && process.getuid?.() !== 0) assert.throws(() => writeBackup(root, OLD), { code: 'EACCES' });
    assert.deepEqual(fs.readdirSync(root).sort(), ['a.txt', 'b.txt']);
  });

  test('does not start when npm has kept an option for itself', async () => {
    const root = makeSite();
    const before = snapshot(root);
    for (const [args, env, command] of [
      [[], { npm_config_check: 'true' }, '--check'],
      [['9.1.0'], { npm_config_to: 'true' }, '--to 9.1.0'],
      [[], { npm_config_from: 'my.zip', npm_config_check: 'true' }, '--from my.zip --check'],
    ] as const) {
      const { code, output } = await run(root, ['upgrade', ...args], { npm_lifecycle_event: 'upgrade', ...env });
      assert.equal(code, 1);
      assert.ok(output.includes(`\n  npm run upgrade -- ${command}\n`), output);
    }
    assert.deepEqual(snapshot(root), before);

    // npm drops the place of --out, so the folder that is there already is the old one
    for (const places of [['./content', '../new site'], ['../new site', './content']]) {
      const { output } = await run(root, ['migrate', ...places], { npm_lifecycle_event: 'migrate', npm_config_out: 'true' });
      assert.ok(output.includes('\n  npm run migrate -- ./content --out "../new site"\n'), output);
    }
  });

  test('uses git where there is one, and asks for a commit first', async () => {
    const root = makeSite();
    git(root, 'init', '-q');
    commit(root);
    write(root, 'content/bio.md', 'Not saved yet.\n');
    const before = snapshot(root);
    const refused = await upgrade(root);
    assert.equal(refused.code, 1);
    assert.match(refused.output, /not committed yet.*\n {2}content\/bio\.md\n/);
    assert.deepEqual(snapshot(root), before);

    commit(root);
    const { code, output } = await upgrade(root);
    assert.equal(code, 0, output);
    assert.ok(!fs.readdirSync(root).some((name) => /my-changes|\.zip$/.test(name)));
    const changed = git(root, 'status', '--porcelain', '-uall').trim().split('\n').map((line) => line.trim().split(' ').at(-1)!);
    assert.deepEqual(changed.filter((file) => !/^(engine\/|"?docs\/wiki\/|package(-lock)?\.json$|AGENTS\.md$|CHANGELOG\.md$|\.github\/workflows\/(ci|deploy)\.yml$)/.test(file)), []);
    assert.doesNotMatch(git(root, 'diff', '--summary'), /mode change/, 'pages with a Chinese name may still be run, without which unzip on a Mac stops at them');
  });

  test('changes nothing if the new version cannot build the website', async () => {
    const root = makeSite();
    write(root, 'custom/sections/Old.tsx', "import useAnnouncer from '@/announcer';\nexport default () => <p>{typeof useAnnouncer}</p>;\n");
    write(root, 'content/about.toml', `${read(root, 'content/about.toml')}\n[[sections]]\ntype = "custom"\ncomponent = "Old"\n`);
    const before = snapshot(root);
    const { code, output } = await upgrade(root);
    assert.equal(code, 1);
    assert.match(output, /cannot build your website as it is, so nothing was changed[^]*custom\/sections\/Old\.tsx, line 1: There is no file "@\/announcer"/);
    assert.deepEqual(snapshot(root), before);
    assert.equal((await run(root, ['--version'])).output.trim(), OLD);
  });

  test('can only say what it would do', async () => {
    const root = makeSite();
    write(root, 'engine/site/mine.ts', 'export const mine = 1;\n');
    const before = snapshot(root);
    const { code, output } = await upgrade(root, ['--check']);
    assert.equal(code, 0, output);
    assert.match(output, /You have PRISM 9\.0\.0, and this is 9\.1\.0[^]*satellite[^]*mine\.ts[^]*Nothing was changed/);
    assert.deepEqual(snapshot(root), before);
  });

  test('installs other packages with npm, next to the old ones', async () => {
    const root = makeSite();
    const other = path.join(makeFolder(), 'next');
    fs.cpSync(next, other, { recursive: true });
    for (const file of ['package.json', 'package-lock.json']) {
      const data = JSON.parse(read(other, file));
      (data.packages?.[''] ?? data).dependencies.zod = '^5.0.0';
      if (data.packages) data.packages['node_modules/zod'].version = '5.0.0';
      write(other, file, JSON.stringify(data));
    }
    const npm = path.join(makeFolder(), 'npm.js');
    const packages = JSON.stringify(fs.realpathSync(path.join(root, 'node_modules')));
    // npm reads the first one, and package.json can name the second
    write(root, '.npmrc', 'registry=https://mirror.example/\n');
    write(root, 'scripts/fonts.mjs', '');
    write(path.dirname(npm), 'npm.js', `for (const file of ['.npmrc', 'scripts/fonts.mjs']) require('node:fs').statSync(file); require('node:fs').symlinkSync(${packages}, 'node_modules', 'junction'); require('node:fs').writeFileSync('package-lock.json', '{"by":"npm"}');`);
    const { code, output } = await run(root, ['upgrade', '--from', other], { npm_execpath: npm });
    assert.equal(code, 0, output);
    assert.equal(read(root, 'package-lock.json'), '{"by":"npm"}');

    write(path.dirname(npm), 'npm.js', 'console.error("no network"); process.exit(1);');
    const second = makeSite();
    const before = snapshot(second);
    const failed = await run(second, ['upgrade', '--from', other], { npm_execpath: npm });
    assert.equal(failed.code, 1);
    assert.match(failed.output, /could not be installed, so nothing was changed[^]*no network/);
    assert.deepEqual(snapshot(second), before);
  });
});

test('files are swapped all together or not at all', () => {
  const root = makeFolder();
  const work = makeFolder();
  write(root, 'engine/a.ts', 'old');
  write(root, 'AGENTS.md', 'old');
  write(root, 'gone.txt', 'old');
  write(work, 'next/engine/a.ts', 'new');
  const places = { root, next: path.join(work, 'next'), old: path.join(work, 'old') };

  assert.throws(() => swap({ ...places, replace: ['engine', 'AGENTS.md'], remove: ['gone.txt'] }), { name: 'UserError', message: /Nothing was changed/ });
  assert.deepEqual(snapshot(root), { 'engine/a.ts': 'old', 'AGENTS.md': 'old', 'gone.txt': 'old' });

  write(work, 'next/AGENTS.md', 'new');
  swap({ ...places, replace: ['engine', 'AGENTS.md'], remove: ['gone.txt'] });
  assert.deepEqual(snapshot(root), { 'engine/a.ts': 'new', 'AGENTS.md': 'new' });
});
