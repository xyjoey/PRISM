// The commands for taking an old repository over to PRISM 2, as people paste them. A line that fails must not publish half a website.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';

const commandsOf = (page: string) => {
  const text = fs.readFileSync(path.resolve(import.meta.dirname, '../../docs/wiki', page), 'utf8');
  return [...text.matchAll(/^```bash\n((?:cp|git) [^]*?)^```/gm)].map(([, commands]) => commands).join('');
};
const commands = commandsOf('Move-from-PRISM-1.md');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-move-'));
const [github, old, site] = ['github.git', 'my-old-website', 'my-new-website'].map((name) => path.join(folder, name));
const who = { GIT_AUTHOR_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'ada@example.com', GIT_COMMITTER_NAME: 'Ada', GIT_COMMITTER_EMAIL: 'ada@example.com' };
const env = { ...process.env, ...who, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_CEILING_DIRECTORIES: folder };

function git(...args: string[]): string {
  const { status, stdout, stderr } = spawnSync('git', args, { env, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  return stdout;
}
const publish = () => spawnSync('bash', ['-c', commands], { cwd: site, env, encoding: 'utf8' });
const online = () => git('-C', github, 'ls-tree', '-r', '--name-only', 'HEAD').trim().split('\n');
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

describe('moving a repository to PRISM 2', { skip: process.platform === 'win32' }, () => {
  after(() => fs.rmSync(folder, { recursive: true, force: true }));

  test('is the same in both languages', () => {
    assert.match(commands, /git push/);
    assert.equal(commandsOf('从旧版迁移.md'), commands);
  });

  test('publishes nothing when the old folder is not found', () => {
    git('init', '--quiet', '--bare', github);
    git('clone', '--quiet', github, old);
    write(path.join(old, 'src/app/layout.tsx'), 'code');
    write(path.join(old, 'content/bio.md'), 'Old');
    git('-C', old, 'add', '--all');
    git('-C', old, 'commit', '--quiet', '--message', 'PRISM 1');
    git('-C', old, 'push', '--quiet', 'origin', 'HEAD');
    write(path.join(old, 'content/bio.md'), 'Not committed');
    write(path.join(site, 'engine/cli.mjs'), 'engine');
    write(path.join(site, 'content/bio.md'), 'New');

    fs.renameSync(old, `${old}-elsewhere`);
    assert.notEqual(publish().status, 0);
    fs.renameSync(`${old}-elsewhere`, old);
    assert.deepEqual(online(), ['content/bio.md', 'src/app/layout.tsx']);
  });

  test('replaces all files, keeps the history, and leaves the old folder alone', () => {
    const { status, stderr } = publish();
    assert.equal(status, 0, stderr);
    assert.deepEqual(online(), ['content/bio.md', 'engine/cli.mjs']);
    assert.equal(git('-C', github, 'show', 'HEAD:content/bio.md'), 'New');
    assert.equal(git('-C', github, 'show', 'HEAD~1:content/bio.md'), 'Old');
    assert.equal(fs.readFileSync(path.join(old, 'content/bio.md'), 'utf8'), 'Not committed');
  });
});
