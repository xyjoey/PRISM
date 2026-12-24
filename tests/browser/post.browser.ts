// Opens a post in a real browser, and uses what is in its text like a reader.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { chromium, type Browser, type Page } from 'playwright';
import { buildEngine, writeSite } from '../../engine/node/build.ts';
import { serve } from '../../engine/node/serve.ts';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-post-'));
let server: Awaited<ReturnType<typeof serve>>;
let browser: Browser;

const post = `---
title: A post
date: 2026-01-01
---
![Curves](/plot.svg "Figure 1: Curves")

\`\`\`python title="step.py"
y = y + dt * f(y)
\`\`\`

https://www.youtube.com/watch?v=dQw4w9WgXcQ

> [!PROOF]- Proof
> Hidden text

- [x] done
- [ ] open

## What is a gradient flow?
`;

const site = {
  'content/config.toml': '[site]\ntitle = "Ada"\n[author]\nname = "Ada Lovelace"\n[social]\n[features]\n[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n',
  'content/about.toml': 'type = "about"\n',
  'content/blog.toml': 'type = "blog"\ntitle = "Blog"\n',
  'content/blog/a.md': post,
  'public/plot.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="2400" height="1200"><rect width="2400" height="1200" fill="teal"/></svg>',
};

before(async () => {
  for (const [file, text] of Object.entries(site)) {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.writeFileSync(path.join(folder, file), text);
  }
  const out = path.join(folder, 'out');
  const [engine, started] = await Promise.all([buildEngine(), chromium.launch()]);
  browser = started;
  writeSite(engine, { root: folder, out, base: '/' });
  server = await serve({ folder: out, base: '/', port: 0 });
});
after(async () => {
  await browser?.close();
  await server?.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

/** Runs the steps on the page of the post, and returns the addresses on other websites that it asked for. */
async function read(steps: (page: Page) => Promise<void>, options = {}): Promise<string[]> {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'], ...options });
  const asked: string[] = [];
  await context.route((url) => url.origin !== new URL(server.url).origin, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: 'text/html', body: 'player' });
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10_000);
    await page.goto(`${server.url}blog/a/`);
    await steps(page);
  } finally {
    await context.close();
  }
  return asked;
}

test('code is copied, a picture opens in full size, and a video asks its website only when it starts', async () => {
  const asked = await read(async (page) => {
    // The menu of colours only appears once the scripts run
    await page.locator('nav button[title*="theme" i]:visible').waitFor();
    await page.locator('.code-copy').click();
    await page.locator('.code-copy[data-copied]').waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'y = y + dt * f(y)');

    const picture = page.locator('.enlarge img');
    assert.deepEqual(await picture.evaluate((image: HTMLImageElement) => [image.getAttribute('width'), image.getAttribute('height')]), ['2400', '1200']);
    await picture.click();
    const enlarged = page.locator('dialog.enlarged[data-larger] img');
    const width = () => enlarged.evaluate((image: HTMLImageElement) => image.width);
    assert.equal(await width(), 1280);
    await enlarged.click();
    assert.ok(await width() > 2400);
    await page.keyboard.press('Escape');
    await enlarged.waitFor({ state: 'detached' });
    // The way back closes a picture first
    await picture.click();
    await enlarged.waitFor();
    await page.evaluate(() => window.history.back());
    await enlarged.waitFor({ state: 'detached' });
    assert.ok(page.url().endsWith('/blog/a/'));

    await page.locator('.video-start').click();
    await page.frameLocator('.markdown iframe').getByText('player').waitFor();
  });
  assert.deepEqual(asked, ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1']);
});

test('code is copied on a website without https, too', async () => {
  await read(async (page) => {
    await page.locator('nav button[title*="theme" i]:visible').waitFor();
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      document.addEventListener('copy', () => document.body.setAttribute('data-copy', getSelection()!.toString()));
    });
    await page.locator('.code-copy').click();
    await page.locator('.code-copy[data-copied]').waitFor();
    assert.equal(await page.locator('body').getAttribute('data-copy'), 'y = y + dt * f(y)');
  });
});

test('without scripts everything can be read, and pictures and videos are links', async () => {
  const asked = await read(async (page) => {
    await page.locator('summary', { hasText: 'Proof' }).click();
    await page.getByText('Hidden text').waitFor();
    assert.equal(await page.locator('.video-start').getAttribute('href'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.ok((await page.locator('.enlarge').evaluate((link: HTMLAnchorElement) => link.href)).endsWith('/plot.svg'));
  }, { javaScriptEnabled: false });
  assert.deepEqual(asked, []);
});

test('on paper, closed parts are open and tasks keep their boxes', async () => {
  await read(async (page) => {
    await page.emulateMedia({ media: 'print' });
    assert.ok(await page.getByText('Hidden text').evaluate((element) => element.checkVisibility({ contentVisibilityAuto: true })));
    assert.equal(await page.locator('.task-list-item input:visible').count(), 2);
    assert.equal(await page.locator('.code-copy:visible').count(), 0);
  });
});

test('the sign beside a heading takes no line and no width on phones', async () => {
  await read(async (page) => {
    const heading = page.locator('.markdown h2');
    for (let width = 320; width <= 420; width += 4) {
      await page.setViewportSize({ width, height: 700 });
      const [shown, hidden, wide] = await heading.evaluate((element: HTMLElement) => {
        const height = element.offsetHeight;
        const sign = element.querySelector<HTMLElement>('.heading-link')!;
        const page = document.documentElement;
        const wide = page.scrollWidth - page.clientWidth;
        sign.style.display = 'none';
        const without = element.offsetHeight;
        sign.style.display = '';
        return [height, without, wide];
      });
      assert.equal(shown, hidden, `${width} px`);
      assert.equal(wide, 0, `${width} px`);
    }
  }, { hasTouch: true, isMobile: true });
});
