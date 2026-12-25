// The menu, the keyboard and long words, on windows of all sizes.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { buildEngine, writeSite, type Engine } from '../../engine/node/build.ts';
import { serve } from '../../engine/node/serve.ts';
import { files } from '../schema/example-site.ts';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-menu-'));
const LONG_WORD = 'Poly(3,4-ethylenedioxythiophene):poly(styrenesulfonate)';
const phone: BrowserContextOptions = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
let engine: Engine;
let browser: Browser;

before(async () => {
  [engine, browser] = await Promise.all([buildEngine(), chromium.launch()]);
});
after(async () => {
  await browser?.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

const entry = (title: string) => `[[navigation]]\ntitle = "${title}"\ntype = "page"\ntarget = "cv"\nhref = "/cv"\n\n`;
const config = (more: string[] = [], title = 'Ada Lovelace') =>
  files['content/config.toml']
    .replace('title = "Ada Lovelace"', `title = "${title}"`)
    .replace('avatar = "/ada.jpg"\n', '')
    .replace(/\[theme\][^]*/, more.map(entry).join(''));

/** Opens a page of the example website, with some of its files replaced. */
async function visit(changes: Record<string, string>, address: string, options: BrowserContextOptions, steps: (page: Page, url: string) => Promise<void>) {
  const root = fs.mkdtempSync(path.join(folder, 'site-'));
  const site: Record<string, string> = { ...files, 'content/config.toml': config(), 'public/slides.pdf': '', 'public/papers/engine.png': '', ...changes };
  for (const [file, text] of Object.entries(site)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  const out = path.join(root, 'out');
  writeSite(engine, { root, out, base: '/' });
  const server = await serve({ folder: out, base: '/', port: 0 });
  const context = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce', ...options });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto(server.url + address);
    if (options.javaScriptEnabled !== false) await page.locator('nav button[title*="theme" i]:visible').waitFor();
    await steps(page, server.url);
  } finally {
    await context.close();
    await server.close();
  }
}

const folded = (page: Page) => page.locator('nav summary[aria-label="Open main menu"]');
const openMenu = (page: Page) => page.locator('nav details[open]');
const focused = (page: Page) => page.evaluate(() => document.activeElement!.textContent!.trim());

/** What of the menu bar is outside of the window. */
const outside = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('nav a, nav button, nav summary')]
  .filter((element) => element.checkVisibility() && element.getBoundingClientRect().width > 0)
  .filter((element) => {
    const { left, right, bottom } = element.getBoundingClientRect();
    return left < 0 || right > innerWidth || bottom > 90;
  }).map((element) => element.textContent));

