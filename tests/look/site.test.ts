import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import vm from 'node:vm';
import { config, drawSite } from '../publications/site.ts';

const draw = (theme: string, files: Record<string, string> = {}) =>
  drawSite({ 'content/publications.bib': '', 'content/config.toml': `${config}\n[theme]\n${theme}`, ...files }).pages;

/** The class that the first script gives to <html>. */
function firstClass(html: string, { stored, prefersDark = false }: { stored?: string; prefersDark?: boolean }): string {
  const script = html.match(/<script>([^<]*theme-storage[^<]*|[^<]*data-theme[^<]*)<\/script>/)![1];
  const classes = new Set(html.match(/<html [^>]*class="([^"]*)"/)![1].split(' '));
  vm.runInNewContext(script, {
    document: {
      documentElement: {
        classList: { add: (name: string) => classes.add(name), remove: (...names: string[]) => names.forEach((name) => classes.delete(name)) },
        setAttribute() {},
      },
    },
    localStorage: { getItem: () => (stored ? JSON.stringify({ state: { theme: stored }, version: 0 }) : null) },
    matchMedia: () => ({ matches: prefersDark }),
  });
  return ['light', 'dark'].filter((name) => classes.has(name)).join();
}

describe('light and dark', () => {
  test('follow the device, then what the visitor chose', () => {
    const page = draw('')['index.html'];
    assert.equal(firstClass(page, {}), 'light');
    assert.equal(firstClass(page, { prefersDark: true }), 'dark');
    assert.equal(firstClass(page, { prefersDark: true, stored: 'light' }), 'light');
  });

  test('start as the owner says', () => {
    const page = draw('mode = "dark"')['index.html'];
    assert.match(page, /<html [^>]*class="scroll-smooth dark"/);
    assert.equal(firstClass(page, {}), 'dark');
    assert.equal(firstClass(page, { stored: 'light' }), 'light');
  });

  test('cannot be stuck on an earlier choice when there is no button', () => {
    const page = draw('mode = "light"\nswitcher = false')['index.html'];
    assert.equal(firstClass(page, { stored: 'dark', prefersDark: true }), 'light');
  });
});

describe('own CSS', () => {
  const css = 'body { background: url("/papers/a.png"); }\n.a { background: url(photo.jpg) }\n.b { background: url(//example.org/x.png) }';

  test('is loaded after the theme, from every page', () => {
    const pages = draw('', { 'content/custom.css': css });
    const [, version] = pages['index.html'].match(/<link rel="stylesheet" href="\.\/custom\.css\?v=(\w+)"\/>/)!;
    assert.ok(pages['publications/index.html'].includes(`href="../custom.css?v=${version}"`));
    assert.ok(pages['404.html'].includes(`href="/custom.css?v=${version}"`));
    assert.ok(pages['index.html'].indexOf('prism-theme') < pages['index.html'].indexOf('custom.css'));
  });

  test('finds the files of public/ in every folder', () => {
    assert.equal(draw('', { 'content/custom.css': css })['custom.css'], css.replace('/papers', './papers'));
  });

  test('can have another name', () => {
    assert.equal(draw('css = "my.css"', { 'content/my.css': 'a{}', 'content/custom.css': 'b{}' })['custom.css'], 'a{}');
    assert.equal(draw('css = ""', { 'content/custom.css': 'b{}' })['custom.css'], 'b{}');
    assert.equal(draw('')['custom.css'], undefined);
  });

  test('sets the colours of light mode in :root and those of dark mode in .dark', () => {
    const own = ':root { --background: #fff8f0; }\n.dark { --background: #201010 }\n.dark .a, html .dark { color: red }';
    const pages = draw('', { 'content/custom.css': own });
    assert.match(pages['index.html'], /<style id="prism-theme">:root\{[^}]*\}:root\.dark\{/);
    assert.equal(pages['custom.css'], own.replace('\n.dark {', '\n:root.dark {'));
  });
});
