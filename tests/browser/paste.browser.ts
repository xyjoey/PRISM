// Turns what real pages, Word and Google Docs put on the clipboard into Markdown, with the parser of a real browser.
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, before, test } from 'node:test';
import katex from 'katex';
import { chromium, type Browser, type Page } from 'playwright';
import { build } from 'vite';
import { repository } from '../node/project.ts';
import { drawPost } from '../writing/site.ts';

let browser: Browser;
let page: Page;

before(async () => {
  const [bundle] = [await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: path.join(repository, 'engine/builder/model/from-html.ts'), formats: ['iife'], name: 'Paste' } },
  })].flat();
  const code = 'output' in bundle && bundle.output[0].type === 'chunk' ? bundle.output[0].code : '';
  browser = await chromium.launch();
  page = await browser.newPage();
  await page.addScriptTag({ content: code });
});
after(() => browser?.close());

const read = (html: string) => page.evaluate((given) => (window as unknown as { Paste: { fromHtml: (html: string) => string | undefined } }).Paste.fromHtml(given), html);
const check = async (cases: Record<string, string | undefined>) => {
  for (const [html, expected] of Object.entries(cases)) assert.equal(await read(html), expected, html);
};

test('raised, lowered and struck-out words keep their meaning', () => check({
  '<p>3.2 × 10<sup style="vertical-align: baseline">-3</sup> for CO<sub>2</sub>, <del>not</del> converged. <s>Wrong </s>and <mark>new</mark></p>': '3.2 × 10<sup>-3</sup> for CO<sub>2</sub>, ~~not~~ converged. ~~Wrong~~ and <mark>new</mark>',
  '<span style="font-weight:700">Bold</span><span style="vertical-align:baseline"> 10</span><span style="vertical-align:super">-3</span> <span style="text-decoration:line-through"><del>not</del></span>': '**Bold** 10<sup>-3</sup> ~~not~~',
  '<span style="vertical-align:baseline;text-decoration:none">Plain</span>': undefined,
}));

test('formulas are LaTeX again', () => {
  const [inline, displayed] = [katex.renderToString('E_{\\max}'), katex.renderToString('E=mc^2', { displayMode: true })];
  const withoutSource = (html: string) => html.replace(/<annotation.*?<\/annotation>/, '');
  const wikipedia = '<img src="https://wikimedia.org/a.svg" class="mwe-math-fallback-image-inline" alt="{\\displaystyle a^{2}}">';
  return check({
    [`<p>Let ${inline} be.</p><p>${displayed}</p>`]: 'Let $E_{\\max}$ be.\n\n$$\nE=mc^2\n$$',
    [`<p>Let ${withoutSource(inline)} be.</p><p>So ${withoutSource(displayed)} holds.</p>`]: 'Let $E_{\\max}$ be.\n\nSo\n\n$$\nE=mc^2\n$$\n\nholds.',
    [`Let <span class="mwe-math-element">${wikipedia}</span> be.`]: 'Let $a^{2}$ be.',
    [`Let <span class="mwe-math-element"><span style="display: none"><math alttext="{\\displaystyle a^{2}}"><msup><mi>a</mi><mn>2</mn></msup></math></span>${wikipedia}</span> be.`]: 'Let $a^{2}$ be.',
    'Let <mjx-container><mjx-math aria-hidden="true"><mjx-mi></mjx-mi></mjx-math><mjx-assistive-mml><math><msub><mi>x</mi><mi>i</mi></msub></math></mjx-assistive-mml></mjx-container> be.': 'Let $x_i$ be.',
    '<table class="ltx_equation ltx_eqn_table"><tr><td></td><td><math alttext="\\displaystyle a%\n" display="inline"><mi>a</mi></math></td><td><math alttext="\\displaystyle=b"><mi>b</mi></math></td><td>(1)</td></tr></table>': '$$\n\\displaystyle a \\displaystyle=b\n$$',
  });
});

test('merged cells leave empty ones, and a cell is one line', () => check({
  '<table><tr><th colspan="2">Method</th><th>Error</th></tr><tr><td>RK4</td><td>explicit</td><td>0.1</td></tr><tr><td rowspan="2"><p>Euler</p><p>(both)</p></td><td>explicit</td><td>0.5</td></tr><tr><td><ul><li>x</li><li>y</li></ul></td><td>0.4</td></tr></table>':
    '| Method |  | Error |\n| --- | --- | --- |\n| RK4 | explicit | 0.1 |\n| Euler (both) | explicit | 0.5 |\n|  | x y | 0.4 |',
  '<table><tr><th>a|b</th><th>c</th></tr><tr><td><math alttext="|x|"></math></td><td><math alttext="\\|x\\|"></math></td></tr></table>': '| a\\|b | c |\n| --- | --- |\n| $\\vert x\\vert$ | $\\Vert x\\Vert$ |',
}));

test('tasks keep their ticks, and code its language but not the buttons around it', () => check({
  '<ul><li><input type="checkbox" checked> done</li><li><input type="checkbox"> open<ul><li>inner</li></ul></li></ul>': '- [x] done\n- [ ] open\n  - inner',
  '<ul><li role="checkbox" aria-checked="true"><p>done</p></li><li role="checkbox" aria-checked="false"><p>open</p></li></ul>': '- [x] done\n- [ ] open',
  '<div class="highlight highlight-source-shell"><pre>npm <span>ci</span></pre></div>': '```shell\nnpm ci\n```',
  '<pre><div>python</div><button>Copy code</button><code class="hljs language-python">def f(x):\n    return x\n</code></pre>': '```python\ndef f(x):\n    return x\n```',
}));

test('code from a website made with PRISM keeps its language and its title, and both only once', async () => {
  const text = '```python\nx = 1\n```\n\n```c++\nint x;\n```\n\n```sh title="run.sh"\nnpm ci\n```\n\n``` title="notes"\nplain\n```\n\n```\nplain\n```';
  assert.equal(await read(drawPost(text)), text);
});

test('a formula that somebody copies in a browser arrives whole', async () => {
  const other = await browser.newPage();
  try {
    await other.setContent(`<article><p>Let ${katex.renderToString('10^{-16}')} be 10<sup>2</sup>.</p></article><textarea></textarea>`);
    await other.addStyleTag({ path: path.join(repository, 'node_modules/katex/dist/katex.min.css') });
    await other.evaluate(() => {
      getSelection()!.selectAllChildren(document.querySelector('article')!);
      document.addEventListener('paste', (event) => document.body.setAttribute('data-html', event.clipboardData!.getData('text/html')));
    });
    await other.keyboard.press('ControlOrMeta+c');
    await other.locator('textarea').press('ControlOrMeta+v');
    const html = (await other.locator('body').getAttribute('data-html'))!;
    assert.match(html, /katex-html/);
    assert.equal(await read(html), 'Let $10^{-16}$ be 10<sup>2</sup>.');
  } finally {
    await other.close();
  }
});
