import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeOf } from '../../engine/builder/model/places.ts';
import { readPapers } from '../../engine/builder/model/papers.ts';
import { hasFile, readTable, valueAt } from '../../engine/builder/model/toml.ts';
import type { Origin } from '../../engine/site/lib/origin.ts';
import { generate } from '../publications/site.ts';
import { withTexts } from '../builder/big-changes.ts';
import { files } from '../schema/example-site.ts';

/** The small site has every kind of page but a blog and pages with sections. */
const texts: Record<string, string> = {
  ...files,
  'content/config.toml': `${files['content/config.toml']}\n[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n`,
  'content/blog.toml': 'type = "blog"\ntitle = "Blog"\ndescription = "Notes"\n',
  'content/blog/looms.md': '---\ntitle: Looms\ndate: 2025-03-04\nupdated: 2025-04-04\ntags: [Weaving]\nbadges: [Tutorial]\ndescription: Short\npapers: [ada1843notes]\nlinks:\n  - label: Code\n    url: https://example.org\ncover: ada.jpg\n---\n\nText[^1].\n\n[^1]: Note.\n',
  'content/awards.toml': `${files['content/awards.toml']}
[[sections]]
type = "timeline"
title = "Steps"
description = "One by one"
[[sections.items]]
title = "Began"
subtitle = "Society"
date = "1840"
place = "London"
content = "Read *much*."
tags = ["One"]
badges = ["New"]
links = [{ label = "More", url = "https://example.org" }]
[[sections]]
type = "gallery"
[[sections.items]]
image = "ada.jpg"
title = "Ada"
content = "A portrait"
[[sections]]
type = "links"
title = "Links"
links = [{ label = "Site", url = "https://example.org" }]
[[sections]]
type = "markdown"
content = "Hello"
[[sections]]
type = "publications"
title = "Papers"
[[sections]]
type = "posts"
title = "Posts"
`,
};
const site = withTexts(texts);
const draw = (marks: boolean): Record<string, string> => generate(texts, { scripts: [], styles: [] }, { base: '/', marks, onWarning: () => {} });
const marked = draw(true);
const plain = draw(false);
const bodyOf = (html: string) => html.split('<script id="prism-data"')[0];

test('a finished website does not say where its texts come from', () => {
  for (const [name, html] of Object.entries(plain)) {
    if (!name.endsWith('.html')) continue;
    assert.doesNotMatch(html, /data-from|data-part|"from":|"(?:titleOrigin|author|interests|text)":\{\}/, name);
    // Everything else is the same as in the preview
    assert.equal(bodyOf(marked[name]).replace(/ data-(?:from|part)="[^"]*"/g, ''), bodyOf(html), name);
  }
});

test('every mark in the preview leads to something in the files', () => {
  const seen = new Set<string>();
  for (const [name, html] of Object.entries(marked)) {
    if (!name.endsWith('.html')) continue;
    const folder = name.startsWith('zh/') ? 'content_zh' : 'content';
    for (const [, kind, text] of bodyOf(html).matchAll(/ data-(from|part)="([^"]*)"/g)) {
      const origin = JSON.parse(text.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&amp;', '&')) as Origin;
      const place = placeOf(site, { folder }, origin);
      const told = `${name}: ${JSON.stringify(origin)}`;
      seen.add(`${kind} ${origin[0].replace(/^.*\./, '')}`);
      if (place.paper !== undefined) {
        const { fields } = readPapers(site.texts[place.file])[place.paper];
        if (kind === 'from' && !['source', 'post'].includes(String(origin[3]))) assert.ok(fields[place.field!.split('/')[0]], told);
      } else if (place.file.endsWith('.toml') || place.path) {
        const file = hasFile(site, place.file) ? place.file : place.file.replace(/^\w+/, 'content');
        const value = valueAt(readTable(site, file), place.path ?? []) ?? valueAt(readTable(site, `content/${origin[0]}`), place.path ?? []);
        // Without this field, a post is by the owner
        assert.ok(value !== undefined || place.path?.[0] === 'authors', told);
      } else assert.ok(Object.keys(site.texts).some((path) => path.endsWith(`/${origin[0]}`)), told);
    }
  }
  assert.deepEqual([...seen].sort(), ['from bib', 'from md', 'from toml', 'part bib', 'part md', 'part toml']);
});
