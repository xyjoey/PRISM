// Badges, posts and Markdown in sections: features that work everywhere, not only on the page they were made for.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawSite } from '../writing/site.ts';

const text = (html: string) => html.replace(/<script id="prism-data"[^]*$/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const posts = {
  'content/posts/first.md': '---\ntitle: First\ndate: 2025-01-01\ntags: [Music]\nbadges: [Popular]\n---\nOne',
  'content/posts/second.md': '---\ntitle: Second\ndate: 2025-02-01\n---\nTwo',
};

test('the newest posts stand on any page, all of them or those with a tag', () => {
  const draw = (more: string) => text(drawSite({ ...posts, 'content/about.toml': `[[sections]]\ntype = "posts"\ntitle = "Writing"\n${more}` }).pages['index.html']);

  assert.match(draw(''), /Writing All posts →.*Second.*First/);
  assert.doesNotMatch(draw('limit = 1'), /First/);
  assert.match(draw('tag = "music"'), /First/);
  assert.doesNotMatch(draw('tag = "music"'), /Second/);
  assert.doesNotMatch(draw('tag = "none"'), /Writing/);
});

test('badges have their colour on cards and posts', () => {
  const badge = '[[badges]]\nname = "Popular"\nlabel = "Much read"\ncolor = "#0a7d4f"\n';
  const config = Object.fromEntries(Object.entries(drawSite.site).filter(([file]) => file === 'content/config.toml').map(([file, content]) => [file, `${content}\n${badge}`]));
  const { pages } = drawSite({ ...posts, ...config, 'content/about.toml': '[[sections]]\ntype = "cards"\n[[sections.items]]\ntitle = "Robot"\nbadges = ["popular", "New"]\n' });

  assert.match(pages['index.html'], /--badge:#0a7d4f[^>]*>Much read</);
  assert.match(text(pages['index.html']), /Much read New/);
  assert.match(pages['notes/first/index.html'], /--badge:#0a7d4f[^>]*>Much read</);
});

test('a blog keeps its own address when all other pages stand on the home page', () => {
  const onePage = { 'content/config.toml': drawSite.site['content/config.toml'].replace('[features]', '[features]\nenable_one_page_mode = true') };
  const { pages } = drawSite({ ...posts, ...onePage });

  assert.match(pages['index.html'], /href="\.\/notes\/?"[^>]*>(<[^>]+>)*Notes/);
  assert.match(pages['index.html'], /id="cv"/);
  assert.ok(pages['notes/second/index.html']);
});

test('formulas and bold words work in every place that takes Markdown', () => {
  const { pages } = drawSite({
    'content/about.toml': '[profile]\nresearch_interests = ["The $x^2$ law"]\n[[sections]]\ntype = "timeline"\ndescription = "**Bold** start"\n[[sections.items]]\ntitle = "Step"\ncontent = "- one\\n- two"\n',
  });

  assert.match(pages['index.html'], /class="katex/);
  assert.match(pages['index.html'], /math\.css/);
  assert.match(pages['index.html'], /<strong>Bold<\/strong>/);
  assert.match(pages['index.html'], /<li>one<\/li>/);
});
