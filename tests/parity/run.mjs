#!/usr/bin/env node
// Proves that the engine builds the same website as PRISM 1.3.4. Any difference makes it fail.
//
//   node tests/parity/run.mjs [--browser chromium|firefox|webkit] [--fixture NAME] [--sites FOLDER]
//
// --sites compares other people's sites: a folder with one folder for each site, holding content*/ and public/.
// PRISM_PARITY_REF may name a folder with 1.3.4 and its installed packages, and PRISM_PARITY_JOBS sets how many
// comparisons run at once.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import * as playwright from 'playwright';
import { buildEngine, writeSite } from '../../engine/node/build.ts';
import { compareFiles, compareJob, compareStyles } from './compare.mjs';
import { fixtureNames, makeFixture } from './fixtures.mjs';
import { work } from './folders.mjs';
import { journeysFor } from './journeys.mjs';
import { buildReference, prepareReference } from './reference.mjs';
import { serve } from './server.mjs';
import { Visitor, screens } from './visitor.mjs';

const { values } = parseArgs({
  options: {
    browser: { type: 'string', default: 'chromium' },
    fixture: { type: 'string', multiple: true, default: fixtureNames },
    sites: { type: 'string' },
  },
});

const cpus = os.availableParallelism();
const start = performance.now();
const seconds = () => `${((performance.now() - start) / 1000).toFixed(0)} s`;

/** Runs jobs with a limit on how many run at once. */
async function runAll(jobs, limit) {
  const queue = jobs.values();
  await Promise.all(Array.from({ length: limit }, async () => {
    for (const job of queue) await job();
  }));
}

function collectSites(reference) {
  if (values.sites) {
    const folder = path.resolve(values.sites);
    return fs
      .readdirSync(folder)
      .filter((name) => fs.existsSync(path.join(folder, name, 'content/config.toml')))
      .map((name) => ({ name, folder: path.join(folder, name), base: '/' }));
  }
  return values.fixture.map((name) => makeFixture(name, reference, path.join(work, 'sites', name)));
}

/** Addresses of all pages, with the home page first and one that does not exist last. */
function listPages(folder) {
  const pages = fs
    .readdirSync(folder, { recursive: true })
    .filter((file) => path.basename(file) === 'index.html' && fs.readFileSync(path.join(folder, file), 'utf8').includes('/_next/'))
    .map((file) => `/${path.dirname(file)}/`.replace('/./', '/'))
    .filter((address) => address !== '/404/');
  return pages.sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
}

function describeSite(site, folder) {
  const pages = listPages(folder);
  const read = (address) => fs.readFileSync(path.join(folder, address, 'index.html'), 'utf8');
  return {
    ...site,
    pages,
    papersPage: pages.find((address) => read(address).includes('<input type="text"')),
    // For a menu entry without a page, 1.3.4 writes an empty file and draws the page with scripts
    emptyPages: pages.filter((address) => read(address).includes('id="__next_error__"')),
    onePage: /^\s*enable_one_page_mode\s*=\s*true/m.test(fs.readFileSync(path.join(site.folder, 'content/config.toml'), 'utf8')),
  };
}

const problems = [];

function report(site, name, found) {
  site.differences += found.length;
  for (const line of found) {
    problems.push(`${site.name}: ${name}\n    ${line}`);
    console.log(`  ${problems.at(-1)}`);
  }
}

/** Opens both builds with the same visitor, and closes them after "use". */
async function withBoth(browser, site, options, use) {
  const visitors = await Promise.all(site.builds.map((build) => Visitor.open(browser, build, options)));
  try {
    visitors.forEach((visitor) => Object.assign(visitor, { pages: site.pages, papersPage: site.papersPage, emptyPages: site.emptyPages }));
    const results = await Promise.all(visitors.map(use));
    const [known, own] = visitors.map(({ problems: list }) => list);
    return [...results, [...own].filter((problem) => !known.has(problem))];
  } finally {
    await Promise.all(visitors.map((visitor) => visitor.close()));
  }
}

/**
 * Lets "use" collect captures from both builds, and reports what differs. Repeats show animations at normal speed, and
 * pictures without smoothing.
 */
async function compareBoth(browser, site, name, options, use) {
  const [reference, engine, errors] = await withBoth(browser, site, options, use);
  report(site, name, errors);
  if (reference.length !== engine.length) report(site, name, [`${reference.length} steps in 1.3.4, ${engine.length} in the engine`]);

  const results = await compareJob([reference, engine], path.join(site.name, name), async () => {
    // Enough is wrong already
    if (site.differences >= 20) return;

    site.repeats++;
    return withBoth(browser, site, { ...options, hurry: false }, use);
  });
  for (const { step, found, once } of results) {
    const fullName = [name, step].filter(Boolean).join('/');
    report(site, fullName, found);
    for (const line of once) console.log(`  ${site.name}: ${fullName}, only once\n    ${line}`);
  }
  return results;
}

