import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { findMistakes } from '../../engine/schema/check-markdown.ts';
import { readTree } from '../../engine/site/lib/markdownReader.ts';
import { videoAddress } from '../../engine/site/lib/videos.ts';
import { drawBlog, drawMarkdown, drawPost, drawSite } from './site.ts';

const draw = (text: string) => drawMarkdown(text).trim();

describe('HTML in a text', () => {
  test('may be one of a few harmless elements', () => {
    assert.equal(draw('H<sub>2</sub>O x<sup>*n*</sup> <kbd>C</kbd> <mark>m</mark><br>n'), '<p>H<sub>2</sub>O x<sup><em>n</em></sup> <kbd>C</kbd> <mark>m</mark><br>\nn</p>');
  });

  test('may stand in a link', () => {
    assert.match(draw('[H<sub>2</sub>O][w]\n\n[w]: https://example.org'), /<a [^>]*>H<sub>2<\/sub>O<\/a>/);
  });

  test('stays text when it is another one, has attributes, or is not closed', () => {
    for (const text of ['<script>x</script>', '<iframe src="https://example.org"></iframe>', '<img src=x onerror=y>', '<sub onclick="x">2</sub>', '<sub>2', '2</sub>', '<svg onload=x>']) {
      const [html, shown] = [draw(text), text.match(/<[^>]*>/)![0].replaceAll('<', '&#x3C;')];
      assert.ok(html.includes(shown), `${text} became ${html}`);
      assert.doesNotMatch(html, /<(?:script|iframe|img|sub|svg)|<\/(?:sub|script)>/);
    }
  });

  test('either works, or the check says that visitors see it as it is written', () => {
    const isReported = (text: string) => findMistakes(readTree(text)).some(({ code }) => code === 'html-as-text');
    const names = 'a abbr article aside audio b big blockquote button center cite code dd del details div dl dt em embed figcaption figure font footer form h1 h6 header hr i iframe img ins kbd label li mark nav object ol p picture pre q s samp script section small span strike strong style sub sup svg table td tr tt u ul video';
    for (const name of names.split(' ')) {
      for (const text of [`Some <${name}>words</${name}> here`, `<${name}>words</${name}>`, `<${name} class="x">words</${name}>`]) {
        assert.ok(isReported(text) || draw(text).includes(`<${{ b: 'strong', i: 'em', s: 'del' }[name] ?? name}>`), `${text} became ${draw(text)}`);
      }
    }
    for (const text of ['<time datetime="2025">2025</time>', '<A HREF="x">x</A>', '<IMG src=x>', '<br/>x']) assert.ok(isReported(text) || draw(text).includes('<br>'), text);
    for (const text of ['A List<String> and a Set<S>', 'Write "Re: <title>" there', 'See <https://example.org>']) assert.ok(!isReported(text), text);
  });

  test('closes in the order in which it was opened', () => {
    assert.equal(draw('<sub>a <mark>b</sub> c</mark>'), '<p><sub>a &#x3C;mark>b</sub> c&#x3C;/mark></p>');
  });

  test('can fold away several blocks', () => {
    const html = draw('<details>\n<summary>More **x**</summary>\n\nHidden *text*\n\n- a\n\n</details>\n\nAfter');
    assert.match(html, /^<details><summary>More <strong>x<\/strong><\/summary>\s*<p>Hidden <em>text<\/em><\/p>\s*<ul>[^]*<\/ul>\s*<\/details>\s*<p>After<\/p>$/);
    assert.match(draw('<details>\n\nnever closed'), /&#x3C;details>[^]*never closed/);
    assert.match(draw('<details><summary><b>More</b></summary>\n\nText\n\n</details>'), /<summary><strong>More<\/strong><\/summary>/);
  });

  test('knows the lines of the words in it', () => {
    const tree = readTree('One\n\n<details>\n<summary>More</summary>\nTwo[^9]</details>');
    assert.deepEqual(findMistakes(tree).map(({ code, node }) => [code, tree.lineOf(node)]), [['note-missing', 5]]);
  });

  test('can break a line, and the text behind it stays Markdown', () => {
    assert.match(draw('<br>\nText **after** it'), /^<p><br>\s*Text <strong>after<\/strong> it<\/p>$/);
    assert.match(draw('One\n\n<br><br>\n\nTwo'), /<p>One<\/p>\s*<p><br>\s*<br>\s*<\/p>\s*<p>Two<\/p>/);
    assert.match(draw('<br><script>x</script>'), /&#x3C;script>/);
  });
});

describe('boxes', () => {
  test('have a title in the language of the page, or a title of their own', () => {
    assert.equal(draw('> [!NOTE]\n> Text'), '<aside class="callout callout-note"><p class="callout-title">Note</p><p>Text</p></aside>');
    assert.match(draw('> [!warning] Mind *this*\n> Text'), /<p class="callout-title">Mind <em>this<\/em><\/p><p>Text<\/p>/);
    const { pages } = drawSite({ 'content_zh/cv.md': '> [!TIP]\n> 文字\n\n> [!Theorem]\n> 文字' });
    assert.match(pages['zh/cv/index.html'], /<p class="callout-title">提示<\/p>[^]*<p class="callout-title">定理<\/p>/);
  });

  test('can be closed, and can have any name', () => {
    assert.match(draw('> [!PROOF]- Proof ($x$)\n> Text'), /^<details class="callout callout-proof"><summary class="callout-title">Proof <span class="with-formula">\(<span class="katex">[^]*<\/summary><p>Text<\/p><\/details>$/);
    assert.match(draw('> [!TIP]+\n> Text'), /<details class="callout callout-tip" open>/);
    assert.match(draw('> [!定理]\n> 文字'), /<aside class="callout"><p class="callout-title">定理<\/p>/);
  });

  test('end their title with the line in Chinese too, where line breaks draw no space', () => {
    const box = (text: string) => draw(text.replace(/^/gm, '> ')).replace(/^<\w+ class="[^"]*">|<\/\w+>$/g, '');
    const title = (words: string) => `<p class="callout-title">${words}</p>`;
    assert.equal(box('[!TIP] 开始之前\n请安装新的版本，\n然后继续。'), `${title('开始之前')}<p>请安装新的版本，然后继续。</p>`);
    assert.equal(box('[!TIP]\n请安装\n新的版本。'), `${title('Tip')}<p>请安装新的版本。</p>`);
    assert.equal(box('[!定理]\n文字'), `${title('定理')}<p>文字</p>`);
    assert.equal(box('[!TIP] 关于**重点**\n**文字**\n文字'), `${title('关于<strong>重点</strong>')}<p><strong>文字</strong>文字</p>`);
    assert.equal(box('[!TIP] 清单\n- 一\n- 二\n  三'), `${title('清单')}<ul>\n<li>一</li>\n<li>二三</li>\n</ul>`);
    assert.match(box('[!定理] 当 $x$ 为正\n设 $x$，\n则 $y$'), /为正<\/p><p>设 /);
    assert.equal(box('[!TIP] 外\n文字\n\n> [!NOTE] 内\n> 文字'), `${title('外')}<p>文字</p><aside class="callout callout-note">${title('内')}<p>文字</p></aside>`);
    assert.equal(draw('> [!证明]- 定理 1 的证明\n> 显然\n> 成立。'), '<details class="callout"><summary class="callout-title">定理 1 的证明</summary><p>显然成立。</p></details>');
    assert.equal(draw('> [!PROOF]+ **证明**\n> 显然。'), '<details class="callout callout-proof" open><summary class="callout-title"><strong>证明</strong></summary><p>显然。</p></details>');
    assert.match(draw('> 普通\n> 引用'), /<p>普通引用<\/p>/);
  });

  test('take their words from the texts of the owner', () => {
    const { pages } = drawSite({ 'content/cv.md': '> [!NOTE]\n> Text', 'content/config.toml': `${drawSite.site['content/config.toml']}\n[text.markdown.callouts]\nnote = "Remark"\n` });
    assert.match(pages['cv/index.html'], /<p class="callout-title">Remark<\/p>/);
  });

  test('are not made from an ordinary quote', () => {
    assert.doesNotMatch(draw('> Text [!NOTE]'), /callout/);
    assert.match(draw('> Text\n>\n> — Somebody'), /<blockquote>[^]*<p class="quote-source">— Somebody<\/p>/);
  });
});

test('code has its language, a title and a button to copy it', () => {
  assert.match(draw('```python title="rk 4.py"\nx\n```'), /<div class="code-head"><span class="code-title">rk 4\.py<\/span><span class="code-language">python<\/span><button type="button" class="code-copy"/);
  assert.match(draw('```title="a.txt"\nx\n```'), /<span class="code-title">a\.txt<\/span><button/);
  assert.match(draw('```\nx\n```'), /<div class="code code-plain">/);
  assert.match(draw('```python:train.py\nx\n```'), /<span class="code-title">train\.py<\/span><span class="code-language">python</);
  for (const [fence, language] of [['{r, echo=FALSE}', 'r'], ['{python}', 'python'], ['{.python .number}', 'python'], ['python:train.py', 'python'], ['c++', 'c++']]) {
    assert.match(draw(`\`\`\`${fence}\nfor x\n\`\`\``), new RegExp(`<span class="code-language">${language.replaceAll('+', '\\+')}</span>[^]*hljs-keyword`), fence);
  }
});

test('Chinese emphasis is upright, and only a few characters in a post have dots', () => {
  assert.match(drawPost('*重点* *BERT 模型* *2021 - 2025* *The word 道 is hard to translate*'), /<em class="dotted">重点<\/em> <em class="upright">BERT 模型<\/em> <em class="number">2021 - 2025<\/em> <em>The word/);
  assert.equal(drawPost('这是***重点。***后面*[链接。](https://a.org)*'), '<p>这是<em class="dotted"><strong>重点</strong></em>。后面<em class="dotted"><a href="https://a.org" target="_blank" rel="noopener noreferrer">链接</a></em>。</p>');
  assert.equal(drawPost('这*很重要。*看*[这里](https://a.org)！* *Really!*'), '<p>这<em class="dotted">很重要</em>。看<em class="dotted"><a href="https://a.org" target="_blank" rel="noopener noreferrer">这里</a></em>！ <em>Really!</em></p>');
  // Also in the title, the headings next to the text, and the captions
  const { pages } = drawSite({ 'content/posts/a.md': '---\ntitle: 为什么*重要*\n---\n## 很*重要*\n\n![图](/a.jpg "这很*重要*")\n\n## 二\n\n## 三' });
  const post = pages['notes/a/index.html'].split('<script id="prism-data"')[0];
  assert.match(post, /<h1[^]*?为什么<em class="dotted">重要<\/em>[^]*?<\/h1>/);
  assert.equal(post.match(/<em/g)?.length, post.match(/<em class="dotted">重要<\/em>/g)?.length);
  assert.ok(post.match(/<em/g)!.length >= 5);
  assert.equal(draw('*重点* *2025 - 至今*'), '<p><em class="upright">重点</em> <em class="upright">2025 - 至今</em></p>');
});

describe('videos', () => {
  const player = (address: string) => draw(address).match(/data-player="([^"]*)"/)?.[1].replaceAll('&#x26;', '&');

  test('play from the address that stands alone in a paragraph', () => {
    const youtube = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1';
    assert.equal(player('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), youtube);
    assert.equal(player('https://youtu.be/dQw4w9WgXcQ?t=1m5s'), `${youtube}&start=65`);
    assert.equal(player('https://m.youtube.com/shorts/dQw4w9WgXcQ'), youtube);
    assert.equal(player('https://vimeo.com/123456789'), 'https://player.vimeo.com/video/123456789?autoplay=1&dnt=1');
    assert.equal(player('https://www.bilibili.com/video/BV1xx411c7mD/?p=2'), 'https://player.bilibili.com/player.html?isOutside=true&bvid=BV1xx411c7mD&p=2&autoplay=1');
  });

  test('ask nothing of another website before a visitor starts them', () => {
    const html = draw('![A talk](https://youtu.be/dQw4w9WgXcQ "With slides")');
    assert.doesNotMatch(html, /<iframe|<img|src="http/);
    assert.match(html, /<a class="video-start" href="https:\/\/youtu\.be\/dQw4w9WgXcQ"[^]*A talk[^]*<figcaption>With slides<\/figcaption>/);
    assert.match(draw('[![Still](/a.png)](https://youtu.be/dQw4w9WgXcQ)'), /<a class="video-start"[^]*<img src="\.\.\/a\.png"/);
  });

  test('in public/ play on the page', () => {
    assert.match(draw('/talk.mp4'), /<figure class="video" data-address="\/talk\.mp4"><video src="\.\.\/talk\.mp4" controls playsinline preload="metadata"/i);
  });

  test('are found in what somebody pastes', () => {
    const youtube = 'https://www.youtube.com/embed/aqz-KE-bpKQ';
    const found: Record<string, string | undefined> = {
      ' youtube.com/watch?v=aqz-KE-bpKQ ': 'https://youtube.com/watch?v=aqz-KE-bpKQ',
      [`<iframe width="560" height="315" src="${youtube}?si=x&amp;start=5" title="Big"></iframe>`]: `${youtube}?si=x&start=5`,
      '<iframe src="//player.bilibili.com/player.html?isOutside=true&aid=2&bvid=BV1xx411c7mD&p=1" scrolling="no"></iframe>': 'https://player.bilibili.com/player.html?isOutside=true&aid=2&bvid=BV1xx411c7mD&p=1',
      '/files/film.mp4': '/files/film.mp4',
      'https://example.org/film.webm': 'https://example.org/film.webm',
      'https://b23.tv/abc123': undefined,
      'https://www.youtube.com/playlist?list=PLxyz': undefined,
      '/files/film.mov': undefined,
      words: undefined,
    };
    for (const [pasted, address] of Object.entries(found)) assert.equal(videoAddress(pasted), address, pasted);
    assert.equal(player(videoAddress(Object.keys(found)[2])!), 'https://player.bilibili.com/player.html?isOutside=true&bvid=BV1xx411c7mD&p=1&autoplay=1');
  });

  test('stay links in a sentence, with other words, and on other websites', () => {
    for (const text of ['See https://youtu.be/dQw4w9WgXcQ', '[talk](https://youtu.be/dQw4w9WgXcQ)', 'https://youtube.com.example.org/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/@channel']) assert.equal(player(text), undefined, text);
  });

  test('stay links in places for one line, such as a piece of news or a caption', () => {
    const news = 'type = "text"\ntitle = "News"\n[[news]]\ndate = "2026-01"\ncontent = "https://youtu.be/dQw4w9WgXcQ"\n';
    const { pages } = drawSite({ 'content/news.toml': news, 'content/about.toml': 'type = "about"\n[[sections]]\nid = "news"\ntype = "list"\ntitle = "News"\nsource = "news.toml"\n' });
    assert.match(pages['index.html'], /<a href="https:\/\/youtu\.be\/dQw4w9WgXcQ"[^>]*>https:/);
    assert.doesNotMatch(pages['index.html'], /<figure|video-start/);
    assert.equal(draw('![A](/a.png "https://youtu.be/dQw4w9WgXcQ")').match(/<figure/g)!.length, 1);
  });

  test('and captions are not the summary of a post', () => {
    const table = 'Table 1: Errors\n\n| a |\n|---|\n| 1 |';
    for (const start of ['https://youtu.be/dQw4w9WgXcQ', '/talk.webm', '![A](/talk.webm)', table]) {
      const { list } = drawBlog({ 'a.md': `---\ntitle: A\ndate: 2025-01-01\n---\n${start}\n\nThe first words.` });
      assert.equal(list().posts[0].summary.html, 'The first words.', start);
    }
  });
});

describe('pictures', () => {
  const pictures = { 'a.png': { width: 1200, height: 800, transparent: true }, 'b.png': { width: 300, height: 200 }, '图.png': { width: 900, height: 900 } };
  const size = (text: string) => drawMarkdown(text, { pictures }).match(/<img[^>]*>/)![0];

  test('keep their place free', () => {
    assert.match(size('![A](/a.png)'), /width="1200" height="800"[^>]*class="see-through"|class="see-through"[^>]*width="1200" height="800"/);
    assert.match(size('![A](/图.png)'), /width="900" height="900"/);
    assert.doesNotMatch(size('![A](/none.png)'), /width/);
    assert.doesNotMatch(size('![A](https://example.org/a.png)'), /width/);
  });

  test('open in full size in a post when they are larger than their place', () => {
    assert.match(drawPost('![A](/a.png)', { pictures }), /<a class="enlarge" href="[^"]*a\.png"[^>]*><img/);
    assert.doesNotMatch(drawPost('![B](/b.png)', { pictures }), /enlarge/);
    assert.doesNotMatch(drawPost('[![A](/a.png)](/cv)', { pictures }), /enlarge/);
    assert.doesNotMatch(drawMarkdown('![A](/a.png)', { pictures }), /enlarge/);
  });

  test('of one paragraph stand beside each other in a post, with captions', () => {
    const html = drawPost('![A](/a.png "Figure 1: *First*") ![B](/b.png)', { pictures });
    assert.match(html, /^<div class="figures"><div class="figure-row"><figure style="--ratio:\s*1\.5[^]*<figcaption><strong>Figure 1:<\/strong> <em>First<\/em><\/figcaption><\/figure>/);
    assert.equal(html.match(/<figure/g)!.length, 2);
  });

  test('fill as many rows as they need to stay large', () => {
    const rows = (text: string) => drawPost(text, { pictures }).split('<div class="figure-row">').slice(1).map((row) => row.match(/<img/g)!.length);
    assert.deepEqual(rows('![](/a.png)\n'.repeat(3)), [3]);
    assert.deepEqual(rows('![](/a.png)\n'.repeat(4)), [2, 2]);
    assert.deepEqual(rows('![](/a.png)\n'.repeat(8)), [3, 2, 3]);
  });
});

test('a table in a post takes the caption above or below it', () => {
  const table = '| a | b |\n|---|---|\n| Euler | 1.2e-3 |';
  assert.match(drawPost(`Table 1: Errors of *x*\n\n${table}`), /^<figure class="table-figure"><figcaption><strong>Table 1:<\/strong> Errors of <em>x<\/em><\/figcaption><div class="table-box" tabindex="0"><table>/);
  assert.match(drawPost(`${table}\n\n表 2：误差\n\nText`), /<figcaption><strong>表 2：<\/strong>误差<\/figcaption>[^]*<p>Text<\/p>$/);
  assert.match(drawPost(`**Table 3.** Errors\n\n${table}\n\n${table}\n\nTable 4: Below`), /<figcaption><strong>Table 3\.<\/strong> Errors<\/figcaption>[^]*<figcaption><strong>Table 4:/);
  assert.match(drawPost(`> [!NOTE]\n> Table 5: In a box\n>\n${table.replace(/^/gm, '> ')}`), /<p class="callout-title">Note<\/p><figure class="table-figure"><figcaption>/);
  assert.match(drawPost(`Tables are good:\n\n${table}`), /^<p>Tables are good:<\/p>/);
  assert.match(drawPost(table), /<td class="number">1\.2e-3<\/td>/);
});

test('the title of a post is its only heading of the first level', () => {
  assert.match(drawPost('# One\n\n## Two'), /<h2 id="one">[^]*<h3 id="two">/);
  assert.match(drawPost('## One\n\n### Two'), /<h2 id="one">[^]*<h3 id="two">/);
});