describe('the menu', () => {
  test('folds up where its entries have no room', async () => {
    const wide = { viewport: { width: 1440, height: 800 } };
    await visit({ 'content/config.toml': config(['Talks', 'Software', 'Service', 'Contact', 'Group']) }, '', wide, async (page) => {
      const isFolded: boolean[] = [];
      for (const width of [1440, 1200, 1100, 1024, 900, 1024, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        // Two frames: one for the measuring, one for its result
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve)))));
        isFolded.push(await folded(page).isVisible());
        assert.deepEqual(await outside(page), [], `at ${width}`);
        assert.equal(await page.locator('[data-nav-href]:visible').count(), isFolded.at(-1) ? 0 : 10);
      }
      assert.deepEqual([isFolded[0], ...isFolded.slice(3)], [false, true, true, true, false]);
    });
  });

  test('gives a long title two lines before it folds up', async () => {
    const title = 'Dr. Alexander Johannes Schmidt';
    await visit({ 'content/config.toml': config(['Talks', 'Software', 'Service'], title) }, '', { viewport: { width: 1100, height: 800 } }, async (page) => {
      const link = page.locator('nav a').first();
      await page.waitForFunction(() => document.querySelector<HTMLElement>('nav a')!.offsetHeight > 40);
      assert.equal(await folded(page).isVisible(), false);
      assert.equal(await link.innerText(), title);
      assert.deepEqual(await outside(page), []);
    });
  });

  test('scrolls where the window is low', async () => {
    await visit({ 'content/config.toml': config(['Talks', 'Software', 'Service', 'Contact', 'Last']) }, '', { viewport: { width: 640, height: 360 } }, async (page) => {
      await folded(page).click();
      await page.mouse.move(200, 200);
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(300);
      const { bottom, scrolled } = await openMenu(page).getByText('Last').evaluate((element) => ({ bottom: element.getBoundingClientRect().bottom, scrolled: scrollY }));
      assert.ok(bottom <= 360, `it ends at ${bottom}`);
      assert.equal(scrolled, 0, 'the page behind it stays');
    });
  });

  test('closes when visitors go elsewhere', async () => {
    await visit({}, 'cv/', phone, async (page, url) => {
      const open = async () => {
        await folded(page).tap();
        await openMenu(page).waitFor();
      };
      const isClosed = () => openMenu(page).waitFor({ state: 'detached' });

      await open();
      await page.keyboard.press('Escape');
      await isClosed();

      await open();
      await page.touchscreen.tap(200, 800);
      await isClosed();

      await open();
      await openMenu(page).getByText('Awards').tap();
      await page.waitForURL(`${url}awards/`);
      await isClosed();

      await open();
      await page.goBack();
      await page.waitForURL(`${url}cv/`);
      await isClosed();

      await open();
      await page.locator('nav a').first().tap();
      await page.waitForURL(url);
      await isClosed();
    });
  });

  test('unfolds with its entries one after the other, and folds up again', async () => {
    await visit({}, 'cv/', { ...phone, reducedMotion: 'no-preference' }, async (page) => {
      await page.evaluate(() => {
        const seen: string[] = [];
        Object.assign(window, { seen });
        document.addEventListener('animationstart', ({ target, animationName }) => (target as Element).closest('.menu') && seen.push(animationName));
        document.addEventListener('transitionrun', ({ target, propertyName }) => (target as Element).matches('.menu-sheet') && seen.push(propertyName));
      });
      const seen = (name: string) => page.waitForFunction((name) => (window as unknown as { seen: string[] }).seen.includes(name), name);
      await folded(page).tap();
      for (const name of ['menu-sheet', 'menu-entry']) await seen(name);
      const waits = await openMenu(page).locator('a').evaluateAll((entries) => entries.map((entry) => parseFloat(getComputedStyle(entry).animationDelay)));
      assert.ok(waits.length > 2 && waits.every((wait, index) => index === 0 || wait > waits[index - 1]), waits.join());
      await page.waitForFunction(() => document.getAnimations().length === 0);
      await folded(page).tap();
      for (const name of ['opacity', 'clip-path']) await seen(name);
      await openMenu(page).waitFor({ state: 'detached' });
    });
  });

  test('opens without scripts', async () => {
    await visit({}, '', { ...phone, javaScriptEnabled: false }, async (page, url) => {
      assert.equal(await page.locator('nav .animate-pulse:visible').count(), 0, 'no button that does nothing');
      await folded(page).tap();
      await openMenu(page).getByText('Awards').tap();
      await page.waitForURL(`${url}awards/`);
    });
  });
});

