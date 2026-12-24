// What visitors do on a site. Each journey runs on both builds, and the page is compared at every "yield".

const short = { viewport: { width: 1280, height: 500 } };
const entries = (page) => page.locator('nav a[data-nav-href]');
const toggles = (page) => page.locator('nav button[title]:visible');
const themeButton = (page) => toggles(page).last();

/** A long name can push the buttons at the end of the bar out of sight, where no mouse can reach them. */
async function press(button) {
  const inSight = await button.evaluate((element) => element.getBoundingClientRect().right <= window.innerWidth);
  await (inSight ? button.click() : button.evaluate((element) => element.click()));
}

async function scrollTo(visitor, top) {
  await visitor.page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top);
  await visitor.settle();
}

/** Numbers of the links that stay on the site. */
const onSite = (links) =>
  links.evaluateAll((all) => all.map((link, index) => (link.origin === window.location.origin ? index : -1)).filter((index) => index >= 0));

async function* menu(visitor) {
  const { page } = visitor;
  await visitor.goto('/');
  yield 'home';

  for (const index of await onSite(entries(page))) {
    await entries(page).nth(index).click();
    yield `menu entry ${index}`;
    if (!(await entries(page).count())) {
      await visitor.travel('goBack');
      yield 'back from a file';
      continue;
    }
    await scrollTo(visitor, 9999);
    await entries(page).nth(index).click();
    yield `menu entry ${index} again, from the end of the page`;
  }
}

async function* scrolling(visitor) {
  const { page } = visitor;
  const last = visitor.pages.length - 1;
  await visitor.goto('/');

  for (const top of [30, 64, 65, 9999]) {
    for (const index of [1, Math.min(2, last), 0]) {
      await scrollTo(visitor, top);
      await entries(page).nth(index).click();
      yield `menu entry ${index} from ${top}px`;
    }
  }
  await scrollTo(visitor, 9999);
  await page.locator('nav a').first().click();
  yield 'name of the site, on the home page';
}

async function* history(visitor) {
  const { page, site, emptyPages } = visitor;
  await visitor.goto('/');
  // For a menu entry without a page, 1.3.4 sends an empty file, and finds the last position again only by luck
  const hasPage = (address) => address.startsWith(site) && address !== site && !emptyPages.includes(address.replace(site, '/'));
  const second = (await entries(page).evaluateAll((links) => links.map((link) => link.href))).findIndex(hasPage);
  if (second < 0) return;

  await scrollTo(visitor, 250);
  await entries(page).nth(second).click();
  await visitor.settle();
  await scrollTo(visitor, 400);
  await entries(page).last().hover();
  await page.locator('nav a').first().click();
  await visitor.settle();
  await scrollTo(visitor, 120);
  yield 'three pages';

  for (const step of ['goBack', 'goBack', 'goForward', 'goForward', 'goBack', 'reload', 'goBack', 'goForward', 'goForward']) {
    await visitor.travel(step);
    yield step;
  }
}

async function* addresses(visitor) {
  const { page, pages } = visitor;
  const second = pages[1] ?? '/';

  for (const address of ['/#about', '/#top', '/#no-such-place', `${second}#about`, second.slice(0, -1) || '/', `${second}?q=1`]) {
    await visitor.goto(address);
    yield `address ${address}`;
  }
  await entries(page).nth(1).click();
  yield 'menu after an address with ?';

  for (const address of ['/no-such-page/', '/no-such-page', `${second}no/such/page/`]) {
    await visitor.goto(address);
    yield `address ${address}`;
    await entries(page).nth(1).click();
    yield 'menu on the 404 page';
    await visitor.travel('goBack');
    yield 'back to the 404 page';
    await page.locator('nav a').first().click();
    yield 'name of the site on the 404 page';
  }
}

async function* papers(visitor) {
  const { page, papersPage } = visitor;
  if (!papersPage) return;
  const search = page.locator('main input');
  const filters = page.locator('main input + *, main input').locator('xpath=ancestor::div[2]//button').first();
  const options = page.locator('main button.rounded-full');

  await visitor.goto(papersPage);
  for (const text of ['liu', 'QUANTUM', 'no such paper', '<', '']) {
    await search.fill(text);
    yield `search "${text}"`;
  }

  await filters.click();
  yield 'filters open';
  const count = await options.count();
  for (let index = 0; index < Math.min(count, 12); index++) {
    await options.nth(index).click();
    yield `filter ${index}`;
  }
  await search.pressSequentially('a');
  yield 'filter and search';
  await search.fill('');
  await visitor.settle();
  await options.first().click();
  await visitor.settle();
  await filters.click();
  yield 'filters closed';

  for (const [name, index] of [['Abstract', 0], ['Abstract', 1], ['BibTeX', 0], ['BibTeX', 1], ['Abstract', 1], ['BibTeX', 1]]) {
    const button = page.getByRole('button', { name, exact: true }).nth(index);
    if (!(await button.count())) continue;
    await button.click();
    yield `${name} of paper ${index}`;
  }
  const bibtex = page.getByRole('button', { name: 'BibTeX', exact: true }).first();
  if (await bibtex.count()) {
    await visitor.goto(papersPage);
    await bibtex.click();
    await page.locator('main pre + button').first().click();
    yield 'copy';
  }

  await search.fill('zzz');
  await visitor.settle();
  await entries(page).first().click();
  await visitor.settle();
  await visitor.travel('goBack');
  yield 'search is empty again after leaving';
}

