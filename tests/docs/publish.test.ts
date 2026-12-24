// The script that copies docs/wiki to the Wiki must never lose what people wrote there.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';

const script = path.resolve(import.meta.dirname, '../../.github/publish-wiki.sh');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-wiki-'));
const [pages, wiki, person] = ['pages', 'wiki.git', 'person'].map((name) => path.join(folder, name));
const env = { ...process.env, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };

function run(command: string, ...args: string[]) {
  const { status, stdout, stderr } = spawnSync(command, args, { env, encoding: 'utf8' });
  return { code: status, output: stdout + stderr };
}
function git(...args: string[]): string {
  const { code, output } = run('git', ...args);
  assert.equal(code, 0, output);
  return output;
}
const publish = () => run('bash', script, pages, wiki);
const write = (name: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(pages, name)), { recursive: true });
  fs.writeFileSync(path.join(pages, name), text);
};
const onWiki = () => git('-C', wiki, '-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'HEAD').trim().split('\n');
const textOf = (name: string) => git('-C', wiki, 'show', `HEAD:${name}`);

/** Somebody writes on the Wiki itself. */
function edit(name: string, text: string) {
  fs.rmSync(person, { recursive: true, force: true });
  git('clone', '--quiet', wiki, person);
  fs.writeFileSync(path.join(person, name), text);
  git('-C', person, 'add', '--all');
  git('-C', person, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', 'commit', '--quiet', '--message', 'Edit');
  git('-C', person, 'push', '--quiet', 'origin', 'HEAD');
}

describe('publishing the Wiki', { skip: process.platform === 'win32' }, () => {
  after(() => fs.rmSync(folder, { recursive: true, force: true }));

  test('says what to do when the Wiki has no page yet', () => {
    write('Home.md', 'Home');
    const { code, output } = publish();
    assert.equal(code, 1);
    assert.match(output, /::error::.*create the first page/);
  });

  test('copies pages in all languages and pictures', () => {
    git('init', '--quiet', '--bare', wiki);
    edit('Home.md', 'First page');
    write('首页.md', '首页');
    write('images/a.webp', 'picture');
    const { code, output } = publish();
    assert.equal(code, 0, output);
    assert.match(output, /::warning::"Home\.md" was changed on the Wiki/);
    assert.deepEqual(onWiki().sort(), ['Home.md', 'images/a.webp', '首页.md'].sort());
    assert.equal(textOf('Home.md'), 'Home');
  });

  test('does nothing without a change', () => {
    const { code, output } = publish();
    assert.equal(code, 0, output);
    assert.match(output, /up to date/);
  });

  test('deletes its own old pages and keeps those of people', () => {
    write('Old.md', 'Old');
    publish();
    edit('Mine.md', 'By hand');
    edit('首页.md', 'By hand, too');
    fs.rmSync(path.join(pages, 'Old.md'));
    fs.rmSync(path.join(pages, '首页.md'));
    const { code, output } = publish();
    assert.equal(code, 0, output);
    assert.deepEqual(onWiki().sort(), ['Home.md', 'Mine.md', 'images/a.webp', '首页.md'].sort());
    assert.match(output, /::warning::"Mine\.md" is only on the Wiki and stays/);
    assert.match(output, /::warning::"首页\.md" is only on the Wiki and stays/);
  });
});