describe('the keyboard', () => {
  test('skips the menu, and has one stop for the title', async () => {
    await visit({}, 'cv/', { viewport: { width: 1280, height: 800 } }, async (page) => {
      await page.keyboard.press('Tab');
      assert.equal(await focused(page), 'Skip to content');
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      assert.equal(await focused(page), 'About');

      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement!.closest('nav')), null);
    });
  });

  test('closes the languages with Escape, and by leaving them', async () => {
    await visit({}, '', { viewport: { width: 1280, height: 800 } }, async (page) => {
      const button = page.locator('nav summary', { hasText: 'English' });
      await button.focus();
      await page.keyboard.press('Enter');
      await openMenu(page).waitFor();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Escape');
      await openMenu(page).waitFor({ state: 'detached' });
      assert.match(await focused(page), /^English/);

      await page.keyboard.press('Enter');
      for (let index = 0; index < 3; index += 1) await page.keyboard.press('Tab');
      await openMenu(page).waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => document.activeElement!.tagName), 'BUTTON');
    });
  });

  test('never leads to something below the menu bar', async () => {
    await visit({}, 'publications/', { viewport: { width: 1280, height: 420 } }, async (page) => {
      await page.locator('footer a').last().focus();
      const hidden: string[] = [];
      for (let index = 0; index < 12; index += 1) {
        await page.keyboard.press('Shift+Tab');
        await page.waitForTimeout(50);
        const place = await page.evaluate(() => {
          const element = document.activeElement!;
          return element.closest('main') && { text: element.textContent || element.tagName, top: element.getBoundingClientRect().top };
        });
        if (place && place.top < 80) hidden.push(place.text!);
      }
      assert.deepEqual(hidden, []);
    });
  });
});

test('a long word never makes a page wider than a phone', async () => {
  const changes = {
    'content/publications.bib': files['content/publications.bib'].replace('Notes on the \\textit{Analytical Engine}', `{${LONG_WORD}}`),
    'content/awards.toml': files['content/awards.toml'].replace('title = "Awards"', 'title = "Wissenschaftskommunikationspreise"').replaceAll(/"(First Programmer|Computing Society)"/g, `"${LONG_WORD}"`),
  };
  for (const address of ['', 'publications/', 'publications/ada1843notes/', 'awards/']) {
    await visit(changes, address, phone, async (page) => {
      const wide = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((element) => element.getBoundingClientRect().right > innerWidth + 1).map((element) => element.outerHTML.slice(0, 80)));
      assert.deepEqual([await page.evaluate(() => document.documentElement.scrollWidth), wide], [390, []], address);
    });
  }
});

test('all pages begin at the same place and are equally wide, also the blog', async () => {
  const blog = '[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n';
  for (const width of ['normal', 'wide']) {
    for (const layout of ['list', 'cards', 'years']) {
      const changes = {
        'content/config.toml': `${config()}\n${blog}\n[theme]\nwidth = "${width}"\n`,
        'content/blog.toml': `type = "blog"\ntitle = "Blog"\ndescription = "Notes"\nlayout = "${layout}"\n`,
        'content/blog/one.md': '---\ntitle: One\ndate: 2025-11-18\ntags: [Engines]\n---\nText\n',
      };
      await visit(changes, 'awards/', { viewport: { width: 1600, height: 900 } }, async (page, url) => {
        const places = new Set<string>();
        for (const address of ['awards/', 'publications/', 'blog/', 'blog/tags/engines/', 'cv/']) {
          await page.goto(url + address);
          places.add(await page.locator('main h1').first().evaluate((title) => {
            const { left, right, top } = title.getBoundingClientRect();
            return [left, right, top].map(Math.round).join(' ');
          }));
        }
        assert.equal(places.size, 1, `${width}, ${layout}: ${[...places].join(' | ')}`);
      });
    }
  }
});

