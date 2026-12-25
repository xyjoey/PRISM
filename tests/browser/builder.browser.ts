// Makes a website with the Builder, the way somebody does who has never seen it.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { build } from 'vite';
import * as playwright from 'playwright';
import { buildBuilder, builderBuild, exampleSite } from '../../engine/builder/server/build.ts';
import { serveBuilder, type BuilderServer } from '../../engine/builder/server/server.ts';
import { sendStatic } from '../../engine/node/serve.ts';
import { makeFolder, read, repository, write } from '../node/project.ts';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'firefox' | 'webkit';
const bibtex = '@article{Hopper_1952, title={The Education of a Computer}, DOI={10.1000/hopper}, journal={Proceedings of the ACM}, author={Hopper, Grace and Lovelace, Ada}, year={1952}, month=may }';
const picture = path.join(repository, 'public/bio.jpg');

let browser: playwright.Browser;
before(async () => {
  browser = await playwright[engineName].launch();
});
after(() => browser?.close());

function copyTemplate(): string {
  const root = path.join(makeFolder(), 'site');
  for (const name of fs.readdirSync(repository).filter((entry) => /^(content(_\w+)?|public)$/.test(entry))) fs.cpSync(path.join(repository, name), path.join(root, name), { recursive: true });
  return root;
}

function addBlog(root: string) {
  write(root, 'content/blog.toml', 'type = "blog"\ntitle = "Blog"\n');
  const config = read(root, 'content/config.toml');
  if (!/^target = "blog"/m.test(config)) write(root, 'content/config.toml', `${config}\n[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n`);
}

/** Opens the Builder. Errors in the console count as mistakes, and other websites cannot be reached. */
async function visit(url: string, steps: (page: playwright.Page) => Promise<void>, options: playwright.BrowserContextOptions = {}, expected?: RegExp) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1360, height: 860 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.WAIT ?? 15_000));
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  // In a frame of its own, WebKit does not find the pictures of its buttons for videos.
  // "412" is how the server says that a file has changed. Zod tries out whether it may use eval(), and only Firefox reports that it may not.
  page.on('console', (message) => message.type() === 'error' && !/412|unsafe-eval|^Button failed to load/.test(message.text()) && !expected?.test(message.text()) && problems.push(`${message.text()} ${message.location().url}`));
  await context.route((address) => address.hostname !== '127.0.0.1', (route) =>
    route.request().url().startsWith('https://doi.org/10.1000')
      ? route.fulfill({ contentType: 'application/x-bibtex', headers: { 'access-control-allow-origin': '*' }, body: bibtex })
      : route.abort());
  try {
    await page.goto(url);
    await steps(page);
    assert.deepEqual(problems, []);
  } finally {
    await context.close();
  }
}

