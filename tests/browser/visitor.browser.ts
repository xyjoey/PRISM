// Opens finished websites in a real browser and uses them like a visitor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { buildEngine, writeSite, type Engine } from '../../engine/node/build.ts';
import { serve } from '../../engine/node/serve.ts';
import { files, publicFiles } from '../schema/example-site.ts';

const repository = path.resolve(import.meta.dirname, '../..');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-browser-'));
const example = path.join(folder, 'example');
let engine: Engine;
let browser: Browser;

const paper = (title: string) => `@article{same, title = {${title}}, author = {Ada Lovelace}, year = {1850}}\n`;
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** A website of its own, so that the tests do not depend on what is in content/. */
function writeExample() {
  const site: Record<string, string | Uint8Array> = {
    ...files,
    'content/config.toml': files['content/config.toml'].replace('switcher = false', 'switcher = true'),
    // People copy an entry and forget to change its key
    'content/publications.bib': files['content/publications.bib'] + paper('Alpha Paper') + paper('Beta Paper'),
    ...Object.fromEntries(Object.keys(publicFiles).map((name) => [`public/${name}`, pixel])),
    'public/icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  };
  for (const [file, content] of Object.entries(site)) {
    fs.mkdirSync(path.dirname(path.join(example, file)), { recursive: true });
    fs.writeFileSync(path.join(example, file), content);
  }
}

before(async () => {
  writeExample();
  [engine, browser] = await Promise.all([buildEngine(), chromium.launch()]);
});
after(async () => {
  await browser?.close();
  fs.rmSync(folder, { recursive: true, force: true });
});

const sites = [
  { name: 'example', root: example, base: '/' },
  { name: 'example in a subfolder', root: example, base: '/my-repo/' },
  { name: 'website in content/', root: repository, base: '/' },
];

for (const { name, root, base } of sites) {
  describe(name, () => {
    const isExample = root === example;
    const out = path.join(folder, 'websites', name, 'out');
    let server: Awaited<ReturnType<typeof serve>>;
    let addresses: string[];

    before(async () => {
      const pages = writeSite(engine, { root, out, base });
      addresses = pages.filter((file) => file.endsWith('index.html') && !file.startsWith('404')).map((file) => file.replace(/index\.html$/, ''));
      server = await serve({ folder: out, base, port: 0 });
    });
    after(() => server?.close());

    /** Runs the steps in a window of its own. Errors in the console and requests that fail count as mistakes. */
    async function visit(address: string, steps: (page: Page) => Promise<void>, options: BrowserContextOptions = {}) {
      const context = await browser.newContext({ locale: 'en-US', colorScheme: 'light', ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const problems: string[] = [];
      const isExpected = (url: string) => url === server.url + address && address === 'no-such-page/';
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('console', (message) => {
        const { url } = message.location();
        // The owner's pages may hold something from another website, and its mistakes are not ours
        if (message.type() === 'error' && !isExpected(url) && (isExample || url.startsWith(server.url))) problems.push(message.text());
      });
      page.on('request', (request) => {
        if (isExample && !request.url().startsWith(server.url) && !request.url().startsWith('data:')) problems.push(`asks for ${request.url()}`);
      });
      page.on('response', (response) => {
        if (response.status() >= 400 && response.url().startsWith(server.url) && !isExpected(response.url())) problems.push(`${response.status()} ${response.url()}`);
      });

      try {
        await page.goto(server.url + address);
        // The button only appears once the scripts run
        if (isExample) await themeButton(page).waitFor();
        await steps(page);
        assert.deepEqual(problems, []);
      } finally {
        await context.close();
      }
    }

    const heading = (page: Page) => page.locator('main').locator('h1, h2').first().innerText();
    const pageLinks = (page: Page) => page.locator('nav a[href$="/"]:visible');
    const themeButton = (page: Page) => page.locator('nav button[title*="theme" i]:visible');

    test('every page opens', async () => {
      assert.ok(addresses.length > 1);
      for (const address of addresses) {
        await visit(address, async (page) => {
          assert.notEqual(await page.title(), '');
          assert.notEqual(await page.locator('main').innerText(), '');
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the window');
        });
      }
    });
    if (!isExample) return;

    test('the menu, back and forward change the page without loading it again', async () => {
      await visit('', async (page) => {
        await page.evaluate(() => Object.assign(window, { isSamePage: true }));
        const links = pageLinks(page);
        const seen: { url: string; heading: string }[] = [];

        for (let index = 0; index < (await links.count()); index += 1) {
          const url = await links.nth(index).evaluate((link: HTMLAnchorElement) => link.href);
          if (url === seen.at(-1)?.url) continue;
          await links.nth(index).click();
          await page.waitForURL(url);
          // The heading of the last page may still fade out
          await page.waitForTimeout(400);
          seen.push({ url, heading: await heading(page) });
        }
        assert.ok(new Set(seen.map((place) => place.heading)).size > 2, JSON.stringify(seen));

        for (const [move, place] of [['goBack', seen.at(-2)!], ['goBack', seen.at(-3)!], ['goForward', seen.at(-2)!]] as const) {
          await page[move]();
          await page.waitForURL(place.url);
          await page.waitForTimeout(400);
          assert.equal(await heading(page), place.heading);
        }
        assert.ok(await page.evaluate(() => 'isSamePage' in window), 'the browser loaded a whole page');
      });
    });

    test('theme and language can be changed and are remembered', async () => {
      await visit('', async (page) => {
        const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        const light = await background();
        for (let clicks = 0; clicks < 3 && !(await page.locator('html.dark').count()); clicks += 1) await themeButton(page).click();
        await page.locator('html.dark').waitFor();

        await page.locator('nav button:visible', { hasText: 'English' }).click();
        await page.locator('nav button:visible', { hasText: '中文' }).click();
        await page.locator('html[lang="zh"]').waitFor();
        const chinese = await heading(page);

        await page.reload();
        await page.locator('html.dark[lang="zh"]').waitFor();
        await page.locator('nav button:visible', { hasText: '中文' }).waitFor();
        assert.equal(await heading(page), chinese);
        await page.waitForFunction((old) => getComputedStyle(document.body).backgroundColor !== old, light);
      });
    });

    test('the search finds papers', async () => {
      await visit('publications/', async (page) => {
        const papers = page.locator('main h3');
        const all = await papers.count();
        const title = await papers.first().innerText();
        const search = page.locator('main input[type="text"], main input[type="search"]').first();

        for (const wanted of [title, 'Beta Paper']) {
          await search.fill(wanted.toLowerCase());
          await page.waitForFunction((only) => [...document.querySelectorAll('main h3')].map((paper) => paper.textContent).join() === only, wanted);
        }
        await search.fill('no paper has this title');
        await page.waitForFunction(() => document.querySelectorAll('main h3').length === 0);
        await search.fill('');
        await page.waitForFunction((count) => document.querySelectorAll('main h3').length === count, all);
      });
    });

    test('an unknown address shows the 404 page with a menu that works', async () => {
      await visit('no-such-page/', async (page) => {
        await page.getByText('404').first().waitFor();
        await pageLinks(page).last().click();
        await page.waitForURL((url) => !url.pathname.includes('no-such-page'));
        await page.locator('main').locator('h1, h2').first().waitFor();
      });
    });

    test('the menu opens on a phone', async () => {
      await visit('', async (page) => {
        const links = pageLinks(page);
        const closed = await links.count();
        await page.locator('nav button[aria-expanded="false"]:visible').last().click();
        await page.waitForFunction((count) => [...document.querySelectorAll<HTMLElement>('nav a')].filter((link) => link.offsetParent).length > count, closed);
        const url = await links.last().evaluate((link: HTMLAnchorElement) => link.href);
        await links.last().click();
        await page.waitForURL(url);
        await page.waitForFunction((count) => [...document.querySelectorAll<HTMLElement>('nav a')].filter((link) => link.offsetParent).length === count, closed);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the phone');
      }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    });
  });
}