function viewJobs(browser, site) {
  const variants = Object.keys(screens).flatMap((screen) =>
    ['light', 'dark'].flatMap((scheme) => ['en-US', 'zh-CN'].map((locale) => ({ screen, scheme, locale }))),
  );
  variants.push({ screen: 'desktop', scripts: false }, { screen: 'phone', scripts: false });

  return [...site.pages, '/no-such-page/'].flatMap((address) =>
    variants.map((variant) => [`${address} ${Object.values(variant).join(' ').replace('false', 'without scripts')}`, async (name) => {
      if (variant.scripts === false && site.emptyPages.includes(address)) return;

      const [result] = await compareBoth(browser, site, name, variant, async (visitor) => {
        await visitor.goto(address);
        return [await visitor.capture({ fullPage: true })];
      });
      site.views++;
      site.pixels += result.pixels;
    }]),
  );
}

async function walk(visitor, journey) {
  const steps = [];
  for await (const step of journey(visitor)) {
    const tabs = visitor.context.pages().filter((page) => page !== visitor.page);
    const addresses = await Promise.all(tabs.map(async (tab) => {
      await tab.waitForURL((url) => url.href !== 'about:blank').catch(() => {});
      return tab.url().replace(visitor.site, '/');
    }));
    await Promise.all(tabs.map((tab) => tab.close()));
    const { state, image } = await visitor.capture({ fullPage: false });
    steps.push({ name: `${String(steps.length + 1).padStart(2, '0')} ${step}`, state: { ...state, tabs: addresses }, image });
  }
  return steps;
}

function journeyJobs(browser, site) {
  return journeysFor(site).map(([name, journey, options]) => [name, async () => {
    const results = await compareBoth(browser, site, name, options, (visitor) => walk(visitor, journey));
    site.steps += results.length;
  }]);
}

function styleJobs(browser, site) {
  if (values.browser !== 'chromium') return [];
  const compare = async (name) => {
    const [reference, engine] = await withBoth(browser, site, {}, async (visitor) => {
      await visitor.goto('/');
      return visitor.page.evaluate(() => window.parity.captureStyles());
    });
    site.styles = reference.length;
    report(site, name, compareStyles(reference, engine));
  };
  return [['styles', compare]];
}

fs.rmSync(path.join(work, 'failures'), { recursive: true, force: true });
const reference = prepareReference();
// Some fixtures have mistakes on purpose, and the builds complain about them
console.error = () => {};
console.warn = () => {};
const sites = collectSites(reference);
const engine = await buildEngine();

console.log(`Building ${sites.length} sites with both versions`);
const ready = [];
await runAll(
  sites.map((site) => async () => {
    try {
      const known = await buildReference(reference, site).catch((error) => {
        // Other people's sites may need components of their own
        if (!values.sites) throw error;
        console.log(`  ${site.name}: left out, because 1.3.4 cannot build it`);
      });
      if (!known) return;

      const folders = [known, path.join(work, 'engine', site.name)];
      writeSite(engine, { root: site.folder, out: folders[1], base: site.base });
      const servers = await Promise.all(folders.map((folder) => serve(folder, site.base)));
      const details = describeSite(site, folders[0]);
      ready.push(Object.assign(details, {
        servers,
        builds: servers.map(({ origin }) => ({ origin, base: site.base, emptyPages: details.emptyPages })),
        views: 0, pixels: 0, steps: 0, repeats: 0, differences: 0,
      }));
      report(ready.at(-1), 'files', compareFiles(...folders));
    } catch (error) {
      problems.push(`${site.name}: ${error.message}`);
      console.log(`  ${problems.at(-1)}`);
    }
  }),
  Math.max(1, Math.min(4, Math.floor(cpus / 2))),
);
console.log(`Built after ${seconds()}. Comparing in ${values.browser}`);

const browser = await playwright[values.browser].launch({
  // Without this, Chromium keeps parts of older pictures, and edges come out one shade lighter or darker by chance
  args: values.browser === 'chromium' ? ['--disable-partial-raster'] : [],
});
const jobs = ready.flatMap((site) =>
  [...journeyJobs(browser, site), ...styleJobs(browser, site), ...viewJobs(browser, site)].map(([name, job]) => async () => {
    try {
      // A busy machine can bring one to a halt, so there is a second chance
      await job(name).catch((error) => {
        console.log(`  ${site.name}: ${name} stopped, second try\n    ${error.message.split('\n')[0]}`);
        return job(name);
      });
    } catch (error) {
      report(site, `${name} stopped`, [error.stack]);
    }
  }),
);
// Browsers mostly wait, so there can be more of them than processors
await runAll(jobs, Number(process.env.PRISM_PARITY_JOBS ?? Math.min(cpus * 2, 10)));
await browser.close();
ready.forEach(({ servers }) => servers.forEach((server) => server.close()));

console.table(
  Object.fromEntries(
    ready
      .sort((a, b) => sites.findIndex(({ name }) => name === a.name) - sites.findIndex(({ name }) => name === b.name))
      .map(({ name, pages, views, pixels, steps, styles, repeats, differences }) => [
        name,
        { pages: pages.length + 1, views, steps, 'styles': styles ?? '-', repeats, 'different pixels': pixels, differences },
      ]),
  ),
);
if (!ready.length) {
  console.log('Nothing was compared.');
  process.exit(1);
}
console.log(problems.length ? `${problems.length} differences after ${seconds()}. See .parity/failures/` : `No difference after ${seconds()}.`);
process.exit(problems.length ? 1 : 0);
