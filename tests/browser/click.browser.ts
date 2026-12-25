// Clicks everything on a page of the preview and looks where the cursor is then.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import * as playwright from 'playwright';
import { buildBuilder } from '../../engine/builder/server/build.ts';
import { serveBuilder, type BuilderServer } from '../../engine/builder/server/server.ts';
import { makeFolder, repository, write } from '../node/project.ts';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'firefox' | 'webkit';
/** The language toggle and the search stay out of this. */
const files: Record<string, string> = {
  'content/config.toml': `[site]
title = "Ada's website"
description = "Notes"
last_updated = "2026-01-02"

[author]
name = "Ada Lovelace"
title = "Analyst"
institution = "Analytical Society"
avatar = "bio.jpg"

[features]
enable_likes = false

[social]
email = "ada@example.org"
github = "https://github.com/ada"

[[navigation]]
title = "About"
type = "page"
target = "about"
href = "/"

[[navigation]]
title = "Papers"
type = "page"
target = "publications"
href = "/publications"

[[navigation]]
title = "Projects"
type = "page"
target = "projects"
href = "/projects"

[[navigation]]
title = "Blog"
type = "page"
target = "blog"
href = "/blog"

[footer]
text = "Written by hand"

[[footer.links]]
label = "Imprint"
url = "https://example.org/imprint"
`,
  'content/about.toml': `type = "about"
title = "About"

[profile]
research_interests = ["Quantum systems", "Bernoulli numbers"]

[[sections]]
id = "about"
type = "markdown"
title = "Who I am"
source = "bio.md"

[[sections]]
id = "papers"
type = "publications"
title = "Chosen papers"
filter = "selected"
limit = 3

[[sections]]
id = "news"
type = "list"
title = "What is new"
source = "news.toml"
`,
  'content/bio.md': 'I study open quantum systems.\n\n- One machine\n- Two *machines* and more\n',
  'content/news.toml': '[[news]]\ndate = "2026-01"\ncontent = "A talk about looms"\n\n[[news]]\ndate = "2025-11"\ncontent = "A letter about looms"\n',
  'content/publications.toml': 'type = "publication"\ntitle = "Papers"\ndescription = "Everything in print"\nsource = "publications.bib"\npaper_pages = true\n',
  'content/publications.bib': `@article{one, title = {Open Quantum Systems}, author = {Ada Lovelace and Charles Babbage}, journal = {Journal of Looms}, year = {2025}, volume = {3}, pages = {7--9}, doi = {10.1000/one}, status = {Accepted}, badges = {Best Paper}, selected = {true}, keywords = {Numerical Analysis, Looms}, abstract = {We look at looms.}, description = {In short}}

@inproceedings{two, title = {Notes on Numbers}, author = {Ada Lovelace}, booktitle = {Proceedings of Engines}, year = {2024}, code = {https://example.org/code}, selected = {true}}
`,
  'content/projects.toml': `type = "card"
title = "Projects"
description = "Things that run"

[[items]]
title = "Weaver"
subtitle = "with Charles"
date = "2025"
content = "Weaves patterns."
tags = ["Python", "Looms"]
badges = ["Open source"]
links = [{ label = "Code", url = "https://example.org/weaver" }]

[[items]]
title = "Counter"
date = "2024"
content = "Counts numbers."
tags = ["Python", "Numbers"]
links = [{ label = "Code", url = "https://example.org/counter" }]

[[sections]]
type = "gallery"
title = "Pictures"
[[sections.items]]
image = "bio.jpg"
title = "A portrait"

[[sections]]
type = "timeline"
title = "Steps"
[[sections.items]]
title = "Began"
date = "2020"
place = "London"
`,
  'content/blog.toml': 'type = "blog"\ntitle = "Blog"\n',
  'content/blog/looms.md': `---
title: On looms
date: 2025-03-04
tags: [Weaving]
description: What a loom does
---

A loom weaves[^1] cloth.

It is *old*.
Nobody knows its age (about $10^3$ years).
A formula such as $x^2$, and more. Is it?

## Numbers

Table 1: Threads

| Kind | Threads |
|------|---------|
| Fine | 400 |

\`\`\`python
def warp(threads):
    return threads

def weft(rows):
    if not rows:
        return []

    return rows
\`\`\`

- First point

  Its second paragraph

<details>
<summary>More</summary>

Folded away.

The very last remark.

</details>

此前，我在同一所大学获得学士学位（一等荣誉），毕业论文研究分裂方法。

[^1]: By hand or by steam.
`,
};

interface Click {
  origin: Array<string | number>;
  /** Names of the field with the cursor, and of what is around it */
  places: string[];
  before: string;
}

