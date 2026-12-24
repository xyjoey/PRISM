import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { zipSync } from 'fflate';
import { moveSite } from '../../engine/node/migrate.ts';
import { oldSite } from './old-site.ts';

let folder: string;
const at = (name: string) => path.join(folder, name);

const list = (place: string): string[] => (fs.readdirSync(place, { recursive: true }) as string[]).filter((name) => fs.statSync(path.join(place, name)).isFile()).map((name) => name.replaceAll(path.sep, '/')).sort();
const contents = (place: string) => Object.fromEntries(list(place).map((name) => [name, fs.readFileSync(path.join(place, name), 'utf8')]));

before(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-migrate-'));
  const files = { ...oldSite, '.github/workflows/nextjs.yml': 'on:\n  push:\n    branches: \n      - main\n  workflow_dispatch:\njobs:\n  site:\n    uses: actions/deploy-pages@v4\n', 'README.md': '# PRISM\n', 'public/papers/out/plan.pdf': 'a plan', 'out/index.html': 'x' };
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(at(`old/${name}`)), { recursive: true });
    fs.writeFileSync(at(`old/${name}`), text);
  }
});
after(() => fs.rmSync(folder, { recursive: true, force: true }));

test('writes a complete website next to the old one and leaves the old one alone', async () => {
  const earlier = contents(at('old'));
  const { out, text } = await moveSite({ from: at('old') });

  assert.equal(out, at('old-prism2'));
  assert.deepEqual(contents(at('old')), earlier);
  for (const name of ['package.json', 'engine/cli.mjs', 'content/bio.md', 'public/ada.jpg', 'MIGRATION.md', 'MIGRATION_cn.md']) assert.ok(fs.existsSync(path.join(out, name)), name);
  assert.ok(!fs.existsSync(path.join(out, '.github/workflows/nextjs.yml')), 'the website is not published twice');
  assert.deepEqual(list(path.join(out, 'public')), ['ada.jpg', 'papers/out/plan.pdf']);
  assert.match(text, /npm ci/);
  assert.match(text, /no errors/i);
});

test('follows links to folders, but not in a circle', async () => {
  fs.mkdirSync(at('talks'));
  fs.writeFileSync(at('talks/engine.pdf'), 'slides');
  fs.cpSync(at('old'), at('linked'), { recursive: true });
  fs.symlinkSync(at('talks'), at('linked/public/talks'));
  fs.symlinkSync(at('linked'), at('linked/public/round'));
  const { out } = await moveSite({ from: at('linked') });
  assert.deepEqual(list(path.join(out, 'public')), ['ada.jpg', 'papers/out/plan.pdf', 'talks/engine.pdf']);
  assert.match(fs.readFileSync(path.join(out, 'MIGRATION.md'), 'utf8'), /nothing was copied: public\/round/);
});

test('takes a zip file as GitHub makes it', async () => {
  const files = Object.fromEntries(Object.entries(oldSite).map(([name, text]) => [`site-main/${name}`, new TextEncoder().encode(text)]));
  fs.writeFileSync(at('site.zip'), zipSync(files));
  const { out } = await moveSite({ from: at('site.zip'), out: at('from-zip') });
  assert.equal(fs.readFileSync(path.join(out, 'content/bio.md'), 'utf8'), oldSite['content/bio.md']);
});

test('refuses folders that are in use', async () => {
  fs.mkdirSync(at('full'));
  fs.writeFileSync(at('full/mine.txt'), 'mine');
  await assert.rejects(moveSite({ from: at('old'), out: at('full') }), /not empty/);
  assert.deepEqual(list(at('full')), ['mine.txt']);
  for (const out of ['old', 'old/new/one']) await assert.rejects(moveSite({ from: at('old'), out: at(out) }), /in the folder of the old website|not empty/);
  assert.equal(fs.existsSync(at('old/new')), false);
  await assert.rejects(moveSite({ from: at('nothing') }), /There is no file or folder/);
});