async function* theme(visitor) {
  const { page, pages } = visitor;
  await visitor.goto('/');

  for (let press = 0; press < 4; press++) {
    for (const colorScheme of ['dark', 'light']) {
      await page.emulateMedia({ colorScheme });
      yield `press ${press}, system ${colorScheme}`;
    }
    await themeButton(page).click();
    yield `theme button ${press + 1}`;
  }
  await themeButton(page).click();
  await entries(page).nth(1).click();
  yield 'next page';
  await visitor.travel('reload');
  yield 'reload';
  await visitor.goto(pages.at(-1));
  yield 'another page';
}

async function* language(visitor) {
  const { page, pages } = visitor;
  await visitor.goto('/');
  if ((await toggles(page).count()) < 2) return;

  const choice = (index) => page.locator('nav .w-36 button:visible').nth(index);
  await toggles(page).first().click();
  yield 'languages open';
  await page.mouse.click(5, 300);
  yield 'languages closed by a click elsewhere';

  for (const address of [undefined, pages[1], pages.at(-1)]) {
    if (address) await visitor.goto(address);
    for (const index of [0, 1]) {
      await visitor.settle();
      await toggles(page).first().click();
      await choice(index).click();
      yield `language ${index}`;
      await entries(page).nth(1).click();
      yield 'next page';
      await visitor.travel('reload');
      yield 'reload';
    }
  }
  await visitor.travel('goBack');
  yield 'back';
}

async function* profile(visitor) {
  const { page } = visitor;
  await visitor.goto('/');

  for (const name of ['Email', 'Location']) {
    const button = page.getByRole('button', { name, exact: true });
    if (!(await button.count())) continue;
    await button.hover();
    yield `${name}: hover`;
    await page.mouse.move(5, 300);
    yield `${name}: away`;
    await button.click();
    yield `${name}: pinned`;
    await page.mouse.move(5, 300);
    yield `${name}: pinned, away`;
  }
  const email = page.getByRole('button', { name: 'Email', exact: true });
  if (await email.count()) {
    await email.click();
    yield 'Email: no longer pinned';
  }

  const like = page.getByRole('button', { name: /^Liked?$/ });
  if (!(await like.count())) return;
  await like.click();
  yield 'like';
  await visitor.travel('reload');
  yield 'like after reload';
  await like.click();
  yield 'no like';
}

async function* oldLike(visitor) {
  const { page } = visitor;
  await visitor.goto('/');
  await page.evaluate(() => localStorage.setItem('jiale-website-user-liked', 'true'));
  await visitor.travel('reload');
  yield 'like from before 1.3.4';
}

async function* phone(visitor) {
  const { page } = visitor;
  const button = page.locator('nav button[aria-expanded]');
  const links = page.locator('nav .lg\\:hidden.bg-background\\/95 a');
  await visitor.goto('/');
  await press(button);
  yield 'menu open';
  await press(button);
  yield 'menu closed';

  await press(button);
  await visitor.settle();
  for (const index of await onSite(links)) {
    await links.nth(index).click();
    yield `entry ${index}`;
    if (!(await button.count())) {
      await visitor.travel('goBack');
      yield 'back from a file';
    }
    await scrollTo(visitor, 300);
    if ((await button.getAttribute('aria-expanded')) === 'false') await press(button);
    yield 'menu open on a scrolled page';
  }
  await visitor.travel('goBack');
  yield 'back';
  await press(themeButton(page));
  yield 'theme';
}