let browser: playwright.Browser;
let server: BuilderServer;
before(async () => {
  const root = path.join(makeFolder(), 'site');
  for (const [name, text] of Object.entries(files)) write(root, name, text);
  fs.mkdirSync(path.join(root, 'public'), { recursive: true });
  fs.copyFileSync(path.join(repository, 'public/bio.jpg'), path.join(root, 'public/bio.jpg'));
  [browser, server] = await Promise.all([playwright[engineName].launch(), buildBuilder().then((app) => serveBuilder({ root, app, port: 0 }))]);
});
after(async () => {
  await browser?.close();
  await server?.close();
});

const paperFields: Record<string, string[]> = { venue: ['journal', 'booktitle', 'year'], source: ['source'], volume: ['volume', 'pages'] };

/** The place in the Builder that belongs to a part of the page */
function expected([file, ...rest]: Click['origin']): string[] {
  if (!file.toString().endsWith('.bib')) return [[`content/${file}`, ...rest].join('/')];
  const [key, , field = 'title'] = rest;
  const start = `content/${file}/${['one', 'two'].indexOf(String(key))}`;
  return (paperFields[String(field)] ?? [String(field)]).map((name) => `${start}/${name}`);
}

async function withBuilder(address: string, steps: (page: playwright.Page, frame: playwright.FrameLocator) => Promise<void>, options: playwright.BrowserContextOptions = {}) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1400, height: 520 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.WAIT ?? 15_000));
  await context.route((url) => url.hostname !== '127.0.0.1', (route) => route.abort());
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  try {
    await page.goto(server.url);
    const frame = page.frameLocator('iframe');
    await frame.getByRole('heading', { name: 'Ada Lovelace' }).waitFor();
    for (const name of address.split('/').filter(Boolean)) await frame.getByText(name, { exact: true }).first().click(name === address ? {} : { modifiers: ['ControlOrMeta'] });
    if (address) await frame.locator('main h1', { hasText: address.split('/').at(-1) }).waitFor();
    await steps(page, frame);
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
}

/** What has the cursor, once the form is there */
const cursor = (page: playwright.Page): Promise<Omit<Click, 'origin'>> => page.evaluate(() => {
  const element = document.activeElement as HTMLInputElement;
  const places: string[] = [];
  for (let part: Element | null = element; part; part = part.parentElement) {
    if (part.id.includes('/')) places.push(part.id);
    const place = part.getAttribute('data-place');
    if (place) places.push(place);
  }
  const at = ['text', 'textarea', 'url'].includes(element.type) ? element.selectionStart : null;
  return { places, before: at === null ? '' : element.value.slice(0, at) };
});

/** Clicks each field on the page once. What is written there is different everywhere, so a wrong field would show. */
async function clickAll(page: playwright.Page, frame: playwright.FrameLocator) {
  const marks = await frame.locator('[data-from]').evaluateAll((elements) => [...new Set(elements.filter((element) => element.getClientRects().length > 0).map((element) => element.getAttribute('data-from')!))]);
  assert.ok(marks.length > 5);
  const wrong: string[] = [];
  for (const mark of marks) {
    const origin = JSON.parse(mark) as Click['origin'];
    // Texts have a cursor for each paragraph, and lists of posts open the post
    if (/\.md$/.test(String(origin[0])) && origin.length === 1) continue;
    await frame.locator(`[data-from='${mark.replaceAll("'", "\\'")}']`).first().click();
    const isThere = async () => {
      const { places } = await cursor(page);
      return expected(origin).some((wanted) => places.some((place) => place === wanted || place.startsWith(`${wanted}/`)));
    };
    const end = Date.now() + 10_000;
    while (!(await isThere()) && Date.now() < end) await page.waitForTimeout(20);
    // Only the form scrolls, and the top of the window stays in sight
    if (await page.evaluate(() => scrollY > 0)) wrong.push(`${mark} scrolled the window`);
    if (!(await isThere())) wrong.push(`${mark} opened ${(await cursor(page)).places.join(', ') || 'nothing'}`);
  }
  assert.deepEqual(wrong, []);
}

const endsWith = async (page: playwright.Page, text: string) => {
  await page.waitForFunction((end) => {
    const element = document.activeElement as HTMLTextAreaElement;
    return element.selectionStart !== undefined && element.value.slice(0, element.selectionStart!).endsWith(end);
  }, text).catch(async () => {
    const { places, before } = await cursor(page);
    assert.fail(`The cursor should be behind ${JSON.stringify(text)}, but is in ${places[0] ?? 'nothing'} behind ${JSON.stringify(before.slice(-60))}`);
  });
};

