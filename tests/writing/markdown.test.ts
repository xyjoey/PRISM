import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drawMarkdown, drawSite } from './site.ts';

const draw = (text: string) => drawMarkdown(text).trim();

describe('bold and italics', () => {
  test('work next to Chinese, Japanese and Korean text and marks', () => {
    assert.equal(draw('**注意：**这是正文。**“引号”**后面。'), '<p><strong>注意：</strong>这是正文。<strong>“引号”</strong>后面。</p>');
    assert.equal(draw('这是*强调。*后面'), '<p>这是<em class="upright">强调。</em>后面</p>');
    assert.equal(draw('**テスト。**です'), '<p><strong>テスト。</strong>です</p>');
    assert.equal(draw('**강조(괄호)**는'), '<p><strong>강조(괄호)</strong>는</p>');
    assert.equal(draw('他~~删除。~~后面'), '<p>他<del>删除。</del>后面</p>');
  });
});

test('a line break between Chinese or Japanese letters is no space', () => {
  assert.equal(draw('第一行，\n第二行 **重点**\n**其他**\n“引用”'), '<p>第一行，第二行 <strong>重点</strong><strong>其他</strong>“引用”</p>');
  assert.equal(draw('> 一句话，\n> 分成两行'), '<blockquote>\n<p>一句话，分成两行</p>\n</blockquote>');
  assert.equal(draw('日本語\r\nです'), '<p>日本語です</p>');
  // Others need it
  for (const text of ['English\nwords', '中文\nEnglish', 'English\n中文', '한국어\n문장', '见 $x$\n中文']) assert.match(draw(text).replace(/<span class="katex">.*<\/span>/, ''), /\n/, text);
  assert.match(draw('第一行  \n第二行'), /第一行<br>\n?第二行/);
});

describe('links', () => {
  test('lead to pages in the same tab, to files and other sites in a new one', () => {
    assert.equal(draw('[a](/publications?x=1#y)'), '<p><a href="../publications/?x=1#y">a</a></p>');
    assert.equal(draw('[a](/cv.pdf)'), '<p><a href="../cv.pdf" target="_blank" rel="noopener noreferrer">a</a></p>');
    assert.equal(draw('[a](https://example.org/a)'), '<p><a href="https://example.org/a" target="_blank" rel="noopener noreferrer">a</a></p>');
    assert.equal(draw('[a](#b)'), '<p><a href="#b">a</a></p>');
    assert.equal(draw('[a](mailto:a@b.org)'), '<p><a href="mailto:a@b.org">a</a></p>');
  });

  test('cannot run scripts', () => {
    assert.equal(draw('[a](javascript:alert(1)) ![b](data:text/html,x)'), '<p><a href="">a</a> <img src="" alt="b" loading="lazy" decoding="async"></p>');
  });

  test('without brackets end before a Chinese mark, and the text goes on', () => {
    assert.match(draw('见https://example.com。然后**重要**，[论文](/cv)'), /^<p>见<a href="https:\/\/example\.com"[^>]*>https:\/\/example\.com<\/a>。然后<strong>重要<\/strong>，<a href="\.\.\/cv\/">论文<\/a><\/p>$/);
    assert.match(draw('访问 www.example.com，谢谢'), /href="http:\/\/www\.example\.com"[^>]*>www\.example\.com<\/a>，谢谢/);
    assert.match(draw('（https://example.com/a_(b)）'), />https:\/\/example\.com\/a_\(b\)<\/a>）/);
  });
});