const preview = (page: playwright.Page) => page.frameLocator('iframe');
/** What a browser has on its clipboard, put into a text */
const paste = (text: playwright.Locator, data: Record<string, string>) => text.evaluate((area, given) => {
  const clipboardData = new DataTransfer();
  for (const [type, value] of Object.entries(given)) clipboardData.setData(type, value);
  // Firefox does not take the data in the constructor
  area.dispatchEvent(Object.defineProperty(new ClipboardEvent('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: clipboardData }));
}, data);
/** Tries it again until it is right. */
async function until(check: () => void | Promise<void>) {
  for (let wait = 0; ; wait += 1) {
    try {
      return await check();
    } catch (error) {
      if (wait > 50) throw error;
      await new Promise((done) => setTimeout(done, 100));
    }
  }
}
const saved = (page: playwright.Page) => page.locator('.status', { hasText: /^(All changes saved|已全部保存|Saved in this browser|已保存在当前浏览器)/ }).waitFor();

describe('in a folder', () => {
  let app: string;
  let root: string;
  let server: BuilderServer;
  before(async () => {
    app = await buildBuilder();
    root = copyTemplate();
    server = await serveBuilder({ root, app, port: 0 });
  });
  after(() => server?.close());
  const expectFile = async (name: string, text: RegExp) => {
    for (let wait = 0; wait < 50 && !text.test(read(root, name)); wait += 1) await new Promise((done) => setTimeout(done, 100));
    assert.match(read(root, name), text);
  };

  test('a new user gets a name, a photo, a text and a paper onto the site', () => visit(server.url, async (page) => {
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByLabel('Your name').fill('Grace Hopper');
    await page.getByLabel('Position').fill('Professor');
    await page.locator('.dialog input[accept^=image]').setInputFiles(picture);
    await page.getByRole('button', { name: 'Use this photo' }).click();
    await page.getByRole('button', { name: 'Finish now' }).click();
    await preview(page).getByRole('heading', { name: 'Grace Hopper' }).waitFor();
    assert.equal(await preview(page).getByText('Jiale').count(), 0);

    // The grey hint opens the text
    await preview(page).getByText('A few sentences about you').click();
    await page.locator('.markdown textarea:focus').waitFor();
    await page.keyboard.type('I teach computers **English**.');
    await preview(page).getByText('I teach computers English.').waitFor();

    await page.getByRole('button', { name: 'Add a paper' }).click();
    await page.getByLabel('Add a paper').fill('10.1000/hopper');
    await page.getByRole('button', { name: 'Find' }).click();
    await page.getByRole('button', { name: 'Add this paper' }).click();
    await preview(page).getByText('The Education of a Computer').waitFor();
    await saved(page);

    assert.match(read(root, 'content/config.toml'), /name = "Grace Hopper"/);
    assert.equal(read(root, 'content/bio.md').trim(), 'I teach computers **English**.');
    assert.match(read(root, 'content/publications.bib'), /title = \{The Education of a Computer\}/);
    assert.ok(fs.statSync(path.join(root, 'public/photo.jpg')).size > 1000);
    assert.ok(!fs.existsSync(path.join(root, 'public/bio.jpg')));
  }));

  test('a paper can be written by hand, letter by letter', () => visit(server.url, async (page) => {
    await page.locator('.rail').getByText('Publications').click();
    await page.getByRole('button', { name: 'Fill it in myself' }).click();
    const title = page.getByLabel('Title', { exact: true });
    await title.click();
    await page.keyboard.type('Notes on {COBOL} ');
    // The brace is still open here, so the text waits in its field
    await page.keyboard.type('and {A-0');
    await page.getByText('The braces { } do not match').waitFor();
    await page.keyboard.type('}');
    await page.getByText('The braces { } do not match').waitFor({ state: 'detached' });
    assert.equal(await title.inputValue(), 'Notes on {COBOL} and {A-0}');

    await page.getByPlaceholder('Add authors').fill('Hopper, Grace; van der Berg, Jan');
    await page.keyboard.press('Enter');
    await page.getByLabel('Status').selectOption({ label: 'Own words…' });
    await page.getByLabel('Own words…').click();
    await page.keyboard.type('In press');
    await page.getByLabel('Abstract').click();
    await page.keyboard.type('First line. ');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second paragraph.');
    assert.equal(await page.getByLabel('Abstract').inputValue(), 'First line. \n\nSecond paragraph.');
    await preview(page).getByText('Notes on COBOL and A-0').waitFor();
    await saved(page);

    const bib = read(root, 'content/publications.bib');
    assert.match(bib, /title = \{Notes on \{COBOL\} and \{A-0\}\}/);
    assert.match(bib, /author = \{Hopper, Grace and van der Berg, Jan\}/);
    assert.match(bib, /status = \{In press\}/);
    assert.match(bib, /Second paragraph\./);
    // The key follows what was typed, until somebody chooses another one
    assert.match(bib, /@article\{hopper\d{4}notes,/);
    await page.locator('summary', { hasText: 'Details' }).click();
    const key = page.getByLabel('Citation key');
    await key.fill('my notes');
    await page.getByText('A key is one word').waitFor();
    await key.fill('mine');
    await key.press('Enter');
    await expectFile('content/publications.bib', /@article\{mine,/);
  }));

  test('the search and the filters of the papers can be switched off', () => visit(server.url, async (page) => {
    await page.locator('.rail').getByText('Publications').click();
    await page.getByText('Page and buttons').click();
    const filters = page.getByRole('group', { name: 'Search and filters' });
    const search = preview(page).getByPlaceholder('Search publications');
    await search.waitFor();
    for (const chosen of await filters.getByRole('checkbox', { checked: true }).all().then((all) => all.reverse())) await chosen.uncheck();
    await search.waitFor({ state: 'detached' });
    await expectFile('content/publications.toml', /^filters = \[\]/m);
    // The page has not scrolled away with the hidden boxes
    assert.equal(await page.evaluate(() => document.scrollingElement?.scrollTop), 0);
  }));

  test('trying several photos leaves one', () => visit(server.url, async (page) => {
    await page.locator('.rail').getByText('About you').click();
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.locator('.picture-field input[type=file]').first().setInputFiles(picture);
      await page.getByRole('button', { name: 'Use this photo' }).click();
      await page.locator('.dialog').waitFor({ state: 'detached' });
    }
    await saved(page);
    // The photo from the visit before stays, too, because it could have come from anywhere
    assert.equal(fs.readdirSync(path.join(root, 'public')).filter((name) => name.startsWith('photo')).length, 2);
  }));

  test('the preview follows quickly, and undo takes everything back', () => visit(server.url, async (page) => {
    await page.locator('.rail').getByText('About you').click();
    const name = page.getByLabel('Your name', { exact: true });
    await preview(page).getByRole('heading', { name: 'Grace Hopper' }).waitFor();
    const times: number[] = [];
    for (const text of ['Grace M. Hopper', 'Grace Murray Hopper', 'Rear Admiral Grace Hopper']) {
      const start = performance.now();
      await name.fill(text);
      await preview(page).getByRole('heading', { name: text, exact: true }).waitFor();
      times.push(performance.now() - start);
    }
    // Slow computers get some room
    assert.ok(Math.min(...times) < 600, `${times.map(Math.round).join(', ')} ms`);
    console.log(`The preview followed after ${times.map(Math.round).join(', ')} ms`);

    await page.keyboard.press('ControlOrMeta+z');
    await preview(page).getByRole('heading', { name: 'Grace Hopper', exact: true }).waitFor();
    await saved(page);
    assert.match(read(root, 'content/config.toml'), /name = "Grace Hopper"/);
  }));

  test('a page can be added, moved with the keyboard and deleted', () => visit(server.url, async (page) => {
    await page.getByRole('button', { name: 'Add page' }).click();
    await page.getByRole('button', { name: 'Teaching' }).click();
    await page.getByRole('button', { name: 'Add an entry' }).click();
    await page.locator('.item-body input:focus').waitFor();
    await page.keyboard.type('Compilers for beginners');
    await preview(page).getByText('Compilers for beginners').waitFor();

    await page.getByRole('button', { name: 'Move “Teaching”' }).focus();
    await page.keyboard.press('ArrowUp');
    await preview(page).locator('nav').getByText('Teaching').first().waitFor();
    // An entry of the menu is never without a name
    await page.getByLabel('Name in the menu').fill('');
    assert.deepEqual(await page.locator('.rail li .place').allInnerTexts(), ['About', 'Teaching', 'Publications']);

    await page.getByRole('button', { name: 'Delete page' }).click();
    await page.locator('.dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await saved(page);
    assert.ok(!fs.existsSync(path.join(root, 'content/teaching.toml')));
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.locator('.rail').getByText('Teaching').waitFor();
    await saved(page);
    assert.match(read(root, 'content/teaching.toml'), /Compilers for beginners/);
  }));

  test('the search of a long blog works in the preview, also after a change', async () => {
    const site = copyTemplate();
    for (let number = 10; number < 30; number++) write(site, `content/blog/week-${number}.md`, `---\ntitle: Week ${number}\ndate: 2025-01-${number}\n---\n\nText.\n`);
    const other = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(other.url, async (page) => {
        await page.locator('.rail').getByText('Blog', { exact: true }).click();
        const search = preview(page).getByRole('searchbox', { name: 'Search posts' });
        // On the second page of the list
        await search.fill('week 11');
        await preview(page).getByRole('status').getByText('1 post').waitFor();
        write(site, 'content/blog/week-12.md', '---\ntitle: Another week 11\n---\n');
        await preview(page).getByRole('status').getByText('2 posts').waitFor();
      });
    } finally {
      await other.close();
    }
  });

  test('many posts are found, selected and changed at once', async () => {
    for (let number = 10; number < 24; number++) write(root, `content/blog/post-${number}.md`, `---\ntitle: Post ${number}\ndate: 2025-01-${number}\ntags: [Old]\n---\n\nSee [another](/blog/post-10/).\n`);
    write(root, 'content/blog.toml', 'type = "blog"\ntitle = "Blog"\n');
    write(root, 'content/config.toml', `${read(root, 'content/config.toml')}\n[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n`);
    await visit(server.url, async (page) => {
      await preview(page).getByRole('heading', { name: 'Grace Hopper' }).waitFor();
      await page.keyboard.press('ControlOrMeta+k');
      await page.getByRole('combobox', { name: 'Search' }).fill('post 23');
      await page.getByRole('option', { name: /Post 23/ }).waitFor();
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('menuitem', { name: 'Change address' }).click();
      await page.getByRole('textbox', { name: 'Address' }).fill('The last one');
      await page.keyboard.press('Enter');
      await page.getByText('New address: /blog/the-last-one').waitFor();
      await page.getByRole('button', { name: 'Posts' }).click();

      await page.getByRole('button', { name: 'Select', exact: true }).click();
      await page.getByRole('checkbox', { name: 'Select “Post 23”' }).click();
      await page.getByRole('checkbox', { name: 'Select “Post 14”' }).click({ modifiers: ['Shift'] });
      await page.getByRole('button', { name: 'Make drafts' }).click();
      await page.getByText('Drafts: 10').waitFor();
      await page.getByRole('button', { name: 'Tags', exact: true }).click();
      await page.getByRole('button', { name: /^Old/ }).click();
      await page.getByRole('button', { name: 'Done', exact: true }).click();
      await saved(page);
      assert.equal(read(root, 'content/blog/post-14.md'), '---\ntitle: Post 14\ndate: 2025-01-14\ndraft: true\n---\n\nSee [another](/blog/post-10/).\n');
      assert.match(read(root, 'content/blog/post-13.md'), /tags: \[Old\]/);
      assert.ok(fs.existsSync(path.join(root, 'content/blog/the-last-one.md')) && !fs.existsSync(path.join(root, 'content/blog/post-23.md')));

      // One step back for all of them
      await page.getByRole('button', { name: 'Undo' }).click();
      await saved(page);
      assert.match(read(root, 'content/blog/post-14.md'), /tags: \[Old\]\ndraft: true/);

      // A file moves under its new name, and back
      await page.locator('.rail').getByText('Pictures and files').click();
      await page.getByRole('button', { name: /favicon\.svg/ }).first().click();
      await page.getByLabel('Name', { exact: true }).fill('Favicon');
      await page.keyboard.press('Enter');
      await page.getByText('New name: Favicon.svg').waitFor();
      await saved(page);
      assert.ok(fs.readdirSync(path.join(root, 'public')).includes('Favicon.svg'));
      assert.match(read(root, 'content/config.toml'), /favicon = "\/Favicon\.svg"/);
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Undo' }).click();
      await saved(page);
      assert.ok(fs.readdirSync(path.join(root, 'public')).includes('favicon.svg'));
    });
  });

  test('a long post stays where it is while somebody writes in it', async () => {
    const paragraphs = Array.from({ length: 80 }, (_, index) => `Paragraph ${index} has a few words, **bold ones** and [a link](https://example.org/${index}).`);
    write(root, 'content/blog/long.md', `---\ntitle: A long post\ndate: 2025-02-01\n---\n\n${paragraphs.join('\n\n')}\n`);
    addBlog(root);
    await visit(server.url, async (page) => {
      await page.locator('.rail').getByText('Blog').click();
      await page.getByRole('button', { name: /A long post/ }).click();
      const text = page.getByRole('textbox', { name: 'Text', exact: true });
      const state = () => text.evaluate((area: HTMLTextAreaElement) => ({ top: area.closest('.panel')!.scrollTop, before: area.value.slice(0, area.selectionStart).split('\n').at(-1), height: area.scrollHeight - area.clientHeight }));

      // A click in the preview leads to the same words
      await preview(page).getByText('Paragraph 40 has').click({ position: { x: 5, y: 8 } });
      await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
      const before = await state();
      assert.ok(before.top > 1000 && before.before!.startsWith('Paragraph'), JSON.stringify(before));

      await page.keyboard.type(' new words');
      assert.deepEqual(await state(), { ...before, before: `${before.before} new words` });
      await preview(page).getByText('new words').waitFor();
      await page.keyboard.press('ControlOrMeta+z');
      assert.deepEqual(await state(), before);

      // Whoever closes a menu or a dialog goes on at the same place
      const { x, y } = (await page.getByRole('button', { name: 'Insert', exact: true }).boundingBox())!;
      // Playwright itself would scroll to a button in a bar that stays in sight
      const openMenu = () => page.mouse.click(x + 9, y + 9);
      await openMenu();
      await page.getByRole('menuitem', { name: 'Video' }).waitFor();
      await page.keyboard.press('Escape');
      assert.deepEqual(await state(), before);
      await openMenu();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await page.getByRole('dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      assert.deepEqual(await state(), before);
      assert.ok(await text.evaluate((area) => area === document.activeElement));

      await text.evaluate((area: HTMLTextAreaElement) => {
        const end = area.value.indexOf('\n', area.selectionStart);
        area.setSelectionRange(end, end);
      });
      await paste(text, { 'text/plain': 'x', 'text/html': '<ul><li>one <b>bold</b></li></ul>' });
      await page.keyboard.press('Enter');
      await page.keyboard.type('two');
      await saved(page);
      assert.match(read(root, 'content/blog/long.md'), /\n\n- one \*\*bold\*\*\n- two\n\nParagraph 41/);

      // It is open at the same place after a reload
      const { top } = await state();
      await page.reload();
      await page.getByRole('button', { name: 'Back to draft' }).waitFor();
      assert.ok(Math.abs((await state()).top - top) < 5);

      await page.getByRole('button', { name: 'Back to draft' }).click();
      await page.getByRole('button', { name: 'Publish', exact: true }).waitFor();
      await saved(page);
      assert.match(read(root, 'content/blog/long.md'), /draft: true/);
    });
  });

  test('what is pasted and what other fields do leave the text of a post in order', async () => {
    const site = copyTemplate();
    addBlog(site);
    write(site, 'content/blog/short.md', '---\ntitle: A short post\ndate: 2025-02-02\n---\n\nWords to click on and our paper.\n');
    write(site, 'content_zh/blog/short.md', '---\ntitle: 短文\ndraft: true\n---\n\n未完成。\n');
    const other = await serveBuilder({ root: site, app, port: 0 });
    const isDone = visit(other.url, async (page) => {
      await page.locator('.rail').getByRole('button', { name: /^(Blog|博客)/ }).click();
      await page.getByRole('button', { name: /A short post/ }).click();
      const text = page.getByRole('textbox', { name: 'Text', exact: true });
      const select = (words: string) => text.evaluate((area: HTMLTextAreaElement, wanted) => {
        area.focus();
        area.setSelectionRange(area.value.indexOf(wanted), area.value.indexOf(wanted) + wanted.length);
      }, words);

      // The first tag adds a line above the text, and the click in the preview is over by then
      await preview(page).getByText('Words to click on').click({ position: { x: 20, y: 8 } });
      await page.waitForFunction(() => document.activeElement?.tagName === 'TEXTAREA');
      await page.getByRole('combobox').click();
      await page.keyboard.type('Machine learning, Physics');
      await page.keyboard.press('Enter');
      assert.equal(await text.inputValue(), 'Words to click on and our paper.\n');
      await saved(page);
      assert.match(read(site, 'content/blog/short.md'), /tags:\s*(\[Machine learning, Physics\]|- Machine learning\n\s*- Physics)\n/);

      await select('our paper');
      await page.keyboard.press('ControlOrMeta+k');
      await paste(text, { 'text/plain': 'https://arxiv.org/abs/1706.03762' });
      assert.equal(await text.inputValue(), 'Words to click on and [our paper](https://arxiv.org/abs/1706.03762).\n');

      // Browsers write the style of every letter along
      const style = 'color: rgb(0, 0, 0); font-style: normal; font-weight: 400; white-space: normal;';
      const latex = String.raw`Let $L_{2}$ be $O(n \log n)$, see **Theorem 3** and snake_case.`;
      const cases: Array<[html: string, plain: string, expected: string]> = [
        [`<span style="${style}">${latex}</span>`, latex, latex],
        [`<table style="${style}"><tr><td data-line-number="1"></td><td style="white-space: pre;">def f(x):</td></tr><tr><td></td><td style="white-space: pre;">    return x</td></tr></table>`, 'def f(x):\n    return x', 'def f(x):\n    return x'],
        [`<p style="${style}">Let ${String.raw`$\alpha_1 > 0$`} in <b>Theorem 3</b> for $5 or $6 * 2.</p>`, 'x', String.raw`Let $\alpha_1 > 0$ in **Theorem 3** for \$5 or \$6 \* 2.`],
        ['<b style="font-weight:normal;" id="docs-internal-guid-1"><span style="font-weight:400;white-space:pre;white-space:pre-wrap;">One </span><span style="font-weight:700;white-space:pre;white-space:pre-wrap;">bold</span></b>', 'One bold', 'One **bold**'],
        ['<h2>Title</h2><ol><li>one<ul><li><a href="https://example.org/a_(b)">two</a></li></ul></li></ol><blockquote><p>Wise<br>words</p></blockquote>', 'x', '## Title\n\n1. one\n   - [two](https://example.org/a_(b))\n\n> Wise  \n> words'],
        ['<table><tr><th>A</th><th>B|C</th></tr><tr><td>1</td><td><i>2</i></td></tr></table><pre><code class="language-js">a `b`\n</code></pre>', 'x', '| A | B\\|C |\n| --- | --- |\n| 1 | *2* |\n\n```js\na `b`\n```'],
      ];
      for (const [html, plain, expected] of cases) {
        await text.fill('');
        await paste(text, { 'text/plain': plain, 'text/html': html });
        assert.equal(await text.inputValue(), expected);
      }

      // An unfinished translation does not get out with the original
      await page.getByRole('button', { name: 'Back to draft' }).click();
      await page.getByRole('button', { name: 'Publish', exact: true }).click();
      await page.getByText('Published in English.').waitFor();
      await saved(page);
      assert.match(read(site, 'content_zh/blog/short.md'), /draft: true/);
      assert.doesNotMatch(read(site, 'content/blog/short.md'), /draft/);
      await page.getByRole('button', { name: '中文', exact: true }).click();
      await page.getByRole('button', { name: 'Publish', exact: true }).click();
      await page.getByRole('button', { name: 'Back to draft' }).waitFor();
      await saved(page);
      assert.doesNotMatch(read(site, 'content_zh/blog/short.md'), /draft/);

      // And taken back alone, it leaves the original where it is
      await page.getByRole('button', { name: 'Back to draft' }).click();
      await page.getByText('The Chinese version is a draft again.').waitFor();
      await saved(page);
      assert.match(read(site, 'content_zh/blog/short.md'), /draft: true/);
      assert.doesNotMatch(read(site, 'content/blog/short.md'), /draft/);
    });
    await isDone.finally(() => other.close());
  });

  test('boxes, video files, authors and papers are added to a post without knowing their signs', async () => {
    const site = copyTemplate();
    addBlog(site);
    write(site, 'content/blog/short.md', '---\ntitle: A short post\ndate: 2025-02-02\n---\n\nOne sentence.\n');
    write(site, 'content/publications.bib', '@article{noether1918, title = {Invariant, or {Variation} Problems}, author = {Emmy Noether and Felix Klein}, year = {1918}}\n@article{b, title = {Rings}, author = {Emmy Noether}, year = {1921}}\n');
    const other = await serveBuilder({ root: site, app, port: 0 });
    const isDone = visit(other.url, async (page) => {
      await page.locator('.rail').getByRole('button', { name: /^Blog/ }).click();
      await page.getByRole('button', { name: /A short post/ }).click();
      const text = page.getByRole('textbox', { name: 'Text', exact: true });
      await text.press('ControlOrMeta+a');

      await page.getByRole('button', { name: 'Insert', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Box' }).click();
      await page.getByLabel('Kind').selectOption({ label: 'Theorem' });
      await page.getByLabel('Title', { exact: true }).last().fill('Main result');
      await page.keyboard.press('Enter');
      assert.equal((await text.inputValue()).trim(), '> [!THEOREM] Main result\n> One sentence.');
      await preview(page).getByText('Main result').waitFor();

      // Two times Enter ends the box
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      await page.keyboard.type('After it.');
      await text.evaluate((area) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(['x'], 'Wave.mp4', { type: 'video/mp4' }));
        area.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
      });
      await page.waitForFunction(() => /mp4/i.test(document.activeElement!.closest('.panel')!.querySelector<HTMLTextAreaElement>('.writing-area textarea')!.value));
      assert.match(await text.inputValue(), /One sentence\.\n\nAfter it\.\n\n\/[^\n]*wave\.mp4\s*$/i);
      await preview(page).locator('video').waitFor({ state: 'attached' });

      const insert = async (name: string) => {
        await page.getByRole('button', { name: 'Insert', exact: true }).click();
        await page.getByRole('menuitem', { name, exact: true }).click();
      };
      await insert('Video');
      await page.getByLabel('Web address').fill('https://b23.tv/abc123');
      await page.keyboard.press('Enter');
      await page.getByRole('dialog').getByText('does not lead to a video').waitFor();
      await page.getByLabel('Web address').fill('<iframe src="https://www.youtube.com/embed/aqz-KE-bpKQ?start=5&amp;rel=0"></iframe>');
      await page.keyboard.press('Enter');
      assert.match(await text.inputValue(), /\n\nhttps:\/\/www\.youtube\.com\/embed\/aqz-KE-bpKQ\?start=5&rel=0\n\n$/);

      await insert('Code');
      await page.keyboard.type('def f(x):');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Tab');
      await page.keyboard.type('y = x');
      await page.keyboard.press('Enter');
      await page.keyboard.type('return y');
      assert.match(await text.inputValue(), /```python\ndef f\(x\):\n {4}y = x\n {4}return y\n```/);

      // The same in a box, and with signs that are typed at the end
      await text.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(area.value.length, area.value.length));
      await page.keyboard.type('> ```python\ndef g(x):\n');
      await page.keyboard.press('Tab');
      await page.keyboard.type('return x\n```\nWords in the box.');
      assert.match(await text.inputValue(), /> ```python\n> def g\(x\):\n> {5}return x\n> ```\n> Words in the box\.$/);

      await page.getByText('More about this post').click();
      const authors = page.getByRole('combobox', { name: 'Authors' });
      await authors.click();
      await authors.fill('klein');
      await page.getByRole('option', { name: 'Felix Klein' }).click();
      const papers = page.getByRole('combobox', { name: 'Papers' });
      await papers.fill('invariant, or');
      await papers.press('Enter');
      await page.getByRole('button', { name: 'Remove: Invariant, or Variation Problems' }).waitFor();
      await papers.fill('unknown');
      await page.getByText('Nothing found.').waitFor();
      await saved(page);
      const written = read(site, 'content/blog/short.md');
      assert.match(written, /authors:\s*(\[Felix Klein\]|- Felix Klein)\n/);
      assert.match(written, /papers:\s*(\[noether1918\]|- noether1918)\n/);
      assert.match(written, /\n---\n\n> \[!THEOREM\]/);
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
    });
    await isDone.finally(() => other.close());
  });

  test('a section has one list, the one that visitors see', async () => {
    const site = copyTemplate();
    write(site, 'content/about.toml', `${read(site, 'content/about.toml')}\n[[sections]]\ntype = "cards"\ntitle = "Prizes"\nsource = "awards.toml"\n`);
    const own = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(own.url, async (page) => {
        const section = (name: string) => page.locator('.panel .item', { has: page.locator('.item-title', { hasText: name }) }).first();
        const lists = (name: string) => section(name).locator('.item-body .items-head h3');

        await section('News').locator('.item-title').first().click();
        assert.deepEqual(await lists('News').allInnerTexts(), ['News']);
        await section('News').getByRole('button', { name: 'Add an entry' }).click();
        await page.locator('.item-body .markdown textarea').first().fill('My new news');
        await preview(page).getByText('My new news').waitFor();
        await preview(page).getByText('I started my PhD').first().waitFor();

        // The file of a page with cards has a list with another name
        await section('Prizes').locator('.item-title').first().click();
        assert.deepEqual(await lists('Prizes').allInnerTexts(), ['Items']);
        assert.ok(await section('Prizes').locator('.item').count() > 0);
        await saved(page);
        assert.doesNotMatch(read(site, 'content/about.toml'), /items/);
      });
    } finally {
      await own.close();
    }
  });

  test('a language shows what is not translated yet, and a translation can start there', async () => {
    const site = copyTemplate();
    fs.rmSync(path.join(site, 'content_zh/bio.md'));
    write(site, 'content_zh/awards.toml', 'type = "card"\ntitle = "奖项"\nitems = []\n');
    write(site, 'content/config.toml', `${read(site, 'content/config.toml')}\n[text.profile]\nlike = "Say hi"\n`);
    const own = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(own.url, async (page) => {
        const note = page.getByText('In English until you translate it');
        await page.getByRole('button', { name: '中文', exact: true }).first().click();
        await page.locator('.panel .item-title').first().click();
        await note.waitFor();
        const text = page.locator('[id="content_zh/bio.md"]');
        assert.equal(await text.inputValue(), read(site, 'content/bio.md'));
        await page.getByRole('button', { name: 'Site settings' }).click();
        await preview(page).locator(`[data-from='["bio.md"]'] p`).first().click();
        await page.locator('[id="content_zh/bio.md"]:focus').waitFor();
        await text.fill('');
        await text.pressSequentially('我研究潮汐。');
        await preview(page).getByText('我研究潮汐。').waitFor();
        assert.equal(await note.count(), 0);
        await saved(page);
        assert.equal(read(site, 'content_zh/bio.md'), '我研究潮汐。');

        await page.getByRole('button', { name: '奖项' }).first().click();
        await page.getByText('There is no Chinese version of this yet. Visitors see it in English.').first().waitFor();
        await page.getByRole('button', { name: 'Start with a copy of the English text' }).first().click();
        await page.locator('.panel .item').first().waitFor();
        await saved(page);
        assert.match(read(site, 'content_zh/awards.toml'), /^type = "card"\ntitle = "奖项"\n[^]*\[\[items\]\]/);

        // Without its last card, the page is empty and does not show the English ones again
        for (const remove = page.locator('.panel .items').first().getByRole('button', { name: /^Delete: / }); await remove.count() > 0;) await remove.first().click();
        await page.getByText('Left out in Chinese').waitFor();
        await saved(page);
        assert.match(read(site, 'content_zh/awards.toml'), /^items = false$/m);
        await page.getByRole('button', { name: 'As in English' }).click();
        await page.getByRole('button', { name: 'Start with a copy of the English text' }).first().waitFor();

        await page.getByRole('button', { name: 'Site settings' }).click();
        await page.getByText('The same in all languages').first().waitFor();
        await page.getByLabel('Site address', { exact: true }).fill('https://lin.example');
        await saved(page);
        assert.match(read(site, 'content/config.toml'), /url = "https:\/\/lin\.example"/);
        assert.doesNotMatch(read(site, 'content_zh/config.toml'), /lin\.example/);
        // Own words are only right in their own language
        assert.equal(await page.locator('[id="content_zh/config.toml/text/profile/like"]').getAttribute('placeholder'), null);

        await page.getByRole('button', { name: 'About you' }).click();
        const mail = page.getByLabel('E-mail', { exact: true });
        await mail.click();
        await page.locator('.schema-field', { has: mail }).last().getByRole('button', { name: 'Leave out in Chinese' }).click();
        assert.deepEqual([await mail.inputValue(), await mail.getAttribute('placeholder')], ['', 'Left out in Chinese']);
        await saved(page);
        assert.match(read(site, 'content_zh/config.toml'), /^email = false$/m);
      });
    } finally {
      await own.close();
    }
  });

  test('the forms show what the website does without a setting, and with `false` in a translation', async () => {
    const site = copyTemplate();
    write(site, 'content/config.toml', read(site, 'content/config.toml').replace(/^(?:switcher|persist) = .*\n/gm, '').replace('# last_updated', 'last_updated'));
    write(site, 'content/config.toml', read(site, 'content/config.toml').replace('[footer]', '[footer]\ntext = "© Ada"'));
    write(site, 'content_zh/config.toml', 'social = false\nfooter = false\n\n[site]\ntitle = "刘嘉乐"\n');
    write(site, 'content_zh/about.toml', 'profile = false\n');
    const own = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(own.url, async (page) => {
        const isOn = (id: string) => page.locator(`[id="content/config.toml/${id}"]`).isChecked();
        const open = () => page.locator('.panel summary').evaluateAll((all) => all.forEach((summary) => (summary.parentElement as HTMLDetailsElement).open = true));
        await page.getByRole('button', { name: 'Site settings' }).click();
        await open();
        assert.deepEqual([await isOn('footer/show_date'), await isOn('features/enable_one_page_mode')], [true, false]);
        await page.getByRole('button', { name: 'Look' }).click();
        await open();
        assert.equal(await isOn('theme/switcher'), true);

        await page.getByRole('button', { name: 'Site settings' }).click();
        await page.getByRole('button', { name: '中文', exact: true }).first().click();
        await open();
        await page.getByText('Left out in Chinese').waitFor();
        await page.getByRole('button', { name: 'As in English' }).click();
        assert.equal(await page.locator('[id="content_zh/config.toml/footer/text"]').getAttribute('placeholder'), '© Ada');
        const date = page.locator('.schema-field', { has: page.getByLabel('Last updated') }).last();
        assert.equal(await date.getByRole('button', { name: 'Leave out in Chinese' }).count(), 0);

        await page.getByRole('button', { name: 'About you' }).click();
        for (const name of ['Profile', 'Contact']) {
          await page.locator('.panel :is(.items, fieldset)', { hasText: name }).last().getByText('Left out in Chinese').waitFor();
          assert.equal(await page.locator('.panel').getByText(name, { exact: true }).count(), 1);
        }
        for (const left of [1, 0]) {
          await page.getByRole('button', { name: 'As in English' }).first().click();
          assert.equal(await page.getByText('Left out in Chinese').count(), left);
        }
        await saved(page);
        assert.doesNotMatch(read(site, 'content_zh/config.toml') + read(site, 'content_zh/about.toml'), /= false/);
      });
    } finally {
      await own.close();
    }
  });

  test('the preview goes to the bottom of the page as soon as something changes there', async () => {
    const site = copyTemplate();
    write(site, 'content/bio.md', 'Hello.\n');
    const own = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(own.url, async (page) => {
        const frame = page.frameLocator('iframe');
        const isInSight = () => frame.locator('footer').evaluate((element) => element.getBoundingClientRect().top < innerHeight - 30);
        const becomesVisible = async (why: string) => {
          for (const end = Date.now() + 10_000; Date.now() < end && !(await isInSight());) await page.waitForTimeout(50);
          assert.ok(await isInSight(), why);
        };
        await page.getByRole('button', { name: 'Site settings' }).click();
        await page.locator('.panel summary').evaluateAll((all) => all.forEach((summary) => (summary.parentElement as HTMLDetailsElement).open = true));
        await page.locator('[id="content/config.toml/footer/text"]').fill('© Ada');
        await frame.locator('footer', { hasText: '© Ada' }).waitFor();
        await becomesVisible('the first text');
        await frame.locator('body').evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.locator('[id="content/config.toml/footer/show_date"]').uncheck();
        await becomesVisible('the date');
      });
    } finally {
      await own.close();
    }
  });

  test('the photo has the size of the slider, and never leaves its column', async () => {
    const site = copyTemplate();
    write(site, 'content/bio.md', 'Hello.\n');
    write(site, 'content/config.toml', read(site, 'content/config.toml').replace('avatar = "/bio.jpg"', 'avatar = "/bio.jpg"\navatar_size = 100   # so that my hat fits'));
    const own = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(own.url, async (page) => {
        await page.getByRole('button', { name: 'About you' }).click();
        await page.locator('.panel summary').evaluateAll((all) => all.forEach((summary) => (summary.parentElement as HTMLDetailsElement).open = true));
        const slider = page.getByRole('slider', { name: 'Size of the photo' });
        const photo = page.frameLocator('iframe').locator('main [data-origin*="avatar"], main .aspect-square').first();
        const width = () => photo.evaluate((element) => (element as HTMLElement).offsetWidth);
        const usual = await width();
        assert.equal(await slider.inputValue(), '100');

        const drag = async (value: string, share: number) => {
          await slider.fill(value);
          await page.waitForFunction((text) => document.querySelector('.percent output')?.textContent === text, `${value}%`);
          const deadline = Date.now() + 10_000;
          while (Math.abs((await width()) - usual * share) > 1 && Date.now() < deadline) await page.waitForTimeout(50);
          assert.ok(Math.abs((await width()) - usual * share) <= 1, `${value}%: ${await width()} of ${usual}`);
        };
        await drag('50', 0.5);
        await saved(page);
        assert.match(read(site, 'content/config.toml'), /^avatar_size = 50 /m);
        // One size for all languages
        await page.locator('.panel').getByRole('button', { name: '中文', exact: true }).first().click();
        assert.equal(await slider.inputValue(), '50');
        await slider.fill('60');
        await saved(page);
        assert.match(read(site, 'content/config.toml'), /^avatar_size = 60 /m);
        assert.doesNotMatch(read(site, 'content_zh/config.toml'), /avatar_size/);
        await page.locator('.panel').getByRole('button', { name: 'English', exact: true }).first().click();
        await slider.fill('150');
        const inColumn = () => photo.evaluate((element) => [element.getBoundingClientRect().width, element.parentElement!.getBoundingClientRect().width]);
        let [own, column] = await inColumn();
        for (const end = Date.now() + 10_000; own < Math.min(usual * 1.5, column) - 1 && Date.now() < end; [own, column] = await inColumn()) await page.waitForTimeout(50);
        assert.ok(own > usual && own <= column + 1, `${own} in ${column}`);
        await drag('100', 1);
        await saved(page);
        assert.match(read(site, 'content/config.toml'), /^avatar_size = 100 +# so that my hat fits$/m, 'a comment stays');
      });
    } finally {
      await own.close();
    }
  });

  test('a section goes from one language or from all', async () => {
    const site = copyTemplate();
    write(site, 'content/bio.md', 'I study tides.\n');
    const own = await serveBuilder({ root: site, app, port: 0 });
    try {
      await visit(own.url, async (page) => {
        await page.getByRole('button', { name: '中文', exact: true }).first().click();
        await page.getByRole('button', { name: '奖项' }).first().click();
        const section = page.getByRole('button', { name: 'Delete: 学术服务' });
        await section.click();
        await page.getByText('This section is also on the page in English.').waitFor();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await section.click();
        await page.getByRole('button', { name: 'Only in Chinese' }).click();
        await page.getByText('Left out in Chinese').waitFor();
        await saved(page);
        assert.match(read(site, 'content_zh/awards.toml'), /^sections = false$/m);
        assert.equal(read(site, 'content/awards.toml'), read(repository, 'content/awards.toml'));

        await page.getByRole('button', { name: '关于我' }).first().click();
        await page.getByRole('button', { name: 'Delete: 关于我' }).click();
        await page.getByRole('button', { name: 'In all languages' }).click();
        await saved(page);
        assert.deepEqual(['content/bio.md', 'content_zh/bio.md'].map((name) => fs.existsSync(path.join(site, name))), [false, false]);
      });
    } finally {
      await own.close();
    }
  });

  test('changes from another program appear, and nothing is overwritten', () => visit(server.url, async (page) => {
    await preview(page).getByText('I teach computers English.').click();
    write(root, 'content/bio.md', 'Written in my editor.\n');
    await preview(page).getByText('Written in my editor.').waitFor();

    write(root, 'content/bio.md', 'Written in my editor again.\n');
    await page.locator('[id="content/bio.md"]').fill('Written in the Builder.');
    await page.getByRole('button', { name: 'Keep mine' }).click();
    await saved(page);
    assert.equal(read(root, 'content/bio.md'), 'Written in the Builder.');
  }));

  test('opening another website asks first, can be undone with its pictures, and an update is still possible after a reload', async () => {
    const own = copyTemplate();
    write(own, 'content/bio.md', 'My own text.\n');
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Download website' }).click();
      const zip = path.join(own, 'my-website.zip');
      await (await download).saveAs(zip);
      await page.locator('.dialog').getByLabel('Close').click();
      write(own, 'content/bio.md', 'A newer text.\n');
      write(own, 'public/bio.jpg', 'A newer picture');
      await preview(page).getByText('A newer text.').waitFor();

      await page.locator('.top input[type=file]').setInputFiles(zip);
      await page.getByRole('button', { name: 'Cancel' }).click();
      assert.equal(await page.getByRole('button', { name: 'Download changes' }).count(), 0);
      await page.locator('.top input[type=file]').setInputFiles(zip);
      await page.getByRole('button', { name: 'Replace', exact: true }).click();
      await page.getByText('Your earlier website is in the folder old-content.').waitFor();
      await page.locator('.dialog').getByLabel('Close').click();
      await saved(page);
      assert.deepEqual([read(own, 'content/bio.md'), read(own, 'old-content/content/bio.md')], ['My own text.\n', 'A newer text.\n']);
      const both = ['content/bio.md', 'public/bio.jpg'];
      await page.getByRole('button', { name: 'Undo' }).click();
      await until(() => assert.deepEqual(both.map((file) => read(own, file)), ['A newer text.\n', 'A newer picture']));
      await saved(page);
      await page.getByRole('button', { name: 'Redo' }).click();
      await until(() => assert.deepEqual(both.map((file) => read(own, file)), ['My own text.\n', read(repository, 'public/bio.jpg')]));
      await saved(page);
      await page.reload();
      await page.getByRole('button', { name: 'Download changes' }).waitFor();
    }).finally(() => other.close());
  });

  test('a picture keeps its format, and Quick start asks before its answers are lost', async () => {
    const own = copyTemplate();
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.url, async (page) => {
      const asked: string[] = [];
      page.on('dialog', (dialog) => (asked.push(dialog.type()), dialog.accept()));
      await page.reload();
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Your name').fill('Grace');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('button', { name: 'Next' }).click();
      const papers = page.locator('#start-papers');
      const insert = (given: string) => papers.evaluate((_, text) => document.execCommand('insertText', false, text), given);
      const answers: (() => Promise<void>)[] = [];
      await page.route('https://doi.org/**', (route) => {
        const doi = decodeURIComponent(route.request().url()).split('doi.org/')[1];
        answers.push(() => route.fulfill({ contentType: 'application/x-bibtex', headers: { 'access-control-allow-origin': '*' }, body: `@article{x, title={About ${doi}}, author={Ada Lovelace}, year={1843}, DOI={${doi}}}` }));
      });
      await papers.focus();
      await insert('10.1000/one');
      await page.getByText('Looking it up').waitFor();
      assert.equal(await papers.inputValue(), '', 'there is room for the next one');
      // Both come while the first one is still being looked up
      await insert('10.1000/two');
      await until(() => assert.equal(answers.length, 2));
      await insert(bibtex);
      await page.locator('.found').waitFor();
      for (const answer of answers) await answer();
      await page.getByText('Looking it up').waitFor({ state: 'detached' });
      const titles = await page.locator('.found').innerText();
      for (const title of ['The Education of a Computer', 'About 10.1000/one', 'About 10.1000/two']) assert.ok(titles.includes(title), title);
      assert.equal(await papers.inputValue(), '');
      await page.reload();
      assert.deepEqual(asked, ['beforeunload']);

      await page.getByRole('button', { name: 'Look at the example first' }).click();
      await page.locator('.rail').getByText('Pictures and files').click();
      const webp = path.join(repository, 'public/papers/hyperbolic-ising.webp');
      await page.locator('.panel input[type=file]').first().setInputFiles(webp);
      await page.getByText('Added hyperbolic-ising.webp').waitFor();
      await saved(page);
      assert.deepEqual(fs.readFileSync(path.join(own, 'public/images/hyperbolic-ising.webp')), fs.readFileSync(webp));
    }).finally(() => other.close());
  });

  test('a paper stays open when another program adds one above it', async () => {
    const own = copyTemplate();
    const paper = (key: string) => `@article{${key}, title = {About ${key}}, author = {Ada}, journal = {Nature}, year = {2020}}\n`;
    write(own, 'content/publications.bib', paper('one') + paper('two') + paper('three'));
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.url, async (page) => {
      await page.locator('.rail').getByText('Publications').click();
      await page.getByRole('button', { name: /About two/ }).click();
      const year = page.getByLabel('Year', { exact: true });
      await year.click();
      await page.keyboard.press('End');
      await page.keyboard.press('Backspace');
      await saved(page);
      write(own, 'content/publications.bib', paper('zero') + read(own, 'content/publications.bib'));
      await page.getByText('Updated by another program').waitFor();
      await page.keyboard.type('1');
      assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'About two');
      await saved(page);
      assert.deepEqual([...read(own, 'content/publications.bib').matchAll(/@article\{(\w+)[^@]*year = \{(\d+)\}/g)].map(([, key, value]) => `${key} ${value}`), ['zero 2020', 'one 2020', 'two 2021', 'three 2020']);
      await page.reload();
      assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'About two');

      write(own, 'content/publications.bib', paper('one'));
      await page.getByRole('button', { name: /About one/ }).waitFor();
    }).finally(() => other.close());
  });

  test('the back button and the preview find a paper after others came and went, and when its key changes', async () => {
    const own = copyTemplate();
    const paper = (key: string) => `@article{${key}, title = {About ${key}}, author = {Alan Turing}, journal = {Nature}, year = {2020}}\n`;
    write(own, 'content/publications.bib', ['one', 'two', 'three'].map(paper).join(''));
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.url, async (page) => {
      const title = page.getByLabel('Title', { exact: true });
      const openPaper = (key: string) => page.getByRole('button', { name: new RegExp(`About ${key}`) }).click();
      await page.locator('.rail').getByText('Publications').click();
      await openPaper('two');
      await page.locator('.panel-head').getByRole('button').first().click();
      write(own, 'content/publications.bib', paper('zero') + read(own, 'content/publications.bib'));
      await page.getByRole('button', { name: /About zero/ }).waitFor();
      await page.goBack();
      assert.equal(await title.inputValue(), 'About two');

      await page.getByRole('button', { name: 'Show its page' }).click();
      const heading = preview(page).getByRole('heading', { level: 1, name: 'About two' });
      await heading.waitFor();
      await page.getByText('Details', { exact: true }).click();
      await page.getByLabel('Citation key').fill('turing2020two');
      await page.keyboard.press('Tab');
      await page.waitForURL(/paper=turing2020two/);
      await saved(page);
      await heading.waitFor();
      assert.equal(await preview(page).getByRole('heading', { level: 1 }).innerText(), 'About two');
      await page.getByRole('button', { name: 'Undo' }).click();
      await page.waitForURL(/paper=two/);
      await heading.waitFor();

      // Several names become several authors when the field is left
      const name = page.getByRole('textbox', { name: 'Name of Alan Turing' });
      await name.press('ControlOrMeta+A');
      await name.press('ArrowRight');
      await page.keyboard.type(' and Emmy Noether');
      await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'Remove: Emmy Noether' }).waitFor();
      await name.fill('');
      await saved(page);
      await name.press('Tab');
      assert.equal(await name.inputValue(), 'Alan Turing');
      assert.match(read(own, 'content/publications.bib'), /two\}, author = \{Alan Turing and Emmy Noether\}/);

      await page.getByRole('button', { name: 'Delete paper' }).click();
      await page.locator('.dialog').getByRole('button', { name: 'Delete' }).click();
      await openPaper('three');
      await page.waitForURL(/paper=three/);
      // In the place of the paper that is gone there is the list, and the steps after it stay
      await page.goBack();
      await page.goBack();
      await page.waitForURL(/#page=publications&language=en$/);
      await page.getByRole('button', { name: /About zero/ }).waitFor();
      await page.goForward();
      await page.goForward();
      await page.waitForURL(/paper=three/);
      assert.equal(await title.inputValue(), 'About three');
    }).finally(() => other.close());
  });

  test('a post stays open when Undo gives it back its address', async () => {
    const own = copyTemplate();
    addBlog(own);
    write(own, 'content/blog/engine.md', '---\ntitle: The engine\ndate: 2025-03-01\n---\n\nText.\n');
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.url, async (page) => {
      const heading = preview(page).getByRole('heading', { level: 1, name: 'The engine' });
      await page.locator('.rail').getByText('Blog').click();
      await page.getByRole('button', { name: /The engine/ }).click();
      await heading.waitFor();
      await page.locator('.post-address button').click();
      await page.locator('.dialog input').fill('machine');
      await page.locator('.dialog button.main').click();
      await page.getByText('/blog/machine', { exact: true }).waitFor();
      await heading.waitFor();
      await page.getByRole('button', { name: 'Undo' }).click();
      await page.getByText('/blog/engine', { exact: true }).waitFor();
      await page.waitForURL(/post=content\/blog\/engine\.md/);
      await page.locator('.post-paper textarea').first().fill('The first engine');
      await preview(page).getByRole('heading', { level: 1, name: 'The first engine' }).waitFor();
    }).finally(() => other.close());
  });

  test('a link stays open while the menu changes, and nothing else gets into its form', async () => {
    const own = copyTemplate();
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      await page.getByRole('button', { name: 'Look at the example first' }).click();
      const title = page.locator('.panel-head h2');
      const address = page.locator('.panel').getByLabel('Address');
      const lab = page.locator('.rail').getByRole('button', { name: 'Lab', exact: true });
      const addLab = async () => {
        await page.getByRole('button', { name: 'Add page' }).click();
        await page.getByRole('button', { name: 'Link to a file or another website' }).click();
        await page.locator('#page-name-en').fill('Lab');
        await page.locator('#page-name-zh').fill('实验室');
        await page.locator('#page-link').fill('https://lab.example/');
        await page.locator('.dialog footer .main').click();
        await page.waitForURL(/#link=/);
      };
      await addLab();
      await page.getByRole('button', { name: 'Undo' }).click();
      await page.waitForURL(/#page=about/);
      await page.locator('.rail [aria-current]', { hasText: 'About' }).last().waitFor();

      await addLab();
      const handle = page.getByRole('button', { name: /^Move “Lab/ });
      const [from, to] = [(await handle.boundingBox())!, (await page.getByRole('button', { name: /^Move “Teaching/ }).boundingBox())!];
      await page.mouse.move(from.x + 8, from.y + 8);
      await page.mouse.down();
      await page.mouse.move(to.x + 8, to.y + 4, { steps: 8 });
      await page.mouse.up();
      await saved(page);
      assert.match(read(own, 'content/config.toml'), /"Lab"[^]*"Teaching"[^]*"CV"/);
      assert.equal(await title.innerText(), 'Lab');
      await address.click();
      await page.keyboard.press('End');
      await page.keyboard.type('new');
      await saved(page);
      for (const file of ['content/config.toml', 'content_zh/config.toml']) assert.match(read(own, file), /type = "link"\nhref = "https:\/\/lab\.example\/new"/);

      // Another program puts an entry above it, and the cursor stays
      write(own, 'content/config.toml', read(own, 'content/config.toml').replace('[[navigation]]', '[[navigation]]\ntitle = "Slides"\ntype = "link"\nhref = "/slides.pdf"\n\n[[navigation]]'));
      const message = page.getByText('Updated by another program');
      await message.waitFor();
      assert.equal(await message.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return document.elementFromPoint(x + width / 2, y + height / 2) === element;
      }), false, 'a message takes the clicks on what is behind it');
      await page.keyboard.type('er');
      await saved(page);
      assert.match(read(own, 'content/config.toml'), /title = "Lab"\ntype = "link"\nhref = "https:\/\/lab\.example\/newer"/);

      await page.locator('.rail').getByText('CV').click();
      await page.goBack();
      assert.equal(await title.innerText(), 'Lab');
      assert.equal(await lab.getAttribute('aria-current'), 'page');
      const files = fs.readdirSync(path.join(own, 'content'));
      await page.locator('.panel-head').getByRole('button', { name: 'Delete' }).click();
      await page.locator('.dialog', { hasText: 'Lab' }).locator('footer .danger').click();
      await lab.waitFor({ state: 'detached' });
      await saved(page);
      assert.deepEqual(fs.readdirSync(path.join(own, 'content')), files);
    }).finally(() => other.close());
  });

  test('the back button knows the pages before one that got another address', async () => {
    const other = await serveBuilder({ root: copyTemplate(), app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const open = (name: string) => page.locator('.rail').getByText(name, { exact: true }).click();
      await page.getByRole('button', { name: 'Look at the example first' }).click();
      await open('CV');
      await open('Teaching');
      await page.locator('.panel-head').getByRole('button', { name: 'More actions' }).click();
      await page.getByRole('menuitem', { name: 'Change address' }).click();
      await page.locator('#new-address').fill('courses');
      await page.keyboard.press('Enter');
      await page.waitForURL(/#page=courses/);
      await open('Awards');
      await page.waitForURL(/#page=awards/);
      for (const [name, title] of [['courses', 'Teaching'], ['cv', 'CV']]) {
        await page.goBack();
        await page.waitForURL(new RegExp(`#page=${name}`));
        await page.getByRole('heading', { level: 2, name: title }).waitFor();
        await preview(page).getByRole('heading', { level: 1, name: title === 'CV' ? /CV|Curriculum/ : title }).waitFor();
      }
    }).finally(() => other.close());
  });

  test('an entry of a list stays open with its cursor, whatever comes, goes and moves', async () => {
    const own = copyTemplate();
    const card = (name: string) => `[[items]]\ntitle = "${name}"\ncontent = "About ${name}."\n\n`;
    const head = 'type = "card"\ntitle = "Projects"\n\n';
    write(own, 'content/projects.toml', head + ['One', 'Two', 'Three'].map(card).join(''));
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const openTitle = page.locator('.item-body').getByLabel('Title', { exact: true });
      const titles = () => [...read(own, 'content/projects.toml').matchAll(/^title = "(.*)"$/gm)].map(([, name]) => name).slice(1);
      const expect = (names: string[]) => until(() => assert.deepEqual(titles(), names));
      await page.locator('.rail').getByText('Projects').click();
      await page.getByRole('button', { name: /^Two/ }).click();
      await openTitle.click();
      await page.keyboard.press('End');
      write(own, 'content/projects.toml', head + ['Zero', 'One', 'Two', 'Three'].map(card).join(''));
      await page.getByText('Updated by another program').waitFor();
      await page.keyboard.type(' and more');
      await expect(['Zero', 'One', 'Two and more', 'Three']);

      await page.getByRole('button', { name: /^Move “Two/ }).focus();
      await page.keyboard.press('ArrowUp');
      await expect(['Zero', 'Two and more', 'One', 'Three']);
      assert.equal(await openTitle.inputValue(), 'Two and more');
      for (const [button, names] of [['Undo', ['Zero', 'One', 'Two and more', 'Three']], ['Redo', ['Zero', 'Two and more', 'One', 'Three']]] as const) {
        await page.getByRole('button', { name: button }).click();
        await expect([...names]);
        assert.equal(await openTitle.inputValue(), 'Two and more');
      }
      await page.getByRole('button', { name: 'Delete: Zero' }).click();
      await expect(['Two and more', 'One', 'Three']);
      assert.equal(await openTitle.inputValue(), 'Two and more');

      // The copy is the one that is open
      await page.locator('.item-body .copy').click();
      await expect(['Two and more', 'Two and more', 'One', 'Three']);
      await page.locator('.item-body input:focus').waitFor();
      await openTitle.fill('Copy');
      await expect(['Two and more', 'Copy', 'One', 'Three']);
      await page.getByRole('button', { name: 'Delete: Copy' }).click();
      await expect(['Two and more', 'One', 'Three']);
      assert.equal(await page.locator('.item-body').count(), 0);
    }).finally(() => other.close());
  });

  test('what is asked and noted stays right when another program changes the file', async () => {
    const own = copyTemplate();
    const paper = (key: string) => `@misc{${key}, title = {About ${key}}, author = {Ada}, year = {2020}}\n`;
    const awards = (first: string) => `type = "card"\n\n[[items]]\ntitle = "${first}"\n\n[other]\nnote = "in between"\n\n[items.more]\nnote = "belongs to the first"\n\n[[items]]\ntitle = "Second"\n`;
    write(own, 'content/publications.bib', ['one', 'two', 'three', 'four'].map(paper).join(''));
    write(own, 'content/awards.toml', awards('First'));
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const outside = async (change: (before: string) => string) => {
        await saved(page);
        write(own, 'content/publications.bib', change(read(own, 'content/publications.bib')));
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      };
      const dialog = page.locator('.dialog');
      await page.locator('.rail').getByText('Publications').click();
      for (const name of ['two', 'three']) await page.locator('.papers li', { hasText: `About ${name}` }).click({ modifiers: ['ControlOrMeta'] });

      await page.locator('.bulk').getByRole('button', { name: 'Badges' }).click();
      await outside((before) => paper('zero') + before);
      await page.locator('.papers li', { hasText: 'About zero' }).waitFor({ state: 'attached' });
      await dialog.getByLabel('Name').fill('Oral');
      await page.keyboard.press('Enter');
      await dialog.getByText('on all').waitFor();
      await dialog.getByRole('button', { name: 'Done' }).click();
      await saved(page);
      assert.deepEqual([...read(own, 'content/publications.bib').matchAll(/\{(\w+), [^@]*badges = \{Oral\}/g)].map(([, key]) => key), ['two', 'three']);

      await page.locator('.bulk').getByRole('button', { name: 'Delete' }).click();
      await dialog.getByText('Delete 2 papers?').waitFor();
      await outside((before) => paper('first') + before.replace(/@misc\{three[^@]*/, ''));
      await dialog.getByText('Delete “About two”?').waitFor();
      await dialog.locator('footer .danger').click();
      await saved(page);
      assert.deepEqual([...read(own, 'content/publications.bib').matchAll(/@misc\{(\w+)/g)].map(([, key]) => key), ['first', 'zero', 'one', 'four']);

      // The question goes with the last of its papers
      await page.locator('.papers li', { hasText: 'About four' }).click({ modifiers: ['ControlOrMeta'] });
      await page.locator('.bulk').getByRole('button', { name: 'Delete' }).click();
      await dialog.getByText('Delete “About four”?').waitFor();
      await outside(() => ['zero', 'one'].map(paper).join(''));
      await dialog.waitFor({ state: 'detached' });

      await page.locator('.bulk').getByRole('button', { name: 'Done selecting' }).click();
      await page.getByRole('button', { name: /About one/ }).click();
      const title = page.getByLabel('Title', { exact: true });
      await title.click();
      await page.keyboard.press('End');
      await page.keyboard.type(' of {A');
      const note = page.getByText('The braces { } do not match');
      await note.waitFor();
      await outside((before) => paper('first') + before);
      await page.waitForFunction(() => document.activeElement!.id.endsWith('/2/title'));
      assert.deepEqual([await note.count(), await title.inputValue()], [1, 'About one of {A']);
      await page.keyboard.type('}');
      await note.waitFor({ state: 'detached' });
      await until(() => assert.match(read(own, 'content/publications.bib'), /\{one, title = \{About one of \{A\}\}/));

      await page.locator('.rail').getByText('Awards').click();
      const remove = page.getByRole('button', { name: 'Delete: Second' });
      const rewrite = page.getByRole('button', { name: 'Write it again' });
      await remove.click();
      await rewrite.waitFor();
      write(own, 'content/awards.toml', awards('First of an agent'));
      await rewrite.waitFor({ state: 'detached' });
      await remove.click();
      await rewrite.click();
      await until(() => assert.match(read(own, 'content/awards.toml'), /First of an agent(?![^]*Second)/));
    }).finally(() => other.close());
  });

  test('a picture gets to where it was added, whatever changes while it is made ready', async () => {
    const own = copyTemplate();
    const card = (name: string) => `[[items]]\ntitle = "${name}"\ndate = "2025"\n\n`;
    const paper = (key: string) => `@misc{${key}, title = {About ${key}}, author = {Ada}, year = {2020}}\n`;
    write(own, 'content/projects.toml', `type = "card"\ntitle = "Projects"\n\n${card('One')}${card('Two')}`);
    write(own, 'content/publications.bib', paper('one') + paper('two'));
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const refresh = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));
      const expect = (name: string, words: RegExp) => until(() => assert.match(read(own, name), words));
      // A large picture on a slow computer
      await page.evaluate(() => {
        const open = window.createImageBitmap.bind(window) as (...all: unknown[]) => Promise<ImageBitmap>;
        window.createImageBitmap = async (...all: unknown[]) => {
          await new Promise((done) => setTimeout(done, 1200));
          return open(...all);
        };
      });
      const choose = (area: playwright.Locator) => area.locator('input[type=file][accept^="image"]').first().setInputFiles(picture);
      await page.locator('.rail').getByText('Projects').click();
      await page.getByRole('button', { name: /^Two/ }).click();
      await choose(page.locator('.item-body .picture-field'));
      await page.getByRole('button', { name: 'Add an entry' }).first().click();
      await page.locator('.item-body').getByLabel('Title', { exact: true }).fill('Zero');
      await expect('content/projects.toml', /title = "Two"\ndate = "2025"\nimage = "\/bio/);
      assert.equal(read(own, 'content/projects.toml').match(/image = /g)?.length, 1);

      await page.locator('.rail').getByText('Publications').click();
      await page.getByRole('button', { name: /About one/ }).click();
      await choose(page.locator('.picture-field'));
      write(own, 'content/publications.bib', paper('zero') + read(own, 'content/publications.bib'));
      await refresh();
      await expect('content/publications.bib', /\{zero, [^@]*@misc\{one, [^@]*preview = \{bio[^@]*@misc\{two, /);
      assert.equal(read(own, 'content/publications.bib').match(/preview/g)?.length, 1);

      await page.locator('.rail').getByText('Blog').click();
      await page.locator('.posts .item-title').first().click();
      const title = page.locator('.post-title textarea');
      await choose(page.locator('.toolbar'));
      await title.fill('A new title');
      await page.getByText('Adding the picture').waitFor({ state: 'detached' });
      await until(async () => assert.match(await page.locator('.writing-area textarea').inputValue(), /!\[\]\(\/images\/bio/));
      assert.equal(await title.inputValue(), 'A new title');
    }).finally(() => other.close());
  });

  test('the cursor stays between the same words when another program changes the text, and goes where Undo has changed it', async () => {
    const own = copyTemplate();
    write(own, 'content/bio.md', 'The first paragraph.\n\nThe last one.\n');
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const text = page.locator('[id="content/bio.md"]');
      const at = () => text.evaluate((area: HTMLTextAreaElement) => `${area.value.slice(0, area.selectionStart)}|${area.value.slice(area.selectionEnd)}`.trim());
      await preview(page).getByText('The first paragraph').click();
      await text.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(9, 9));
      await page.keyboard.type(' long');
      await saved(page);
      write(own, 'content/bio.md', `From an agent.\n\n${read(own, 'content/bio.md').trim()}\n\nAnother one.\n`);
      await page.getByText('Updated by another program').waitFor();
      await until(async () => assert.equal(await at(), 'From an agent.\n\nThe first long| paragraph.\n\nThe last one.\n\nAnother one.'));
      await page.keyboard.type('er');
      await saved(page);
      assert.match(read(own, 'content/bio.md'), /^The first longer paragraph\.$/m);
      await text.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(0, 0));
      await page.keyboard.press('ControlOrMeta+z');
      assert.match(await at(), /The first long\| paragraph/);
      await text.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(0, 0));
      await page.keyboard.press('ControlOrMeta+Shift+z');
      assert.match(await at(), /The first longer\| paragraph/);
    }).finally(() => other.close());
  });

  test('the cursor stays where a click in the preview, a button or an unfinished word has put it when another program changes the text', async () => {
    const own = copyTemplate();
    write(own, 'content/bio.md', 'The first paragraph.\n\nThe last one.\n');
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const text = page.locator('[id="content/bio.md"]');
      const marked = () => text.evaluate(({ value, selectionStart, selectionEnd }: HTMLTextAreaElement) => `${value.slice(0, selectionStart)}[${value.slice(selectionStart, selectionEnd)}]${value.slice(selectionEnd)}`.trim());
      const expect = (words: RegExp) => until(async () => assert.match(await marked(), words));
      const file = () => read(own, 'content/bio.md');
      const outside = async (change: (before: string) => string) => {
        await saved(page);
        write(own, 'content/bio.md', change(file()));
      };
      await preview(page).getByText('The first paragraph').click();
      await expect(/^The .*\[\].*\n/);
      const before = (await marked()).split('\n')[0];
      await outside((all) => `One.\n\n${all}`);
      await until(async () => assert.equal(await marked(), `One.\n\n${before}\n\nThe last one.`));

      await text.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(10, 15));
      await page.locator('.toolbar').getByRole('button', { name: 'Bold' }).click();
      await expect(/The \*\*\[first\]\*\* paragraph/);
      await outside((all) => `Two.\n\n${all}\n![End](/gallery/ising-critical.webp)\n`);
      await expect(/^Two\.\n\nOne\.\n\nThe \*\*\[first\]\*\* paragraph[^]*!\[End\]\(.*\)$/);
      assert.equal(await page.locator('.picture-bar').count(), 0);
      await preview(page).getByAltText('End').click();
      assert.equal(await page.locator('.picture-bar').getByLabel('What can be seen?').inputValue(), 'End');

      if (engineName !== 'chromium') return;
      const keyboard = await page.context().newCDPSession(page);
      const compose = (letters: string) => keyboard.send('Input.imeSetComposition', { text: letters, selectionStart: letters.length, selectionEnd: letters.length });
      await text.evaluate((area: HTMLTextAreaElement) => area.setSelectionRange(area.value.indexOf(' paragraph'), area.value.indexOf(' paragraph')));
      for (const [word, change] of [['计算', (all: string) => `Zero.\n\n${all}`], ['量子', (all: string) => `${all}\nBy agent.\n`], ['中文', (all: string) => `Top.\n\n${all}\nBottom.\n`]] as const) {
        await compose('n');
        await compose('ni');
        await outside(change);
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await page.waitForTimeout(500);
        await expect(/first\*\*.*ni\[\] paragraph/);
        await keyboard.send('Input.insertText', { text: word });
        await expect(new RegExp(`first\\*\\*.*${word}\\[\\] paragraph`));
      }
      await page.keyboard.type('!');
      await saved(page);
      assert.equal(file().trim(), 'Top.\n\nZero.\n\nTwo.\n\nOne.\n\nThe **first**计算量子中文! paragraph.\n\nThe last one.\n\n![End](/gallery/ising-critical.webp)\n\nBy agent.\n\nBottom.');
    }).finally(() => other.close());
  });

  test('what is typed into the fields of a picture, a date or an unfinished text stays there', async () => {
    const own = copyTemplate();
    addBlog(own);
    const [first, second, third] = ['ising-ordered', 'ising-critical', 'ising-disordered'].map((name) => `/gallery/${name}.webp`);
    write(own, 'content/bio.md', `Hello.\n\n![Ordered state of the model](${first})\n\n![Critical state](${second})\n\n![One](${first})\n![Two](${second})\n![Three](${third})\n`);
    write(own, 'content/blog/day.md', '---\ntitle: A day\ndate: 2026-01-02\n---\n\nText\n');
    write(own, 'content/publications.bib', '@misc{one, title = {About one}, author = {Ada}, year = {2020}, description = {In short}}\n');
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.startUrl, async (page) => {
      const shown = page.locator('.picture-bar').getByLabel('What can be seen?');
      const click = (alt: string) => preview(page).getByAltText(alt, { exact: true }).click();
      await click('Ordered state of the model');
      await shown.click();
      await page.keyboard.press('ControlOrMeta+A');
      await page.keyboard.type('Cold');
      assert.equal(await shown.inputValue(), 'Cold');
      for (const alt of ['Two', 'Three', 'One']) {
        await click(alt);
        await until(async () => assert.equal(await shown.inputValue(), alt));
      }
      await saved(page);
      assert.match(read(own, 'content/bio.md'), /!\[Cold\][^]*!\[Critical state\]/);

      // A click somewhere else in the same form leaves what is not saved, and its note
      await page.locator('.rail').getByText('Publications').click();
      await page.getByRole('button', { name: /About one/ }).click();
      const title = page.getByLabel('Title', { exact: true });
      const [braces, broken] = [page.getByText('The braces { } do not match'), page.getByText('This is not one complete BibTeX entry')];
      await title.click();
      await page.keyboard.press('End');
      await page.keyboard.type(' in {Two');
      await braces.waitFor();
      await preview(page).getByText('In short').click();
      await page.locator('[id="content/publications.bib/0/description"]:focus').waitFor();
      assert.deepEqual([await braces.count(), await title.inputValue()], [1, 'About one in {Two']);
      await title.click();
      await page.keyboard.press('End');
      await page.keyboard.type('}');
      await braces.waitFor({ state: 'detached' });

      // Where another field takes the place of the unfinished text, its note goes along
      const source = page.locator('textarea.source');
      await page.locator('.panel details', { has: source }).locator('summary').click();
      await source.fill((await source.inputValue()).replace(/\}\s*$/, ''));
      await broken.waitFor();
      await page.getByLabel('Year', { exact: true }).fill('2021');
      await broken.waitFor({ state: 'detached' });
      assert.match(await source.inputValue(), /year = \{2021\}[^]*\}$/);
      await page.getByRole('button', { name: 'Undo' }).click();
      await saved(page);
      assert.match(read(own, 'content/publications.bib'), /in \{Two\}\}[^]*year = \{2020\}/);

      await page.locator('.rail').getByText('Blog').click();
      await page.locator('.panel').getByText('A day').click();
      const date = page.locator('.panel input[type="date"]').first();
      for (const [typed, day] of [['0025-05-03', '2025-05-03'], ['0202-05-03', '2025-05-03']]) {
        await date.fill(typed);
        await date.blur();
        await until(async () => assert.equal(await date.inputValue(), day));
      }
      await saved(page);
      assert.match(read(own, 'content/blog/day.md'), /date: "?2025-05-03/);
    }).finally(() => other.close());
  });

  test('a page in the preview comes in when it opens, and stands still while somebody writes', async () => {
    const root = copyTemplate();
    write(root, 'content/bio.md', 'Hello.\n');
    const own = await serveBuilder({ root, app, port: 0 });
    await visit(own.startUrl, async (page) => {
      const lasts = () => preview(page).locator('main .animate-fade-up').first().evaluate((part) => parseFloat(getComputedStyle(part).animationDuration));
      await page.locator('.rail').getByText('Awards').click();
      await preview(page).getByRole('heading', { name: 'Awards', exact: true }).waitFor();
      assert.ok(await lasts() > 0);
      await until(async () => assert.equal(await lasts(), 0));
      await page.getByLabel('Title', { exact: true }).first().fill('Prizes');
      await preview(page).getByRole('heading', { name: 'Prizes', exact: true }).waitFor();
      assert.equal(await lasts(), 0);
    }).finally(() => own.close());
  });

  test('Undo brings back what was typed into a dialog or a search, and leaves the website alone', async () => {
    const own = copyTemplate();
    const other = await serveBuilder({ root: own, app, port: 0 });
    await visit(other.url, async (page) => {
      const retype = async (field: playwright.Locator, words: string) => {
        await field.click();
        await page.keyboard.type(words);
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Backspace');
        assert.equal(await field.inputValue(), '');
        await page.keyboard.press('ControlOrMeta+z');
        // The WebKit of Playwright takes back everything at once
        if (engineName !== 'webkit') assert.equal(await field.inputValue(), words);
      };
      await page.getByRole('button', { name: 'Next' }).click();
      await retype(page.locator('#start-bio-en'), 'I build engines.');
      await retype(page.locator('#start-names-en'), 'Ada');
      await page.keyboard.press('Escape');

      await page.locator('.rail').getByText('About you').click();
      await page.getByLabel('Position').first().fill('Countess');
      await saved(page);
      await page.locator('.rail').getByText('Blog').click();
      await page.getByRole('button', { name: 'New post' }).click();
      await retype(page.locator('#post-title'), 'Notes');
      for (let count = 0; count < 8; count++) await page.keyboard.press('ControlOrMeta+z');
      await page.keyboard.press('Escape');

      await page.locator('.rail').getByText('Publications').click();
      await retype(page.getByLabel('Search this list'), 'spin');
      for (let count = 0; count < 8; count++) await page.keyboard.press('ControlOrMeta+z');
      await saved(page);
      assert.match(read(own, 'content/config.toml'), /title = "Countess"/);

      // The browser has one history for all fields, and never goes on with that of another one
      await page.getByLabel('Search this list').fill('');
      await page.getByText('Page and buttons').click();
      const name = page.getByLabel('Name in the menu');
      await name.click();
      await page.keyboard.press('End');
      await page.keyboard.type(' ab');
      const stars = page.locator('.papers .star[aria-pressed="false"]');
      const count = await stars.count();
      await stars.first().click();
      await stars.first().click();
      for (let index = 0; index < 2; index++) await page.getByRole('button', { name: 'Undo' }).click();
      await page.getByLabel('Search this list').click();
      await page.keyboard.type('r');
      for (let index = 0; index < 4; index++) await page.keyboard.press('ControlOrMeta+z');
      assert.deepEqual([await name.inputValue(), await page.getByLabel('Search this list').inputValue()], ['Publications ab', '']);
      for (let index = 0; index < 2; index++) await page.getByRole('button', { name: 'Redo' }).click();
      assert.equal(await stars.count(), count - 2);
      for (let index = 0; index < 3; index++) await page.getByRole('button', { name: 'Undo' }).click();
      assert.equal(await name.inputValue(), 'Publications');

      // What has become a part of the website is taken back there, whatever field has the cursor
      const authors = page.getByPlaceholder('Add authors');
      await page.getByLabel('Search this list').fill('');
      await page.locator('.papers .paper').first().click();
      await authors.fill('Grace Hopper');
      await page.keyboard.press('Enter');
      const added = page.getByRole('button', { name: 'Remove: Grace Hopper' });
      await added.waitFor();
      await page.keyboard.press('ControlOrMeta+z');
      await added.waitFor({ state: 'detached' });
      await page.keyboard.press('ControlOrMeta+z');
      await saved(page);
      assert.doesNotMatch(read(own, 'content/config.toml'), /title = "Countess"/);
    }).finally(() => other.close());
  });

  test('Quick start asks before it takes the place of a website that is no longer the example', async () => {
    const own = copyTemplate();
    const other = await serveBuilder({ root: own, app, port: 0 });
    const texts = { 'content/bio.md': 'Written by an agent.\n', 'content/publications.bib': '@misc{own, title = {My own paper}, year = {2025}}\n' };
    const start = (steps: (page: playwright.Page) => Promise<void>) => visit(other.url, async (page) => {
      await page.getByRole('button', { name: 'Next' }).click();
      await steps(page);
    });
    await start(async (page) => {
      await page.getByLabel('Your name').fill('Grace Hopper');
      for (const [file, text] of Object.entries(texts)) write(own, file, text);
      await page.getByText('Updated by another program').waitFor();
      await page.getByRole('button', { name: 'Finish now' }).click();
      const question = page.getByRole('dialog', { name: 'Replace your website?' });
      await question.getByRole('button', { name: 'Cancel' }).click();
      assert.equal(await page.getByLabel('Your name').inputValue(), 'Grace Hopper');
      for (const [file, text] of Object.entries(texts)) assert.equal(read(own, file), text);

      await page.getByRole('button', { name: 'Finish now' }).click();
      await question.getByRole('button', { name: 'Replace' }).click();
      await page.getByText('Your earlier website is in the folder old-content.').waitFor();
      await page.locator('.dialog').getByLabel('Close').click();
      await saved(page);
      assert.match(read(own, 'content/config.toml'), /name = "Grace Hopper"/);
      for (const [file, text] of Object.entries(texts)) assert.equal(read(own, `old-content/${file}`), text);
    });
    for (const name of ['content', 'content_zh', 'public']) fs.cpSync(path.join(repository, name), path.join(own, name), { recursive: true });
    await start(async (page) => {
      // Without an answer, there is nothing to lose
      write(own, 'content/bio.md', texts['content/bio.md']);
      await page.locator('.dialog').waitFor({ state: 'detached' });
      await preview(page).getByText('Written by an agent.').waitFor();
    }).finally(() => other.close());
  });

  test('goes on in the same tab after the program was started again', () => visit(server.url, async (page) => {
    await page.locator('.rail').getByText('About you').click();
    const port = Number(new URL(server.url).port);
    await server.close();
    await page.getByLabel('Position').fill('Rear Admiral');
    await page.locator('.status', { hasText: 'Connection lost' }).waitFor();
    server = await serveBuilder({ root, app, port });
    await page.goto(server.url);
    await preview(page).getByText('Rear Admiral').waitFor();
    await saved(page);
    assert.match(read(root, 'content/config.toml'), /title = "Rear Admiral"/);
  }, {}, /ERR_CONNECTION|Failed to load resource|NetworkError|Could not connect|access control|corrupt or truncated/));

  test('it speaks Chinese and works on a phone', () => visit(server.url, async (page) => {
    await page.getByRole('button', { name: '目录' }).click();
    await page.getByRole('button', { name: '论文' }).or(page.getByRole('button', { name: 'Publications' })).first().click();
    await page.getByLabel('添加论文').waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await page.getByRole('button', { name: '预览' }).click();
    await preview(page).getByText('The Education of a Computer').waitFor();

    await page.getByRole('button', { name: 'PRISM Builder 界面语言' }).click();
    await page.getByRole('menuitemradio', { name: 'English' }).click();
    await page.getByRole('button', { name: 'Contents' }).waitFor();
    await page.reload();
    await page.getByRole('button', { name: 'Contents' }).waitFor();
  }, { locale: 'zh-CN', viewport: { width: 390, height: 844 } }));
});

