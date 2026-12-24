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

test('bold and italic words from Word are whole, although Word starts anew with each change of the script', () => {
  const chinese = (words: string) => `<span style='font-family:宋体;mso-ascii-font-family:Calibri;mso-hansi-font-family:Calibri'>${words}</span>`;
  const latin = (words: string) => `<span lang=EN-US>${words}</span>`;
  const word = (words: string) => `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><style>p.MsoNormal {margin:0cm}</style></head><body lang=ZH-CN>\r\n<!--StartFragment--><p class=MsoNormal>${words}<span\r\nlang=EN-US><o:p></o:p></span></p><!--EndFragment--></body></html>`;
  return check({
    [word(`${chinese('获得')}<b style='mso-bidi-font-weight:normal'>${latin('2024')}</b><b\r\nstyle='mso-bidi-font-weight:normal'>${chinese('年度最佳论文奖')}</b>${chinese('。')}`)]: '获得**2024年度最佳论文奖**。',
    [word(`<i>${chinese('方案')}</i><i>${latin('A')}</i>${chinese('的')}<i>${latin('p')}</i><i>${latin('-value')}</i>`)]: '*方案A*的*p-value*',
    [word(`<b>${chinese('表')}</b><b>${latin('1')}</b><b>${chinese('：')}</b>${chinese('结果')}`)]: '**表1：**结果',
    [word(`<b>${chinese('“最佳')}<i>${latin('Paper')}</i></b><b><s>${chinese('奖')}</s>${chinese('”')}</b>${chinese('的')}`)]: '**“最佳*Paper*~~奖~~”**的',
    [word(`${latin('the')}<b>${latin('(new)')}</b>${latin('method')}`)]: 'the<b>(new)</b>method',
  });
});

test('points of a list from Word are one list', () => {
  const point = (sign: string, words: string, level = 1) => `<p class=MsoListParagraph style='text-indent:-18.0pt;mso-list:l0 level${level} lfo1'><![if !supportLists]><span lang=EN-US style='mso-list:Ignore'>${sign}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span><![endif]><span lang=EN-US>${words}<o:p></o:p></span></p>`;
  return check({
    [`<p class=MsoNormal>Before</p>\r\n\r\n${[point('·', 'One'), point('o', 'Inner', 2), point('·', '<b>Two</b>')].join('\r\n\r\n')}\r\n\r\n<p class=MsoNormal>After</p>`]: 'Before\n\n- One\n   - Inner\n- **Two**\n\nAfter',
    [point('1.', 'One') + point('2.', 'Two')]: '1. One\n2. Two',
  });
});

test('Google Docs, Pages, Notion and web pages may cut marked words into pieces, too', () => {
  const docs = (words: string, style = 'font-weight:400') => `<span style="font-size:11pt;color:#000;${style};font-style:normal;text-decoration:none;vertical-align:baseline;white-space:pre-wrap">${words}</span>`;
  return check({
    [`<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr">${docs('获得')}${docs('最佳', 'color:#f00;font-weight:700')}${docs('论文', 'color:#00f;font-weight:700')}${docs('奖')}</p></b>`]: '获得**最佳论文**奖',
    [`<b style="font-weight:normal;" id="docs-internal-guid-1"><ul><li style="font-weight:700"><p>${docs('要点', 'font-weight:700')}${docs('：说明')}</p></li></ul></b>`]: '- **要点**：说明',
    '<p class="p1"><span class="s1"><b>注意：</b></span><span class="s2"><b>two </b></span><b><i>words</i></b><span class="Apple-converted-space">&nbsp;</span>and</p>': '**注意：two *words*** and',
    '<!-- notionvc: 1 --><p><strong>粗</strong><strong><em>斜</em></strong><em>体</em><s>旧</s><s>的</s></p>': '**粗*斜****体*~~旧的~~',
    '<p><strong style="font-weight: 600">See <a href="https://a.org/b">the </a><a href="https://a.org/b"><em>page</em></a></strong>, or <a href="https://a.org/b">https://a.org/b</a>。</p>': '**See [the *page*](https://a.org/b)**, or https://a.org/b。',
    '<div style="font-weight: 700"><p>Bold <span style="font-weight: 400">and not</span></p></div><blockquote style="font-style: italic"><p>Quoted</p></blockquote>': '**Bold** and not\n\n> Quoted',
    '<h2><b>1. </b><span style="font-weight:400">标题</span></h2><table><tr><th style="font-weight: 700">A</th><th>B</th></tr><tr><td><b>1</b><b>年</b></td><td>2</td></tr></table>': '## 1. 标题\n\n| A | B |\n| --- | --- |\n| **1年** | 2 |',
    '<p><code>f(</code><code>x)</code> or <code>`a`</code></p>': '`f(x)` or `` `a` ``',
  });
});

test('words that look like signs of Markdown stay as they are', async () => {
  for (const words of ['1. Introduction', '2) Two', '+ more', '- less', '## No heading', '&gt;5 of them', '---', '===', '~~~', '2020~2023', 'a[0](b)', '[1]: https://a.org', '&amp;copy; and AT&amp;T', '**kwargs', '_private and snake_case', 'a|b', '![x](y)', '&lt;b&gt;x&lt;/b&gt;', '10. Mai 2024']) {
    const text = (await read(`<p>Above<br>${words}</p><p>${words}</p><p><b>x</b></p>`))!;
    const drawn = drawPost(text).replace(/<br>|<\/?a[^>]*>/g, '').trim();
    const plain = words.replace(/&(?!lt|gt|amp;)/g, '&amp;').replaceAll('&amp;', '&#x26;').replaceAll('&lt;', '&#x3C;').replaceAll('&gt;', '>');
    assert.equal(drawn, `<p>Above\n${plain}</p>\n<p>${plain}</p>\n<p><strong>x</strong></p>`, text);
  }
});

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
