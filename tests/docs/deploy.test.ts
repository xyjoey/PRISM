// The first job of deploy.yml decides whether a website is published. It must never skip one because of a short failure at GitHub.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { parse } from 'yaml';

const workflow = parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../.github/workflows/deploy.yml'), 'utf8'));
const script: string = workflow.jobs.settings.steps.find(({ id }: { id?: string }) => id === 'source').run;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-deploy-'));

/** Runs the job with a "gh" that gives this answer about GitHub Pages. */
function decide(answer: string, code: number, event = 'push') {
  fs.writeFileSync(path.join(folder, 'gh'), `#!/bin/sh\necho '${answer}' >&${code === 0 ? 1 : 2}\nexit ${code}\n`, { mode: 0o755 });
  const [result, summary] = ['output', 'summary'].map((name) => path.join(folder, name));
  fs.writeFileSync(result, '');
  const { status, stdout } = spawnSync('bash', ['-e', '-c', script], {
    encoding: 'utf8',
    env: { PATH: `${folder}${path.delimiter}${process.env.PATH}`, GITHUB_REPOSITORY: 'ada/homepage', GITHUB_SERVER_URL: 'https://github.com', GITHUB_EVENT_NAME: event, GITHUB_OUTPUT: result, GITHUB_STEP_SUMMARY: summary },
  });
  return { status, stdout, isOn: fs.readFileSync(result, 'utf8') === 'is-on=true\n' };
}

describe('publishing on GitHub Pages', { skip: process.platform === 'win32' }, () => {
  after(() => fs.rmSync(folder, { recursive: true, force: true }));

  test('goes on when GitHub Actions is the source', () => {
    assert.deepEqual(decide('workflow', 0), { status: 0, stdout: '', isOn: true });
  });

  test('is left out after a push when Pages is switched off or shows a branch', () => {
    for (const [answer, code] of [['gh: Not Found (HTTP 404)', 1], ['legacy', 0]] as const) {
      const { status, stdout, isOn } = decide(answer, code);
      assert.deepEqual([status, isOn], [0, false]);
      assert.match(stdout, /::notice::.*ada\/homepage\/settings\/pages/);
      assert.equal(decide(answer, code, 'workflow_dispatch').status, 1);
    }
  });

  test('fails when GitHub does not answer', () => {
    const { status, stdout, isOn } = decide('gh: Server Error (HTTP 502)', 1);
    assert.deepEqual([status, isOn], [1, false]);
    assert.match(stdout, /HTTP 502[^]*::error::GitHub did not answer/);
  });
});
