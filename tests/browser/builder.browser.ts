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

/** Opens the Builder. Errors in the console count as mistakes, and other websites cannot be reached. */
async function visit(url: string, steps: (page: playwright.Page) => Promise<void>, options: playwright.BrowserContextOptions = {}, expected?: RegExp) {
  const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1360, height: 860 }, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(Number(process.env.WAIT ?? 15_000));
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(String(error)));
  // "412" is how the server says that a file has changed. Zod tries out whether it may use eval(), and only Firefox reports that it may not.
  page.on('console', (message) => message.type() === 'error' && !/412|unsafe-eval/.test(message.text()) && !expected?.test(message.text()) && problems.push(`${message.text()} ${message.location().url}`));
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
const saved = (page: playwright.Page) => page.locator('.status', { hasText: /^(All changes saved|已全部保存|Saved in this browser|已保存在这个浏览器里)/ }).waitFor();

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
    write(site, 'content/blog.toml', 'type = "blog"\ntitle = "Blog"\n');
    write(site, 'content/config.toml', `${read(site, 'content/config.toml')}\n[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n`);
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
  }, { locale: 'zh-CN', viewport: { width: 390, height: 844 } }));
});

test('without a folder, the work stays in the browser', async () => {
  const folder = makeFolder();
  await build(builderBuild(folder, [exampleSite(repository)]));
  // The preview counts as another website, so the host has to allow it to load the scripts
  const server = http.createServer((request, response) => sendStatic(request, response.setHeader('access-control-allow-origin', '*'), folder, request.url!.slice(1).replace(/\?.*/, ''), ''));
  await once(server.listen(0, '127.0.0.1'), 'listening');
  try {
    await visit(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, async (page) => {
      await page.getByText('None of your data is uploaded').waitFor();
      await page.locator('.dialog .segments').nth(1).getByText('Both').click();
      await page.getByRole('button', { name: 'Next' }).click();
      await page.getByLabel('Your name (English)').fill('Alan Turing');
      await page.getByLabel('Your name (Chinese)').fill('艾伦·图灵');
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
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