describe('a click in the preview', { concurrency: true }, () => {
  test('leads to the field on the homepage', () => withBuilder('', clickAll));
  test('leads to the field on the page with papers', () => withBuilder('Papers', clickAll));
  test('leads to the field on the page of a paper', () => withBuilder('Papers/Open Quantum Systems', clickAll));
  test('leads to the field on a page with cards', () => withBuilder('Projects', clickAll));
  test('leads to the field in a post', () => withBuilder('Blog/On looms', clickAll));

  test('puts the cursor behind the word', () => withBuilder('', async (page, frame) => {
    await frame.getByText('machines', { exact: true }).click();
    await endsWith(page, 'Two *machines');
    await frame.getByText('Bernoulli numbers').click({ position: { x: 6, y: 8 } });
    await endsWith(page, 'Quantum systems\nBernoulli');
    await frame.getByText('Charles Babbage').click();
    await page.locator('[id="content/publications.bib/0/author/1"]:focus').waitFor();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('C. Babbage');
    await frame.getByText('C. Babbage').waitFor();
    await frame.getByText('A letter about looms').click();
    await page.locator('[id="content/news.toml/news/1/content"]:focus').waitFor();
  }));

  test('finds footnotes and rows of a table in a post, and its contents still scroll', () => withBuilder('Blog/On looms', async (page, frame) => {
    await frame.getByText('Fine').click();
    await endsWith(page, '| Fine');
    await frame.getByText('Kind').click();
    await endsWith(page, '| Kind');
    await frame.getByText('By hand or by steam.').click({ position: { x: 4, y: 8 } });
    await endsWith(page, '[^1]: By');
  }));

  test('finds the word after an empty line in code and lists, and in what is folded away', () => withBuilder('Blog/On looms', async (page, frame) => {
    await frame.getByText('weft').click();
    await endsWith(page, 'def weft');
    await frame.getByText('Its second paragraph').click({ position: { x: 4, y: 8 } });
    await endsWith(page, '- First point\n\n  Its');
    await frame.getByText('More', { exact: true }).click();
    await frame.getByText('The very last remark.').click({ position: { x: 4, y: 8 } });
    await endsWith(page, 'Folded away.\n\nThe');
  }));

  /** After a click, the page may still move to what is edited. Late fonts move words, too. */
  const standsStill = (element: playwright.Locator) => element.evaluate(async () => {
    await document.fonts.ready;
    for (let last = NaN, still = 0; still < 12; last = scrollY) {
      await new Promise(requestAnimationFrame);
      still = scrollY === last ? still + 1 : 0;
    }
  });

  /** Clicks right behind some words, or further to the right */
  const clickBehind = async (element: playwright.Locator, words: string, further = 1) => {
    await standsStill(element);
    await element.scrollIntoViewIfNeeded();
    const position = await element.evaluate((element, [words, further]) => {
      const range = document.createRange();
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let left = element.textContent!.indexOf(words) + words.length; left > 0 && texts.nextNode();) {
        const { length } = texts.currentNode as Text;
        if (left <= length) range.setEnd(texts.currentNode, left);
        if (left <= length) range.setStart(texts.currentNode, left - 1);
        left -= length;
      }
      const [spot, around] = [range.getBoundingClientRect(), element.getBoundingClientRect()];
      return { x: spot.right - around.x + further, y: spot.y - around.y + spot.height / 2 };
    }, [words, further] as const);
    await element.click({ position });
  };

  test('at the start of a Chinese phrase puts the cursor there', () => withBuilder('Blog/On looms', async (page, frame) => {
    for (const before of ['此前，', '一等荣誉），', '毕业论文研究分裂', '分裂方法。']) {
      await clickBehind(frame.getByText('此前，我在'), before);
      await endsWith(page, before);
    }
  }));

  test('behind a sign puts the cursor there, in each line of code and of a text', () => withBuilder('Blog/On looms', async (page, frame) => {
    for (const line of ['def warp(threads):', 'def weft(rows):', '    if not rows:', '        return []', '    return threads', '    return rows']) {
      await clickBehind(frame.locator('pre'), line, 60);
      await endsWith(page, line);
    }
    await standsStill(frame.locator('pre'));
    await frame.locator('pre').evaluate((code) => code.scrollIntoView({ block: 'center' }));
    const { height, y } = await frame.locator('pre').evaluate((code) => ({ height: parseFloat(getComputedStyle(code).lineHeight), y: parseFloat(getComputedStyle(code).paddingTop) }));
    await frame.locator('pre').click({ position: { x: 100, y: y + height * 6.5 } });
    await endsWith(page, 'return []\n');
    const text = frame.getByText('It is');
    for (const [words, before] of [['It is old.', 'It is *old*.'], ['years).', 'years).'], [',', '$x^2$, '], ['cloth.', 'cloth.']]) {
      await clickBehind(words === 'cloth.' ? frame.getByText('A loom weaves') : text, words);
      await endsWith(page, before);
    }
  }));

  test('on the menu opens the page, and edits nothing', () => withBuilder('Projects', async (page, frame) => {
    await frame.getByText('Things that run').waitFor();
    await frame.locator('nav').getByText('Papers', { exact: true }).first().click();
    await frame.getByText('Everything in print').waitFor();
  }));
});