test('the text of a post is as wide as other pages and in the same sizes', async () => {
  const text = 'Text\n\n## Heading\n\nMore\n\n## Second\n\n## Third\n\n```js\nconst long = 1;\n```\n\n| A | B |\n| - | - |\n| 1 | 2 |\n';
  const changes = {
    'content/config.toml': `${config()}\n[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n`,
    'content/blog.toml': 'type = "blog"\ntitle = "Blog"\n',
    'content/blog/one.md': `---\ntitle: One\ndescription: Lead\ndate: 2025-11-18\n---\n${text}`,
    'content/cv.toml': 'type = "text"\ntitle = "CV"\ndescription = "Lead"\nsource = "cv.md"\n',
    'content/cv.md': text,
  };
  for (const width of [1280, 1000, 390]) {
    await visit(changes, 'cv/', { viewport: { width, height: 900 } }, async (page, url) => {
      const look = () => page.locator('main').evaluate((main) => {
        const place = (element: Element) => [element.getBoundingClientRect().left, element.getBoundingClientRect().right].map(Math.round);
        const size = (selector: string) => getComputedStyle(main.querySelector(selector)!).fontSize;
        return { title: place(main.querySelector('h1')!), code: place(main.querySelector('.code')!), sizes: ['.markdown:has(h2) > p', '.markdown h2', 'pre', 'td'].map(size) };
      });
      const other = await look();
      await page.goto(`${url}blog/one/`);
      const post = await look();
      assert.deepEqual(post, other, String(width));
      assert.deepEqual(post.sizes, ['16px', '24px', '14px', '14px']);
      assert.equal(await page.locator('.blog-contents-beside').isVisible(), width === 1280);
    });
  }
});

test('buttons without a heading stand close to the text above them', async () => {
  const button = (title: string) => `[[sections]]\ntype = "links"\n${title}links = [{ label = "As PDF", url = "/slides.pdf" }]\n`;
  const page = `type = "text"\ntitle = "CV"\nsource = "cv.md"\n${button('')}${button('title = "More"\n')}`;
  await visit({ 'content/cv.toml': page }, 'cv/', { viewport: { width: 1280, height: 900 } }, async (page) => {
    const [text, close, further] = await page.locator('main section').evaluateAll((sections) => sections.map((section) => section.getBoundingClientRect()).map(({ top, bottom }) => ({ top, bottom })));
    assert.deepEqual([close.top - text.bottom, further.top - close.bottom].map(Math.round), [24, 40]);
  });
});

test('a full date in the news stays on one line', async () => {
  const news = `[[news]]\ndate = "2026-12-24"\ncontent = "The engine is finished."\n\n${files['content/news.toml']}`;
  await visit({ 'content/news.toml': news }, '', { viewport: { width: 1200, height: 800 } }, async (page) => {
    const [full, short] = await Promise.all(['2026-12-24', '2025-11'].map(async (date) => (await page.getByText(date, { exact: true }).boundingBox())!));
    assert.equal(full.height, short.height);
    const [finished, runs] = await Promise.all(['The engine is finished.', 'The engine runs.'].map(async (text) => (await page.getByText(text).boundingBox())!.x));
    assert.equal(finished, runs, 'the texts stand below each other');
  });
});

test('a page with a script keeps its place in another language', async () => {
  const text = (word: string) => Array.from({ length: 30 }, (_, index) => `## ${word} ${index}\n\n${word} text\n`).join('\n');
  const page = 'type = "about"\ntitle = "Page"\n[[sections]]\ntype = "markdown"\nsource = "cv.md"\n[[sections]]\nid = "map"\ntype = "embed"\nhtml = "<script>window.hasRun = true</script><div style=\\"height: 60rem\\">Map</div>"\n[[sections]]\ntype = "markdown"\nsource = "cv.md"\n';
  await visit({ 'content/cv.toml': page, 'content/cv.md': text('One'), 'content_zh/cv.md': text('一\n\n二\n\n三') }, 'cv/', { viewport: { width: 1280, height: 800 } }, async (page, url) => {
    const top = () => page.locator('#map').evaluate((element) => Math.round(element.getBoundingClientRect().top));
    await page.locator('#map').evaluate((element) => scrollTo({ top: scrollY + element.getBoundingClientRect().top - 200, behavior: 'instant' }));
    const before = await top();
    await page.locator('nav summary', { hasText: 'English' }).click();
    await openMenu(page).getByText('中文').click();
    await page.waitForURL(`${url}zh/cv/`);
    await page.locator('nav button:visible').waitFor();
    await page.waitForTimeout(100);
    assert.ok(Math.abs(await top() - before) <= 2, `${before} became ${await top()}`);
    await page.reload();
    await page.locator('nav button:visible').waitFor();
    assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  });
});
