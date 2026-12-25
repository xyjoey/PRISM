// Opens finished websites in a real browser and uses them like a visitor.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { chromium, firefox, webkit, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { buildEngine, writeSite, type Engine } from '../../engine/node/build.ts';
import { serve } from '../../engine/node/serve.ts';
import { files, publicFiles } from '../schema/example-site.ts';

const repository = path.resolve(import.meta.dirname, '../..');
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-browser-'));
const example = path.join(folder, 'example');
let engine: Engine;
let browser: Browser;

const paper = (title: string) => `@article{same, title = {${title}}, author = {Ada Lovelace}, year = {1850}, abstract = {${'About looms. '.repeat(50)}}}\n`;
const formulas = '$E = mc^2$、$x_i^2$、$\\hat\\psi$ 与 $\\frac{a}{b}$';
const longWord = 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft';
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

/** A website of its own, so that the tests do not depend on what is in content/. */
function writeExample() {
  const menuEntry = (name: string, more = '') => `\n[[navigation]]\ntitle = "${name}"\ntype = "page"\ntarget = "${name}"\nhref = "/${name}"\n${more}`;
  const config = files['content/config.toml']
    .replace('"Ada Lovelace"', '"Dr. Alexander Johannes Schmidt"')
    .replace('switcher = false', 'switcher = true')
    .replace('\n[[navigation]]\ntitle = "CV"', (cv) => menuEntry('blog') + cv);
  const site: Record<string, string | Uint8Array> = {
    ...files,
    'content/config.toml': config + menuEntry('demo', 'hidden = true') + menuEntry('pictures', 'hidden = true'),
    // People copy an entry and forget to change its key
    'content/publications.bib': files['content/publications.bib'].replace('{engines, programs}', `{engines, ${longWord}}`) + paper('Alpha Paper') + paper('Beta Paper'),
    'content/publications.toml': `${files['content/publications.toml']}filters = ["search", "year", "type", "keywords"]\n`,
    'content/awards.toml': files['content/awards.toml'].replace('"Programs"', `"${longWord}"`),
    'content/demo.toml': 'type = "card"\ntitle = "Demo"\n[[sections]]\ntype = "embed"\nhtml = "<p style=\'height: 1500px\' id=\'run\'></p><script>run.textContent = \'It runs\'</script>"\n',
    'content/pictures.toml': `type = "card"\ntitle = "Pictures"\n[[sections]]\ntype = "embed"\nhtml = '''${Array.from({ length: 9 }, (_, index) => `<h3>Part ${index}</h3><img src="/tall.svg?${index}">`).join('')}'''\n`,
    'public/tall.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="400"/>',
    'content/blog.toml': 'type = "blog"\ntitle = "Blog"\n',
    // So many that the blog has a search
    ...Object.fromEntries(Array.from({ length: 15 }, (_, index) => [`content/blog/post-${index}.md`, `---\ntitle: Post ${index}\ndate: 2025-01-02\n${index < 5 ? 'tags: [Tea]\n' : ''}---\n\nAbout looms.\n`])),
    ...Object.fromEntries(Object.keys(publicFiles).map((name) => [`public/${name}`, pixel])),
    'content/blog/emphasis.md': `---\ntitle: 为什么强调\ndate: 2024-01-02\n---\n\n这是*强调*与${formulas}的一行。\n\n这是强调与${formulas}的一行。\n\n## 为什么*强调*与 $x^2$\n\n## 为什么强调与 $x^2$\n`,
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
    async function visit(address: string, steps: (page: Page) => Promise<void>, options: BrowserContextOptions = {}, visitor = browser) {
      const context = await visitor.newContext({ locale: 'en-US', colorScheme: 'light', ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(10_000);
      const problems: string[] = [];
      const isExpected = (url: string) => url === server.url + address && address.endsWith('no-such-page/');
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
        if (isExample && options.javaScriptEnabled !== false) await themeButton(page).waitFor();
        await steps(page);
        assert.deepEqual(problems, []);
      } finally {
        await context.close();
      }
    }

    const heading = (page: Page) => page.locator('main').locator('h1, h2').first().innerText();
    const pageLinks = (page: Page) => page.locator('nav a[href$="/"]:visible');
    const changeLanguage = async (page: Page, from: string, to: string) => {
      await page.locator('nav summary:visible', { hasText: from }).click();
      await page.locator('nav details[open] a:visible', { hasText: to }).click();
    };
    const scrollPage = async (page: Page, top: number) => {
      await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top);
      // The history learns about it once the page stands still
      await page.waitForFunction((top) => history.state?.scrolled === top, top);
    };
    /** Files that arrive when the test says so, once it has held them back */
    const lateFiles = async (page: Page, files: string) => {
      let waiting = Promise.resolve();
      let letGo = () => {};
      await page.route(files, (route) => waiting.then(() => route.continue()));
      return { letGo: () => letGo(), holdBack: () => { waiting = new Promise((resolve) => { letGo = resolve; }); } };
    };
    const returns: Array<[way: string, (page: Page) => Promise<unknown>]> = [
      ['reload', (page) => page.reload({ waitUntil: 'commit' })],
      ['back from elsewhere', (page) => page.goto('about:blank').then(() => page.goBack({ waitUntil: 'commit' }))],
    ];
    const themeButton = (page: Page) => page.locator('nav button:is([title*="theme" i], [title*="主题"]):visible');

    test('every page opens', async () => {
      assert.ok(addresses.length > 1);
      for (const address of addresses) {
        await visit(address, async (page) => {
          assert.notEqual(await page.title(), '');
          assert.notEqual(await page.locator('main').innerText(), '');
          // A part that moves within another one that moves looks jerky
          const moving = ':is(.animate-fade-up, .animate-fade-in)';
          assert.deepEqual([await page.locator(`main ${moving}`).count() > 0, await page.locator(`${moving} ${moving}`).count()], [true, 0], address);
          // What stands further down never comes in before what stands above it
          const waits = await page.locator('main section .animate-fade-up, main section.animate-fade-up').evaluateAll((all) => all.map((element) => parseFloat(getComputedStyle(element).animationDelay)));
          assert.deepEqual(waits, waits.toSorted((one, other) => one - other), address);
          for (const width of [1280, 320]) {
            await page.setViewportSize({ width, height: 720 });
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${address} is wider than a window of ${width} pixels`);
          }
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
          for (const end = Date.now() + 5000; Date.now() < end && (await heading(page)) !== place.heading;) await page.waitForTimeout(50);
          assert.equal(await heading(page), place.heading);
        }
        assert.ok(await page.evaluate(() => 'isSamePage' in window), 'the browser loaded a whole page');
      });
    });

    test('a blog comes in like other pages, and only what is new on the screen moves', async () => {
      await visit('', async (page) => {
        await page.waitForTimeout(1000);
        await page.evaluate(() => {
          Object.assign(window, { started: [] });
          document.addEventListener('animationstart', ({ target }) => (window as unknown as { started: Element[] }).started.push(target as Element));
        });
        const start = async (go: () => Promise<unknown>, address: string) => {
          await page.evaluate(() => Object.assign(window, { started: [] }));
          await go();
          await page.waitForURL(server.url + address);
          await page.waitForTimeout(400);
          return page.evaluate(() => ['nav.fixed *', '.blog-top', 'main article', '.markdown-article *'].map((kind) => (window as unknown as { started: Element[] }).started.some((element) => element.matches(kind))));
        };
        const open = (selector: string) => () => page.locator(selector).first().click();
        assert.deepEqual(await start(open('nav a[href*="blog/"]:visible'), 'blog/'), [false, true, true, false]);
        assert.deepEqual(await start(open('.blog-tags a[href*="tea"]'), 'blog/tags/tea/'), [false, false, true, false], 'from tag to tag');
        const post = await page.locator('main article a').first().evaluate((link: HTMLAnchorElement) => new URL(link.href).pathname.replace(/^.*\/blog/, 'blog'));
        assert.deepEqual(await start(open('main article a'), post), [false, false, false, false], 'the text of a post does not move, only the part around it');
        assert.equal(await page.locator('.blog-post .animate-fade-up').first().evaluate((head) => getComputedStyle(head).animationName), 'appear, rise');
        const delay = () => page.locator('main article').nth(3).evaluate((entry) => parseFloat(getComputedStyle(entry).animationDelay));
        assert.deepEqual(await start(() => page.goBack(), 'blog/tags/tea/'), [false, true, true, false]);
        assert.equal(await delay(), 0, 'nobody waits for what they have seen');
        await start(open('.blog-tags a'), 'blog/');
        assert.ok(await delay() > 0);
        assert.deepEqual(await start(() => page.goBack(), 'blog/tags/tea/'), [false, false, true, false]);
        assert.equal(await delay(), 0, 'nor on the way back between two lists');
        assert.deepEqual(await start(open('nav a'), ''), [false, false, false, false], 'the menu bar stays');
        await start(open('nav a[href*="blog/"]:visible'), 'blog/');
        assert.ok(await delay() > 0);

        // Because of its script, a link has the browser load this page
        const bar = () => page.locator('.animate-slide-down').evaluate((element) => getComputedStyle(element).animationName);
        assert.equal(await bar(), 'slide-down');
        await page.evaluate((address) => window.location.assign(address), `${server.url}demo/`);
        await page.getByText('It runs').waitFor();
        assert.equal(await bar(), 'none', 'the menu bar stays here, too');
      });
    });

    test('a page starts at its top, also after a click while the last one still scrolls', async () => {
      await visit('demo/', async (page) => {
        await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'smooth' }));
        await page.waitForFunction(() => scrollY > 50);
        await page.locator('nav a[href*="blog/"]:visible').first().click();
        await page.waitForURL(`${server.url}blog/`);
        await page.waitForTimeout(700);
        assert.equal(await page.evaluate(() => scrollY), 0);

        // Within a page, the way to the top is a movement
        await scrollPage(page, 400);
        await page.locator('nav a[href*="blog/"]:visible').first().click();
        const seen = await page.evaluate(async () => {
          const tops = new Set<number>();
          for (const start = performance.now(); performance.now() - start < 1500 && scrollY > 0;) {
            tops.add(scrollY);
            await new Promise(requestAnimationFrame);
          }
          return [tops.size, scrollY];
        });
        assert.ok(seen[0] > 3 && seen[1] === 0, seen.join());
      });
    });

    test('the menu bar comes in for new visitors, and stays for those who are on the website already', async () => {
      const bar = (page: Page) => page.locator('.animate-slide-down').evaluate((element) => getComputedStyle(element).animationName);
      await visit('', async (page) => {
        await page.waitForURL(`${server.url}zh/`);
        assert.equal(await bar(page), 'slide-down', 'sent on to their own language');
      }, { locale: 'zh-CN' });
      await visit('demo/', async (page) => {
        assert.equal(await bar(page), 'slide-down');
        await page.locator('nav a[href*="blog/"]:visible').first().click();
        await page.waitForURL(`${server.url}blog/`);
        await page.goBack();
        await page.getByText('It runs').waitFor();
        await themeButton(page).waitFor();
        assert.equal(await bar(page), 'none', 'the browser has loaded this page again');
      });
    });

    test('theme and language can be changed and are remembered', async () => {
      await visit('', async (page) => {
        const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        const light = await background();
        for (let clicks = 0; clicks < 3 && !(await page.locator('html.dark').count()); clicks += 1) await themeButton(page).click();
        await page.locator('html.dark').waitFor();

        await changeLanguage(page, 'English', '中文');
        await page.waitForURL(`${server.url}zh/`);
        const chinese = await heading(page);

        await page.goto(server.url);
        await page.waitForURL(`${server.url}zh/`);
        await page.locator('html.dark[lang="zh"]').waitFor();
        assert.equal(await heading(page), chinese);
        await page.waitForFunction((old) => getComputedStyle(document.body).backgroundColor !== old, light);
      });
    });

    test('a browser that keeps nothing shows the pages, and the buttons work', async () => {
      await visit('', async (page) => {
        await page.addInitScript(() => {
          for (const storage of ['localStorage', 'sessionStorage']) Object.defineProperty(window, storage, { get: () => { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
        });
        await page.reload();
        await page.getByRole('button', { name: 'Like' }).click();
        await page.getByRole('button', { name: 'Liked' }).waitFor();
        for (let clicks = 0; clicks < 3 && !(await page.locator('html.dark').count()); clicks += 1) await themeButton(page).click();
        await page.locator('html.dark').waitFor();
        await changeLanguage(page, 'English', '中文');
        await page.locator('html.dark[lang="zh"]').waitFor();
      });
    });

    test('another language shows the same place of the same page', async () => {
      await visit('publications/?q=paper#top', async (page) => {
        const state = () => page.evaluate(() => [scrollY, document.querySelector<HTMLInputElement>('main input')!.value, document.querySelectorAll('main .card :is(h2, h3)').length]);
        await page.locator('main input').first().waitFor();
        await page.evaluate(() => {
          Object.assign(window, { isSamePage: true });
          scrollTo({ top: 40, behavior: 'instant' });
        });
        const before = await state();

        await changeLanguage(page, 'English', '中文');
        await page.waitForURL(`${server.url}zh/publications/?q=paper#top`);
        await page.locator('html[lang="zh"]').waitFor();
        assert.deepEqual(await state(), before);
        assert.ok((await page.title()).startsWith(await heading(page)));

        await page.goBack();
        await page.locator('html[lang="en"]').waitFor();
        assert.ok(await page.evaluate(() => 'isSamePage' in window), 'the browser loaded a whole page');
      });
    });

    test('back and forward show the place where a visitor was', async () => {
      const isAt = (page: Page, top: number) => page.waitForFunction((top) => document.querySelector('main')!.textContent !== '' && Math.abs(scrollY - top) < 2, top);

      // The first one has a script, so the browser loads it anew
      for (const [address, top] of [['demo/', 700], ['blog/', 300], ['blog/?q=looms', 200]] as const) {
        await visit(address, async (page) => {
          if (address === 'demo/') await page.getByText('It runs').waitFor();
          else await page.locator('main article').nth(9).waitFor();
          await scrollPage(page, top);
          const other = pageLinks(page).nth(1);
          const url = await other.evaluate((link: HTMLAnchorElement) => link.href);
          await other.click();
          await page.waitForURL(url);
          await isAt(page, 0);
          await scrollPage(page, 50);
          await page.goBack();
          await page.waitForURL(server.url + address);
          await isAt(page, top);
          await page.goForward();
          await page.waitForURL(url);
          await isAt(page, 50);
        }, { viewport: { width: 1280, height: 500 }, reducedMotion: 'reduce' });
      }
    });

    test('a list stands where a visitor left it, whatever was unfolded above', async () => {
      const lists: Array<[address: string, unfold: (page: Page) => Promise<void>]> = [
        ['publications/?year=1850', async () => {}],
        ['publications/', (page) => page.getByRole('button', { name: 'Filters' }).click()],
        ['publications/', (page) => page.getByRole('button', { name: 'Abstract' }).first().click()],
      ];
      for (const [address, unfold] of lists) {
        await visit(address, async (page) => {
          const placeOfLast = async () => {
            await page.waitForFunction(() => document.querySelector('main .card') && document.getAnimations().every(({ playState }) => playState !== 'running'));
            return page.locator('main .card').last().evaluate((card) => Math.round(card.getBoundingClientRect().top));
          };
          await unfold(page);
          await page.waitForTimeout(500);
          await page.locator('main .card').last().evaluate((card) => window.scrollBy({ top: card.getBoundingClientRect().top - 90, behavior: 'instant' }));
          await page.waitForTimeout(200);
          const place = await placeOfLast();
          assert.ok(place < 150, `${place}`);

          const ways: Record<string, () => Promise<unknown>> = {
            back: () => pageLinks(page).nth(1).click().then(() => page.waitForTimeout(400)).then(() => page.goBack()),
            reload: () => page.reload(),
            'from elsewhere': () => page.goto('about:blank').then(() => page.goBack()),
          };
          for (const [name, leaveAndReturn] of Object.entries(ways)) {
            await leaveAndReturn();
            await page.waitForTimeout(500);
            for (const end = Date.now() + 5000; Date.now() < end && Math.abs(await placeOfLast() - place) >= 5;) await page.waitForTimeout(50);
            assert.ok(Math.abs(await placeOfLast() - place) < 5, `${address}, ${name}: ${await placeOfLast()} instead of ${place}`);
          }
        }, { viewport: { width: 1280, height: 300 } });
      }
    });

    test('back from a page that the browser has loaded shows the place, too', async () => {
      await visit('blog/', async (page) => {
        await scrollPage(page, 300);
        await page.waitForTimeout(200);
        await page.evaluate((address) => window.location.assign(address), `${server.url}demo/`);
        await page.getByText('It runs').waitFor();
        await page.goBack();
        await page.waitForURL(`${server.url}blog/`);
        await page.waitForFunction(() => Math.abs(scrollY - 300) < 2);
      });
    });

    test('nobody is moved who has scrolled before the scripts were there', async () => {
      await visit('blog/', async (page) => {
        await scrollPage(page, 300);
        const scripts = await lateFiles(page, '**/*.js');
        for (const top of [500, 0]) {
          scripts.holdBack();
          await page.reload({ waitUntil: 'commit' });
          await page.waitForFunction(() => Math.abs(scrollY - 300) < 2);
          assert.equal(await themeButton(page).count(), 0, 'the scripts were there too early');
          await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top);
          scripts.letGo();
          await themeButton(page).waitFor();
          await page.waitForTimeout(300);
          assert.equal(await page.evaluate(() => scrollY), top);
          await scrollPage(page, 300);
        }
      }, { viewport: { width: 1280, height: 500 } });
    });

    // Firefox and Safari go to the # in the address by themselves. They take part where they are installed.
    const others = [chromium, firefox, webkit].filter((type) => base === '/' && fs.existsSync(type.executablePath()));
    for (const type of others) {
      test(`in ${type.name()}, nobody loses their place to a # in the address, late pictures or late scripts`, async () => {
        const other = await type.launch();
        const top = (page: Page) => page.evaluate(() => Math.round(scrollY));
        const options = { viewport: { width: 1280, height: 500 } };
        try {
          for (const [address, place] of [['demo/#run', 700], ['demo/#run', 0], ['demo/#top', 300], ['pictures/', 2500]] as const) {
            await visit(address, async (page) => {
              // Chromium scrolls along while the page moves in
              await page.waitForTimeout(800);
              await scrollPage(page, place);
              const pictures = await lateFiles(page, '**/tall.svg*');
              const scripts = await lateFiles(page, '**/*.js');
              for (const [way, comeBack] of returns) {
                pictures.holdBack();
                scripts.holdBack();
                await comeBack(page);
                await page.waitForTimeout(100);
                pictures.letGo();
                await page.waitForTimeout(100);
                scripts.letGo();
                await themeButton(page).waitFor();
                await page.waitForTimeout(300);
                assert.equal(await top(page), place, `${address}, ${way}`);
              }
            }, options, other);
          }

          await visit('blog/#top', async (page) => {
            await page.waitForTimeout(800);
            await scrollPage(page, 300);
            const scripts = await lateFiles(page, '**/*.js');
            scripts.holdBack();
            await page.reload({ waitUntil: 'commit' });
            await page.waitForFunction(() => scrollY === 300);
            await page.mouse.move(600, 300);
            await page.mouse.wheel(0, 200);
            await page.waitForTimeout(400);
            const chosen = await top(page);
            assert.ok(chosen > 300);
            scripts.letGo();
            await themeButton(page).waitFor();
            await page.waitForTimeout(400);
            assert.equal(await top(page), chosen);
          }, options, other);
        } finally {
          await other.close();
        }
      });
    }

    test('the same paper is in view before the scripts are there', async () => {
      await visit('publications/', async (page) => {
        await page.getByRole('button', { name: 'Abstract' }).first().click();
        const last = page.locator('main .card').last();
        const place = () => last.evaluate((card) => Math.round(card.getBoundingClientRect().top));
        await last.evaluate((card) => window.scrollBy({ top: card.getBoundingClientRect().top - 90, behavior: 'instant' }));
        await page.waitForTimeout(200);
        const before = await place();

        const scripts = await lateFiles(page, '**/*.js');
        scripts.holdBack();
        await page.reload({ waitUntil: 'commit' });
        await page.waitForFunction(() => scrollY > 0);
        assert.ok(Math.abs(await place() - before) < 5, `${await place()} instead of ${before}`);
        scripts.letGo();
        await themeButton(page).waitFor();
        assert.ok(Math.abs(await place() - before) < 5, `then ${await place()} instead of ${before}`);
      }, { viewport: { width: 1280, height: 300 }, reducedMotion: 'reduce' });
    });

    test('a click while the way back is loading leaves the place of that page alone', async () => {
      await visit('blog/', async (page) => {
        const open = async (name: string) => {
          await page.locator('nav a:visible', { hasText: name }).click();
          await page.waitForFunction((name) => document.querySelector('main h1, main h2')!.textContent === name, name);
        };
        await scrollPage(page, 300);
        await open('CV');
        let goOn = () => {};
        const waiting = new Promise<void>((resolve) => { goOn = resolve; });
        await page.route('**/blog/', (route) => waiting.then(() => route.continue()));
        await page.reload();
        await themeButton(page).waitFor();

        await page.evaluate(() => history.back());
        await page.waitForURL(`${server.url}blog/`);
        await page.evaluate(() => window.scrollTo({ top: 50, behavior: 'instant' }));
        await open('Awards');
        goOn();
        await page.evaluate(() => history.back());
        await page.waitForFunction(() => document.querySelectorAll('main article').length > 9 && Math.abs(scrollY - 300) < 2);
      }, { viewport: { width: 1280, height: 500 } });
    });

    test('the menu bar has a background wherever text stands behind it, with and without scripts', async () => {
      const background = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector('nav > div')!).backgroundColor);
      const clear = 'rgba(0, 0, 0, 0)';
      const options = { viewport: { width: 1280, height: 500 } };

      await visit('blog/', async (page) => {
        assert.equal(await background(page), clear);
        await scrollPage(page, 300);
        const scripts = await lateFiles(page, '**/*.js');
        for (const [way, comeBack] of returns) {
          scripts.holdBack();
          await comeBack(page);
          await page.waitForFunction(() => scrollY === 300);
          // The bar slides in at first
          await page.waitForTimeout(800);
          const before = await background(page);
          assert.notEqual(before, clear, way);
          // It must not blink either
          await page.evaluate(() => addEventListener('transitionrun', ({ target }) => (target as Element).matches('nav > div') && document.body.setAttribute('data-blinked', '')));
          scripts.letGo();
          await themeButton(page).waitFor();
          await page.waitForTimeout(100);
          assert.equal(await background(page), before);
          assert.equal(await page.locator('[data-blinked]').count(), 0);
        }
      }, options);
      await visit('blog/', async (page) => assert.notEqual(await background(page), clear), { ...options, javaScriptEnabled: false });
    });

    test('Chinese emphasis leaves the height of its line as it is', async () => {
      await visit('blog/emphasis/', async (page) => {
        const heights = (selector: string) => page.locator(`.markdown ${selector}`).evaluateAll((lines) => lines.map((line) => Math.round(line.getBoundingClientRect().height)));
        assert.equal(await page.locator('.markdown em.dotted').count(), 2);
        for (const [dotted, plain] of [await heights('p'), await heights('h2')]) assert.equal(dotted, plain);
      });
    });

    test('a search on the page of a tag looks through all posts and says so', async () => {
      await visit('blog/tags/tea/', async (page) => {
        const chosen = () => page.locator('.blog-tags [aria-current]').innerText();
        assert.match(await chosen(), /Tea/);
        await page.getByRole('searchbox').fill('looms');
        await page.getByRole('status').getByText('15 posts').waitFor();
        assert.equal(await chosen(), 'All');
      });
    });

    test('the headings of a blog and of its search go down one level at a time', async () => {
      await visit('blog/', async (page) => {
        const levels = () => page.locator('main :is(h1, h2, h3, h4)').evaluateAll((headings) => headings.map(({ tagName }) => tagName).slice(0, 3).join());
        assert.equal(await levels(), 'H1,H2,H2');
        await page.getByRole('searchbox').fill('looms');
        await page.getByRole('status').waitFor();
        assert.equal(await levels(), 'H1,H2,H2');
      });
    });

    test('without scripts, the links to the other language work', async () => {
      await visit('publications/', async (page) => {
        await changeLanguage(page, 'English', '中文');
        await page.waitForURL(`${server.url}zh/publications/`);
        assert.equal(await page.locator('html').getAttribute('lang'), 'zh');
      }, { javaScriptEnabled: false });
    });

    test('the first visit starts in the language of the browser, once', async () => {
      const chinese = { locale: 'zh-CN' };
      await visit('?from=a#b', async (page) => {
        await page.waitForURL(`${server.url}zh/?from=a#b`);
        await changeLanguage(page, '中文', 'English');
        await page.waitForURL(`${server.url}?from=a#b`);
        await page.goto(server.url);
        await page.locator('html[lang="en"]').waitFor();
        assert.equal(page.url(), server.url, 'the choice counts more than the browser');
      }, chinese);

      await visit('zh/', async (page) => {
        await page.evaluate((url) => { location.href = url; }, server.url);
        await page.waitForURL(server.url);
        await themeButton(page).waitFor();
        assert.equal(page.url(), server.url, 'a link of the website itself leads where it says');
      }, chinese);

      await visit('cv/', async (page) => {
        assert.equal(page.url(), `${server.url}cv/`);
        await pageLinks(page).first().click();
        await page.waitForURL(server.url);
        await page.reload();
        await themeButton(page).waitFor();
        assert.equal(page.url(), server.url, 'a reload shows the same page');
        await page.goto('about:blank');
        await page.goBack();
        await themeButton(page).waitFor();
        assert.equal(page.url(), server.url, 'and so does the way back');
      }, chinese);
    });

    test('the search finds papers', async () => {
      await visit('publications/', async (page) => {
        const papers = page.locator('main .card :is(h2, h3)');
        const all = await papers.count();
        const title = await papers.first().innerText();
        const search = page.locator('main input[type="text"], main input[type="search"]').first();

        for (const wanted of [title, 'Beta Paper']) {
          await search.fill(wanted.toLowerCase());
          await page.waitForFunction((only) => [...document.querySelectorAll('main .card :is(h2, h3)')].map((paper) => paper.textContent).join() === only, wanted);
        }
        await search.fill('bernoulli numbers');
        await page.getByRole('status').getByText('1 publication', { exact: true }).waitFor();
        await search.fill('no paper has this title');
        await page.waitForFunction(() => document.querySelectorAll('main .card :is(h2, h3)').length === 0);
        await search.fill('');
        await page.waitForFunction((count) => document.querySelectorAll('main .card :is(h2, h3)').length === count, all);
      });
    });

    test('the BibTeX of a paper can be copied, also without https', async () => {
      await visit('publications/', async (page) => {
        await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
        await page.getByRole('button', { name: 'BibTeX' }).first().click();
        await page.getByRole('button', { name: 'Copy to clipboard' }).click();
        await page.getByRole('button', { name: 'Copied' }).waitFor();
      });
    });

    test('the page for an unknown address comes in once, also when the scripts are late', async () => {
      await visit('no-such-page/', async (page) => {
        const scripts = await lateFiles(page, '**/*.js');
        await page.addInitScript(() => {
          Object.assign(window, { times: 0 });
          document.addEventListener('animationstart', ({ target, animationName }) => animationName === 'appear' && (target as Element).matches('main .animate-fade-up') && ((window as unknown as { times: number }).times += 1));
        });
        scripts.holdBack();
        await page.reload({ waitUntil: 'commit' });
        await page.getByText('404').first().waitFor();
        await page.waitForTimeout(700);
        scripts.letGo();
        await themeButton(page).waitFor();
        await page.waitForTimeout(500);
        assert.equal(await page.evaluate(() => (window as unknown as { times: number }).times), 1);
      });
    });

    test('an unknown address shows the 404 page with a menu that works', async () => {
      await visit('zh/no-such-page/', async (page) => {
        await page.locator('html[lang="zh"]').waitFor();
        await page.locator('main').getByText('页面不存在').waitFor();
        await page.locator('main a').click();
        await page.waitForURL(`${server.url}zh/`);
      });
      await visit('/example.org/no-such-page/', async (page) => {
        await page.waitForFunction(() => document.querySelector<HTMLAnchorElement>('nav details a')!.href.includes('example.org'));
        const languages = await page.locator('nav details a').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href));
        assert.ok(languages.every((url) => url.startsWith(server.url)), languages.join());
      });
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
        await page.locator('nav summary:visible').last().click();
        await page.waitForFunction((count) => [...document.querySelectorAll<HTMLElement>('nav a')].filter((link) => link.checkVisibility()).length > count, closed);
        const url = await links.last().evaluate((link: HTMLAnchorElement) => link.href);
        await links.last().click();
        await page.waitForURL(url);
        await page.waitForFunction((count) => [...document.querySelectorAll<HTMLElement>('nav a')].filter((link) => link.checkVisibility()).length === count, closed);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page is wider than the phone');

        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 600 });
          assert.ok(await page.locator('nav a').first().evaluate((name) => name.scrollHeight <= name.clientHeight + 2), `the name is cut on a phone of ${width} pixels`);
        }
        // Turned on its side, with more languages than have room
        await page.setViewportSize({ width: 667, height: 150 });
        await page.locator('nav summary:visible').first().click();
        assert.ok(await page.locator('nav details[open] ul').evaluate((list) => list.getBoundingClientRect().bottom <= innerHeight && list.scrollHeight > list.clientHeight), 'the languages do not scroll');
      }, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    });
  });
}