async function* keyboard(visitor) {
  const { page, papersPage } = visitor;
  await visitor.goto('/');
  for (let press = 1; press <= 18; press++) {
    await page.keyboard.press('Tab');
    yield `Tab ${press}`;
  }

  await entries(page).nth(1).focus();
  await page.keyboard.press('Enter');
  yield 'Enter on a menu entry';
  await page.keyboard.press('Tab');
  yield 'Tab on the next page';
  await page.keyboard.press('Shift+Tab');
  yield 'Shift+Tab';
  await themeButton(page).focus();
  await page.keyboard.press('Space');
  yield 'Space on the theme button';

  if (papersPage) {
    await visitor.goto(papersPage);
    await page.locator('main input').focus();
    await page.keyboard.type('the');
    yield 'typing in the search field';
    await page.keyboard.press('Tab');
    await visitor.settle();
    await page.keyboard.press('Enter');
    yield 'filters with the keyboard';
  }
}

async function* phoneKeyboard(visitor) {
  const { page } = visitor;
  await visitor.goto('/');
  await page.locator('nav button[aria-expanded]').focus();
  await page.keyboard.press('Enter');
  yield 'menu open';
  await page.keyboard.press('Tab');
  yield 'Tab into the menu';
  await page.keyboard.press('Escape');
  yield 'Escape';
  await page.locator('nav button[aria-expanded]').focus();
  if ((await page.locator('nav button[aria-expanded]').getAttribute('aria-expanded')) === 'false') await page.keyboard.press('Space');
  await visitor.settle();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  yield 'Enter on an entry';
}

async function* newTabs(visitor) {
  const { page, context } = visitor;
  await visitor.goto('/');

  for (const options of [{ button: 'middle' }, { modifiers: ['ControlOrMeta'] }, { modifiers: ['Shift'] }]) {
    for (const link of [entries(page).nth(1), page.locator('nav a').first()]) {
      const tab = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);
      await link.click(options);
      await tab;
      yield `click with ${JSON.stringify(options)}`;
    }
  }
}

async function* onePage(visitor) {
  const { page, pages } = visitor;
  await visitor.goto('/');
  for (const index of await onSite(entries(page))) {
    await entries(page).nth(index).click();
    yield `entry ${index}`;
  }
  for (const step of ['goBack', 'goBack', 'goForward', 'reload', 'goBack']) {
    await visitor.travel(step);
    yield step;
  }
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let top = 0; top < Math.min(height, 6000); top += 250) {
    await scrollTo(visitor, top);
    yield `scrolled to ${top}px`;
  }
  for (const address of ['/#cv', '/#publications', '/#no-such-place']) {
    await visitor.goto('/no-such-page/');
    await visitor.goto(address);
    yield `address ${address}`;
  }
  await visitor.goto(pages[1]);
  yield 'a page of its own';
  await entries(page).nth(2).click();
  yield 'menu entry from there';
  await visitor.travel('goBack');
  yield 'back';
  await scrollTo(visitor, 9999);
  await entries(page).nth(0).click();
  yield 'first menu entry from there';
}

async function* impatient(visitor) {
  const { page } = visitor;
  await visitor.goto('/');
  // Slow answers, so that the clicks come before the data of the next pages
  await page.route('**', async (route) => {
    if (route.request().resourceType() === 'fetch') await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue();
  });
  const clickBoth = (numbers) => entries(page).evaluateAll((links, order) => order.forEach((index) => links[index].click()), numbers);

  const [first, second, third = second] = await onSite(entries(page));
  for (const numbers of [[second, third], [third, first]]) {
    await page.goto(visitor.site);
    await entries(page).first().waitFor();
    await clickBoth(numbers);
    yield `menu entries ${numbers} at once, before their pages are loaded`;
    await visitor.goto('/');
    await clickBoth(numbers);
    yield `menu entries ${numbers} at once`;
  }
}

const narrow = { screen: 'phone' };

/** Which journeys make sense depends on the site. */
export function journeysFor({ onePage: isOnePage, pages }) {
  const everywhere = [
    ['papers', papers, {}],
    ['theme', theme, {}],
    ['language', language, {}],
    ['language, Chinese visitor', language, { locale: 'zh-CN', scheme: 'dark' }],
    ['profile', profile, {}],
    ['profile on a phone', profile, narrow],
    ['old like', oldLike, {}],
    ['phone menu', phone, narrow],
    ['phone menu, Chinese visitor', phone, { ...narrow, locale: 'zh-CN' }],
    ['keyboard', keyboard, {}],
    ['keyboard on a phone', phoneKeyboard, narrow],
    ['new tabs', newTabs, {}],
  ];
  if (isOnePage) return [...everywhere, ['one page', onePage, {}], ['one page in a small window', onePage, { viewport: { width: 1100, height: 500 } }]];
  if (pages.length < 2) return everywhere;

  return [
    ...everywhere,
    ['menu', menu, short],
    ['menu, Chinese visitor', menu, { ...short, locale: 'zh-CN' }],
    ['scrolling', scrolling, short],
    ['history', history, short],
    ['addresses', addresses, short],
    ['impatient', impatient, short],
  ];
}