test('without a folder, the work stays in the browser', async () => {
  const folder = makeFolder();
  await build(builderBuild(folder, [exampleSite(repository)]));
  // The preview counts as another website, so the host has to allow it to load the scripts
  const server = http.createServer((request, response) => sendStatic(request, response.setHeader('access-control-allow-origin', '*'), folder, request.url!.slice(1).replace(/\?.*/, ''), ''));
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  try {
    await visit(address, async (page) => {
      await page.getByText('None of your data is uploaded').waitFor();
      await page.locator('.dialog .segments').nth(1).getByText('Both').click();
      await page.getByRole('button', { name: 'Next' }).click();
      // Without a name, the browser says that it is missing. One is enough for both languages.
      await page.getByRole('button', { name: 'Finish now' }).click();
      await page.locator('input:invalid:focus').waitFor();
      await page.getByLabel('Your name (English)').fill('Alan Turing');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('GitHub').fill('alan');
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByText('Teaching', { exact: true }).last().click();
      await page.locator('.find-papers input[type=file]').setInputFiles({ name: 'mine.bib', mimeType: 'text/plain', buffer: Buffer.from('@article{a, title = {On Computable Numbers}, year = 1937}\n@article{b, title = {Computing Machinery}, year = 1950}') });
      await page.getByText('2 of 2 papers chosen').waitFor();
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByRole('radio', { name: 'Ivy' }).click();
      await page.getByRole('button', { name: 'Create my website' }).click();
      await preview(page).getByText('On Computable Numbers').waitFor();
      await preview(page).getByRole('link', { name: 'Teaching' }).waitFor();
      await preview(page).getByRole('heading', { name: 'Alan Turing' }).waitFor();
      await saved(page);
      await page.reload();
      await preview(page).getByRole('heading', { name: 'Alan Turing' }).waitFor();
      assert.equal(await page.locator('.dialog').count(), 0);

      await page.locator('.rail').getByText('Pictures and files').click();
      await page.getByRole('button', { name: /favicon\.svg/ }).first().click();
      await page.getByLabel('Name', { exact: true }).fill('my-icon');
      await page.keyboard.press('Enter');
      await page.getByText('New name: my-icon.svg').waitFor();
      await saved(page);
      await page.reload();
      await page.locator('.rail').getByText('Pictures and files').click();
      await page.getByRole('button', { name: /my-icon\.svg/ }).first().waitFor();
      assert.equal(await page.getByRole('button', { name: /favicon\.svg/ }).count(), 0);
    });

    // A new version is published while this one is open
    const page = await browser.newPage({ locale: 'en-US' });
    const lose = (files: RegExp) => page.route(files, (route) => route.fulfill({ status: 404 }));
    await page.goto(address);
    await page.getByRole('button', { name: 'Look at the example first' }).click();
    await preview(page).locator('h1').first().waitFor();
    await lose(/\/assets\/.*worker/);
    await page.getByRole('button', { name: 'Download website' }).click();
    await page.getByText('there may be a new version').waitFor();
    await page.keyboard.press('Escape');
    const [copy] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a copy' }).click()]);
    assert.equal(copy.suggestedFilename(), 'my-project.zip');
    await lose(/\/assets\/index.*js/);
    await page.reload();
    await page.getByText('has not loaded yet').waitFor();
    await page.close();
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
