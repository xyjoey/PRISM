// A visitor with a fresh browser profile, on the page of one of the two builds.
import path from 'node:path';
import { NO_SCRIPTS } from './server.mjs';

export const screens = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
};

const LOCAL = 'http://127.0.0.1';
// Long enough for a machine that is busy with other things
const PATIENCE = 60_000;
// A proxy that does not exist keeps visitors off the internet. Playwright's routes would switch off the browser's cache.
const offline = { server: `${LOCAL}:9`, bypass: '127.0.0.1' };

export class Visitor {
  /** Addresses that were not found, other hosts that were asked for, and errors in the console. */
  problems = new Set();
  #loading = new Set();

  static async open(browser, build, { screen = 'desktop', scheme = 'light', locale = 'en-US', scripts = true, hurry = true, ...more } = {}) {
    const visitor = new Visitor();
    visitor.site = build.origin + build.base;
    visitor.context = await browser.newContext({
      viewport: screens[screen],
      colorScheme: scheme,
      locale,
      proxy: offline,
      extraHTTPHeaders: scripts ? {} : { [NO_SCRIPTS]: '1' },
      ...more,
    });
    visitor.context.setDefaultTimeout(PATIENCE);
    // Without a graphics card, WebKit gives up on smooth scrolling halfway
    const glides = !(browser.browserType().name() === 'webkit' && process.platform === 'linux');
    const visit = { base: build.base, emptyPages: build.emptyPages, scripts, hurry, glides };
    await visitor.context.addInitScript(`window.parityVisit = ${JSON.stringify(visit)}`);
    await visitor.context.addInitScript({ path: path.join(import.meta.dirname, 'in-page.js') });
    visitor.page = await visitor.context.newPage();
    visitor.#watch(visitor.page);
    return visitor;
  }

  #watch(page) {
    const done = (request) => this.#loading.delete(request);
    page.on('request', (request) => {
      // The script in the page waits for pictures. Firefox does not always tell the end of these requests.
      if (request.resourceType() !== 'image') this.#loading.add(request);
      if (/^http/.test(request.url()) && !request.url().startsWith(LOCAL)) this.problems.add(`asks another host: ${request.url()}`);
    });
    page.on('requestfinished', done);
    page.on('requestfailed', done);
    page.on('response', (response) => {
      // 1.3.4 asks for "publications/index.txt" or "publications.txt" where the engine asks for "publications/"
      const address = response.url().replace(this.site, '/').replace(/(\/index)?\.txt\?_rsc=.*$/, '/');
      if (response.status() >= 400) this.problems.add(`${response.status()} ${address}`);
    });
    page.on('pageerror', (error) => this.problems.add(`error: ${error.message}`));
    page.on('console', (message) => {
      // Files that fail to load are in the list already
      if (message.type() !== 'error' || /Failed to load resource|script-src|Content-Security-Policy/i.test(message.text())) return;
      this.problems.add(`console: ${message.text()}`);
    });
  }

  async goto(address) {
    await this.#leaveMenu();
    await this.page.goto(this.site + address.slice(1));
    await this.settle();
  }

  /** Does what the buttons of the browser do: goBack, goForward, or reload. */
  async travel(step) {
    await this.#leaveMenu();
    await this.page[step]();
  }

  /** Firefox notices only sometimes what lies under a resting mouse on a new page. */
  #leaveMenu() {
    return this.page.mouse.move(5, 300);
  }

  /** Waits until everything is loaded and nothing moves. */
  async settle() {
    const end = Date.now() + PATIENCE;
    while (Date.now() < end) {
      try {
        // What arrived a moment ago is not on the page yet
        const wasLoading = this.#loading.size > 0;
        await this.page.evaluate(() => window.parity.settle());
        if (!wasLoading && !this.#loading.size) return;
      } catch (error) {
        // The page went to another address in the meantime
        if (!/context was destroyed|navigation|Target page/i.test(error.message) || this.page.isClosed()) throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error(`${this.page.url()} still loads after a minute: ${[...this.#loading].map((request) => request.url())}`);
  }

  async capture({ fullPage }) {
    await this.settle();
    const state = await this.page.evaluate(() => window.parity.capture());
    const image = await this.page.screenshot({ fullPage });
    return { state, image };
  }

  close() {
    return this.context.close();
  }
}
