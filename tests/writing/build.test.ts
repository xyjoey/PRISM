import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { before, test } from 'node:test';
import { buildEngine, writeSite, type Engine } from '../../engine/node/build.ts';
import { listFiles } from '../../engine/node/content.ts';
import { makeProject, read, replace, write } from '../node/project.ts';

let engine: Engine;
before(async () => {
  engine = await buildEngine();
});

const build = (root: string) => writeSite(engine, { root, out: path.join(root, 'out'), base: '/' });
const downloads = (root: string, page: string) => [...read(root, `out/${page}`).matchAll(/(?:src|href)="[./]*(prism\/[^"]+)"/g)].map(([, file]) => file);

test('visitors of a site without formulas and code download nothing for them', () => {
  const root = makeProject();
  build(root);

  const files = listFiles(path.join(root, 'out/prism'));
  assert.deepEqual(files.filter((file) => /math|katex/i.test(file)), []);
  assert.equal(files.filter((file) => file.endsWith('.js')).length, 1);
  assert.deepEqual(downloads(root, 'cv/index.html').map((file) => path.extname(file)), ['.css', '.js']);

  const script = read(root, `out/${downloads(root, 'cv/index.html')[1]}`);
  // Words that only the parser, KaTeX and the highlighter contain
  assert.doesNotMatch(script, /micromark|mathTextSequence|katex-error|hljs-/);
});

test('formulas bring their styles and fonts, to pages that have some', () => {
  const root = makeProject();
  write(root, 'content/cv.md', 'The formula $x^2$');
  build(root);

  const [, math] = downloads(root, 'cv/index.html');
  assert.match(math, /^prism\/math\/.+\.css$/);
  const fonts = [...read(root, `out/${math}`).matchAll(/url\(([^)]+)\)/g)].map(([, file]) => file);
  assert.ok(fonts.length > 10 && fonts.every((file) => file.endsWith('.woff2') && fs.existsSync(path.join(root, 'out/prism/math', file))));
  assert.ok(!downloads(root, 'index.html').includes(math));
});

test('files for search engines are written, but those of the owner count', () => {
  const root = makeProject();
  replace(root, 'content/config.toml', '[site]\n', '[site]\nurl = "https://ada.example.org"\n');
  write(root, 'public/robots.txt', 'mine');

  assert.deepEqual(build(root).filter((file) => !file.endsWith('.html')), [], 'they are not counted as pages');
  assert.equal(read(root, 'out/robots.txt'), 'mine');
  assert.match(read(root, 'out/sitemap.xml'), /<loc>https:\/\/ada\.example\.org\/cv\/<\/loc>/);
});