describe('formulas', () => {
  const formulas = (text: string) => draw(text).match(/class="katex"/g)?.length ?? 0;

  test('stand between dollar signs, and prices are not formulas', () => {
    assert.equal(formulas('$x$, $a + b$ and $$c$$'), 3);
    assert.match(draw('$$x$$'), /katex-display/);
    assert.match(draw('$$\nx\n$$'), /katex-display/);
    for (const text of ['It costs $5 and $10.', 'US$5-US$10', '$5,000 in 2024 and $6,000', '\\$x$ and `$y$`']) {
      assert.equal(formulas(text), 0, text);
      assert.ok(draw(text).includes('$'), text);
    }
    assert.equal(formulas('It costs $5 for $x$ of them.'), 1);
  });

  test('stay on one line with the brackets and punctuation next to them', () => {
    const boxes = (text: string) => draw(text).split('<span class="with-formula">').slice(1).map((part) => [part.match(/^[^<]*/)![0], part.match(/<\/span>([^<]+)<\/span>/)?.[1]]);
    assert.deepEqual(boxes('Let $x$, or ($y$) be real, and $z$ not.'), [['', ','], ['(', ')']]);
    assert.deepEqual(boxes('设“$x$”，且 $y$。'), [['“', '”，'], ['', '。']]);
    assert.doesNotMatch(draw('Let $x$ be'), /with-formula/);
    // A long one can still go on in the next line, so only its ends are held
    const long = draw('Let ($a = b = c$).');
    assert.deepEqual(long.split(/<span class="with-formula">/).map((part) => part.match(/katex-base/g)?.length ?? 0), [0, 2, 1]);
    assert.match(long, /^<p>Let <span class="with-formula">\(<span class="katex"><span class="katex-mathml">.*<\/span>\)\.<\/span><\/p>$/);
    assert.equal(long.match(/<span/g)!.length, long.match(/<\/span>/g)!.length);
  });

  test('with a mistake leave the rest of the page alone', () => {
    assert.match(draw('Before $\\frac{1$ after'), /Before <span class="katex-error"[^>]*>\\frac\{1<\/span> after/);
  });

  test('of several lines can start and end anywhere on a line', () => {
    const forms = [
      '$$\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}$$', '$$ x = 1\n+ 2 $$', '$$\nx = 1 $$', '$$x = 1\n$$', '$$\nx = 1\n\n+ 2\n$$',
      'so: $$\nx = 1\n$$, where', '$$x\n= 1$$ and $$y\n= 2$$',
    ];
    for (const form of forms) {
      const html = draw(`Before\n${form}\n\n## Next\n\n- one`);
      assert.match(html, /katex-display/, form);
      assert.doesNotMatch(html, /katex-error|\$/, form);
      assert.match(html, /<h2 id="next">Next[^]*<li>one<\/li>/, form);
    }
    assert.match(draw('- $$x\n  = 1$$\n- two\n\n> $$x\n> = 1$$'), /<li>\n<span class="katex-display">[^]*?<\/li>\n<li>two<\/li>\n<\/ul>\n<blockquote>\n<span class="katex-display">/);
    assert.match(draw('$$\nx\n$$, where'), /<mi>x<\/mi><mo[^>]*>,<\/mo>[^]*<p>where<\/p>/);
    assert.equal(formulas('```\n$$x\n= 1$$\n```'), 0);
  });

  test('without an end do not eat the rest of the page', () => {
    const html = draw('$$ x = 1\n\nText\n\n$$\ny\n$$\n\n## Next');
    assert.match(html, /^<p>\$\$ x = 1<\/p>\n<p>Text<\/p>\n<span class="katex-display">[^]*<h2/);
  });

  test('bring their styles only to pages that have some', () => {
    const { pages } = drawSite({ 'content/cv.md': 'Text', 'content_zh/cv.md': '$x$', 'content/bio.md': 'x' });
    assert.match(pages['zh/cv/index.html'], /<link rel="stylesheet" href="\.\.\/\.\.\/math\.css"\/>/);
    assert.doesNotMatch(pages['cv/index.html'], /math\.css/);
    assert.doesNotMatch(pages['index.html'], /math\.css/);
  });
});

test('headings have addresses, also in Chinese and when they repeat', () => {
  const html = draw('## Über uns!\n\n## 研究 兴趣\n\n## Über uns!\n\n## ???\n\n## PRISM data');
  assert.deepEqual([...html.matchAll(/<h2 id="([^"]*)">/g)].map(([, id]) => id), ['über-uns', '研究-兴趣', 'über-uns-1', 'section', 'prism-data-1']);
});

test('code is coloured in languages that PRISM knows, and never read as HTML', () => {
  assert.match(draw('```python\ndef f(): pass\n```'), /<span class="hljs-keyword">def<\/span>/);
  assert.match(draw('```julia\nend\n```'), /hljs-keyword/);
  assert.match(draw('```nonsense\n<b href="/x">\n```'), /<pre tabindex="0"><code class="language-nonsense">&#x3C;b href="\/x">\n<\/code><\/pre>/);
});

test('pictures load late and show their title as a caption', () => {
  assert.equal(draw('![A](/a.png "The caption")'), '<figure><img src="../a.png" alt="A" loading="lazy" decoding="async"><figcaption>The caption</figcaption></figure>');
  assert.equal(draw('![A](/a.png)'), '<p><img src="../a.png" alt="A" loading="lazy" decoding="async"></p>');
});

test('tables, footnotes and task lists work', () => {
  const html = draw('| a | b |\n|---|--:|\n| [x](/cv) | 2 |\n\n- [x] done\n\nText[^1]\n\n[^1]: Note');
  assert.match(html, /<div class="table-box" tabindex="0"><table>[^]*<td class="short"><a href="\.\.\/cv\/">x<\/a><\/td>\n<td align="right" class="number">2<\/td>[^]*<\/table><\/div>/);
  assert.match(html, /<input type="checkbox" checked disabled> done/);
  const [, id] = html.match(/<a href="#([^"]+-fn-1)"/)!;
  assert.ok(html.includes(`<li id="${id}">`));
});

test('HTML shows up as text and comments do not, and years with a tilde stay as they are', () => {
  assert.equal(draw('a <u>c</u> <!-- d --> 2020~2023, 2024~2025'), '<p>a &#x3C;u>c&#x3C;/u> 2020~2023, 2024~2025</p>');
  assert.equal(draw('<!-- a --> **b**\nc\n\n- <!-- d --> e\n\n<!-- f\n\ng --> h `<!-- i -->`'), '<p><strong>b</strong>\nc</p>\n<ul>\n<li>e</li>\n</ul>\n<p>h <code>&#x3C;!-- i --></code></p>');
});
