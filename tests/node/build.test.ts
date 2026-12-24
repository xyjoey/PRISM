import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { buildEngine, normalizeBase, siteBase, writeSite, type Engine } from '../../engine/node/build.ts';
import { runCheck } from '../../engine/node/check.ts';
import { makeFolder, makeProject, prism, read, replace, repository, write } from './project.ts';

let engine: Engine;
before(async () => {
  engine = await buildEngine();
});

const build = (root: string, out = path.join(root, 'out'), base = '/') => writeSite(engine, { root, out, base });

describe('output folder', () => {
  test('gets pages, engine files and public files', () => {
    const root = makeProject();
    write(root, 'public/papers/论文 1.pdf', 'pdf');

    assert.deepEqual(build(root).sort(), ['404.html', '404/index.html', 'cv/index.html', 'index.html']);
    assert.match(read(root, 'out/index.html'), /I write programs for the Analytical Engine/);
    assert.match(read(root, 'out/cv/index.html'), /Taught at home/);
    assert.equal(read(root, 'out/papers/论文 1.pdf'), 'pdf');
    assert.ok(fs.existsSync(path.join(root, 'out/.nojekyll')));

    const files = [...read(root, 'out/cv/index.html').matchAll(/(?:src|href)="\.\.\/(prism\/[^"]+)"/g)].map(([, file]) => file);
    assert.ok(files.length >= 2);
    for (const file of files) assert.ok(fs.existsSync(path.join(root, 'out', file)), file);
  });

  test('loses pages that are gone, and keeps its .git folder', () => {
    const root = makeProject();
    build(root);
    write(root, 'out/.git/HEAD', 'ref: refs/heads/main');
    replace(root, 'content/config.toml', 'target = "cv"', 'target = "about"');
    build(root);

    assert.ok(!fs.existsSync(path.join(root, 'out/cv')));
    assert.ok(fs.existsSync(path.join(root, 'out/.git/HEAD')));
  });

  test('replaces a website that PRISM 1.x made', () => {
    const root = makeProject();
    write(root, 'out/_next/static/main.js', '');
    write(root, 'out/old/index.html', '');
    build(root);

    assert.deepEqual(fs.readdirSync(path.join(root, 'out')).filter((name) => ['_next', 'old'].includes(name)), []);
  });

  test('is left alone when it holds files of the user', () => {
    const root = makeProject();
    const foreign = makeFolder();
    write(foreign, 'thesis.tex', 'years of work');
    write(root, 'thesis.tex', 'years of work');

    assert.throws(() => build(root, foreign), { name: 'UserError', message: /files that PRISM did not make/ });
    for (const folder of [root, path.dirname(root), path.join(root, 'public/site'), path.join(root, 'content')]) {
      assert.throws(() => build(root, folder), { name: 'UserError', message: /your own files are there/ });
    }
    assert.throws(() => build(root, path.join(root, 'thesis.tex')), { name: 'UserError', message: /is a file/ });
    assert.equal(read(foreign, 'thesis.tex'), 'years of work');
    assert.deepEqual(fs.readdirSync(root).sort(), ['content', 'public', 'thesis.tex']);
    assert.deepEqual(fs.readdirSync(path.dirname(root)), ['site']);
  });

  test('is the only place that gets files', () => {
    const root = makeProject();
    build(root);
    replace(root, 'content/config.toml', 'target = "cv"', 'target = "../../escaped"');

    assert.throws(() => build(root), { name: 'UserError', message: /leads out of the website/ });
    assert.ok(!fs.existsSync(path.join(root, '../escaped')));
    assert.ok(fs.existsSync(path.join(root, 'out/cv/index.html')), 'the last good website stays');
  });

  test('gets real files for links in public/', { skip: process.platform === 'win32' && 'needs special rights' }, () => {
    const root = makeProject();
    const papers = makeFolder();
    write(papers, 'one.pdf', 'pdf');
    fs.symlinkSync(papers, path.join(root, 'public/papers'));
    fs.symlinkSync('nowhere', path.join(root, 'public/broken'));
    build(root);

    assert.ok(!fs.lstatSync(path.join(root, 'out/papers')).isSymbolicLink());
    assert.equal(read(root, 'out/papers/one.pdf'), 'pdf');
  });

  test('has a link that fits each file, whichever way a computer stores accents', () => {
    const root = makeProject();
    const [typed, stored] = [(name: string) => name.normalize('NFC'), (name: string) => name.normalize('NFD')];
    replace(root, 'content/config.toml', 'target = "cv"\nhref = "/cv"', typed('target = "Vorträge"\nhref = "/Vorträge"'));
    write(root, stored('content/Vorträge.toml'), 'type = "text"\ntitle = "Vorträge"\nsource = "cv.md"\n');
    write(root, stored('public/résumé.pdf'), 'pdf');
    write(root, 'content/cv.md', `[one](/${typed('résumé')}.pdf) [two](/${stored('résumé')}.pdf)`);

    const { errors, warnings, text } = runCheck({ root });
    assert.deepEqual([errors, warnings], [0, 0], text);
    assert.ok(build(root).includes(typed('Vorträge/index.html')));
    assert.ok(fs.readdirSync(path.join(root, 'out')).includes(typed('résumé.pdf')));
    const links = [...read(root, typed('out/Vorträge/index.html')).matchAll(/href="[^"]*\/([^"/]+\.pdf)"/g)].map(([, file]) => decodeURI(file));
    assert.deepEqual(new Set(links), new Set([typed('résumé.pdf')]));
  });

  test('uses the page when public/ has a file with the same name, and says so', (context) => {
    const root = makeProject();
    write(root, 'public/cv/index.html', 'my own page');
    const warn = context.mock.method(console, 'warn', () => {});
    build(root);

    assert.match(read(root, 'out/cv/index.html'), /Taught at home/);
    assert.match(String(warn.mock.calls[0].arguments[0]), /public\/cv\/index\.html is left out/);
  });

  test('cannot hold a file and a page of the same name', () => {
    const root = makeProject();
    write(root, 'public/cv', 'a file without an ending');

    assert.throws(() => build(root), { name: 'UserError', message: /public\/cv has the same name as a page/ });
  });
});

describe('base path', () => {
  test('can be written in several ways', () => {
    for (const value of ['my-repo', '/my-repo', '/my-repo/', 'https://me.github.io/my-repo', 'https://me.github.io/my-repo/']) {
      assert.equal(normalizeBase(value), '/my-repo/', value);
    }
    for (const value of ['', '/', 'https://me.github.io', 'https://example.com/']) assert.equal(normalizeBase(value), '/', value);
    assert.throws(() => normalizeBase('C:/Program Files/Git/my-repo/'), { name: 'UserError', message: /--base my-repo/ });
  });

  test('comes from the option, then PRISM_BASE, then the address in config.toml', (context) => {
    const root = makeProject();
    context.after(() => delete process.env.PRISM_BASE);
    delete process.env.PRISM_BASE;
    assert.equal(siteBase(root), '/');

    replace(root, 'content/config.toml', '[site]\n', '[site]\nurl = "https://me.github.io/from-config"\n');
    assert.equal(siteBase(root), '/from-config/');

    process.env.PRISM_BASE = '/from-variable';
    assert.equal(siteBase(root), '/from-variable/');
    assert.equal(siteBase(root, 'from-option'), '/from-option/');

    process.env.PRISM_BASE = '';
    assert.equal(siteBase(root), '/', 'GitHub sends an empty path for a website without a subfolder');
  });

  test('is only needed on the 404 page', () => {
    const root = makeProject();
    build(root, path.join(root, 'out'), '/my-repo/');

    assert.match(read(root, 'out/404.html'), /src="\/my-repo\/prism\//);
    assert.doesNotMatch(read(root, 'out/index.html') + read(root, 'out/cv/index.html'), /my-repo/);
  });
});

describe('npm run build', () => {
  test('writes the website and ends', async () => {
    const root = makeProject();
    const { code, output } = await prism(root, ['build', '--out', 'my site', '--base', 'my-repo']);

    assert.equal(code, 0, output);
    assert.match(output, /Built 2 pages/);
    assert.doesNotMatch(output, /chunk/);
    assert.match(read(root, 'my site/404.html'), /\/my-repo\/prism\//);
  });

  test('stops at a mistake in the content, and keeps the last website', async () => {
    const root = makeProject();
    build(root);
    replace(root, 'content/cv.toml', 'title = "CV"', 'title = "CV');

    const stopped = await prism(root, ['build']);
    assert.equal(stopped.code, 1);
    assert.match(stopped.output, /content\/cv\.toml/);
    assert.match(stopped.output, /not built/);
    assert.doesNotMatch(stopped.output, /\n\s+at /, 'no stack trace');
    assert.match(read(root, 'out/cv/index.html'), /Taught at home/);

    const check = await prism(root, ['check']);
    assert.equal(check.code, 1);
    assert.match(check.output, /content\/cv\.toml/);

    const forced = await prism(root, ['build', '--no-check']);
    assert.equal(forced.code, 0, forced.output);
  });

  test('shows warnings and goes on, on GitHub as notes on the files', async () => {
    const root = makeProject();
    replace(root, 'content/cv.toml', 'title = "CV"', 'title = "CV"\ntitel = "CV"');

    const { code, output } = await prism(root, ['build'], { GITHUB_ACTIONS: 'true' });
    assert.equal(code, 0, output);
    assert.match(output, /^::warning file=content\/cv\.toml,line=3::/m);
    assert.match(output, /Built 2 pages/);
  });

  test('explains itself without a stack trace', async () => {
    const root = makeProject();
    write(root, 'mine/notes.txt', 'mine');
    const results = await Promise.all([
      prism(root, ['build', '--out', 'mine']),
      prism(root, ['build', '--what']),
      prism(root, ['bild']),
      prism(root, ['serve', '--out', 'nothing']),
      prism(root, ['serve', '--port', 'abc']),
      prism(root, ['build', 'my-site']),
      prism(root, ['migrate', '../old', '../new']),
      prism(root, ['check', '--format', 'xml']),
    ]);

    for (const { code, output } of results) {
      assert.equal(code, 1, output);
      assert.doesNotMatch(output, /\n\s+at /);
    }
    assert.match(results[0].output, /--out my-site/);
    assert.match(results[3].output, /npm run build/);
    assert.match(results[5].output, /--out my-site/);
    assert.match(results[6].output, /--out \.\.\/new/);
    assert.match(results[7].output, /text, json, github/);
    assert.deepEqual(fs.readdirSync(root).sort(), ['content', 'mine', 'public'], 'nothing was written');
  });

  test('names the file that it may not use', { skip: (process.platform === 'win32' || process.getuid?.() === 0) && 'nothing is forbidden there' }, async () => {
    const root = makeProject();
    for (const [file, command] of [['content/bio.md', 'check'], ['public/ada.svg', 'build'], ['public', 'pack']]) {
      const place = path.join(root, file);
      const { mode } = fs.statSync(place);
      fs.chmodSync(place, 0);
      const { code, output } = await prism(root, [command]);
      fs.chmodSync(place, mode);

      assert.equal(code, 1, output);
      assert.ok(output.includes(`PRISM cannot use ${place}`), output);
      assert.doesNotMatch(output, /\n\s+at |npm run check/);
    }
  });

  test('says and ends when the system keeps a port for itself', async (context) => {
    const isKept = await new Promise((resolve) => {
      const probe = net.createServer().on('error', ({ code }: NodeJS.ErrnoException) => resolve(code === 'EACCES'));
      probe.listen(80, '127.0.0.1', () => probe.close(() => resolve(false)));
    });
    if (!isKept) return context.skip('port 80 is free for everyone here');

    const root = makeProject();
    write(root, 'out/index.html', 'home');
    for (const command of ['dev', 'start', 'serve']) {
      const { code, output } = await prism(root, [command, '--port', '80']);
      assert.equal(code, 1, output);
      assert.match(output, /Port 80 .*--port 4000\n$/);
      assert.doesNotMatch(output, /\n\s+at /);
    }
  });

  test('lists the commands when asked for help', async () => {
    const root = makeFolder();
    for (const args of [['--help'], ['-h'], ['help'], ['migrate', '--help'], []]) {
      const { code, output } = await prism(root, args);
      assert.equal(code, 0);
      assert.match(output, /^Commands:\n/);
    }
  });

  test('works twice at the same time, in a folder with spaces and Chinese characters', async () => {
    const root = makeProject('我的 主页 (new) & co');
    for (const name of ['engine', 'package.json', 'tsconfig.json']) {
      await fs.promises.cp(path.join(repository, name), path.join(root, name), { recursive: true });
    }
    fs.symlinkSync(path.join(repository, 'node_modules'), path.join(root, 'node_modules'), 'junction');
    const cli = path.join(root, 'engine/cli.mjs');

    const results = await Promise.all(['one', 'two'].map((out) => prism(root, ['build', '--out', out], {}, cli)));
    for (const { code, output } of results) assert.equal(code, 0, output);

    assert.match(read(root, 'one/index.html'), /Analytical Engine/);
    assert.equal(read(root, 'one/index.html'), read(root, 'two/index.html'));
    assert.deepEqual(fs.readdirSync(path.join(root, '.prism')), [], 'no temporary files are left');
  });
});
