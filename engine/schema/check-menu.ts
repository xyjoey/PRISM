import { closest } from './closest.ts';
import type { Place } from './issue.ts';
import { addressOf, CONFIG, HOME, inAllLanguages, isPageEntry, type MenuEntry, type PageEntry, type Site } from './site.ts';
import type { TomlFile } from './toml.ts';

/** Addresses that the engine writes itself. */
const reservedAddresses = ['prism', '404'];

/** Signs that mean something else in an address, so that no link can lead to such a page. */
const addressSign = /[?#%\\]/;

const isWebAddress = (href: string) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(href);

/** Whether each menu entry leads somewhere, in content/config.toml or a translation of it. */
export function checkMenu(site: Site, file: string, toml: TomlFile, menu: MenuEntry[]) {
  const { files, i18n, onePage, pages, references, report, translations } = site;

  for (const { index, title, isNameless, isPage, target, href } of menu) {
    const at = (key: string): Place => ({ file, path: ['navigation', index, key], line: toml.lineOf(['navigation', index, key]) });
    if (isNameless) report('menu-name', at('title'));

    if (!isPage) {
      if (!href) continue;
      const address = addressOf(href);
      const isUnbuiltPage = href.startsWith('/') && !pages.has(address) && Object.hasOwn(files, `content/${address}.toml`);
      if (isUnbuiltPage && !Object.hasOwn(site.publicFiles ?? {}, `${address}/index.html`)) report('page-kind', { ...at('type'), params: { title } });
      else references.checkLink(href, at('href'));
      continue;
    }
    if (!target) {
      report('missing-field', at('target'));
      continue;
    }

    const name = `${target}.toml`;
    const versions = ['content', ...translations].map((folder) => `${folder}/${name}`).filter((version) => Object.hasOwn(files, version));
    if (versions.length === 0) {
      const suggestion = closest(target, unusedPages(site));
      report(suggestion ? 'page-similar' : 'page-missing', { ...at('target'), params: { title, page: `content/${name}`, ...(suggestion && { suggestion }) } });
      continue;
    }
    if (i18n.enabled && versions[0] !== `content/${name}`) report('page-translation-only', { ...at('target'), params: { title, page: versions[0], name } });

    if (onePage || addressSign.test(target)) continue;
    if (target !== HOME && !pages.has(addressOf(target))) report('page-not-built', { ...at('target'), params: { title, target } });
    else if (href !== undefined) checkHref(site, href, target === HOME ? '/' : `/${addressOf(target)}`, title, at('href'));
  }
}

function checkHref({ i18n, publicFiles, references, report }: Site, href: string, expected: string, title: string, place: Place) {
  const path = href.replace(/[?#].*$/, '');
  // “/#papers” is a place on the home page
  const isRight = path.startsWith('/') && inAllLanguages(i18n, [addressOf(expected)]).includes(addressOf(path));
  if (isWebAddress(href) || isRight || (path === '/' && href.includes('#'))) return;

  const leadsElsewhere = path.startsWith('/') && path !== '/' && publicFiles && references.exists(path);
  if (!leadsElsewhere) report('page-address', { ...place, params: { title, href, expected } });
}

/** Pages in content/ that the menu leaves out. */
function unusedPages({ files, pages }: Site): string[] {
  return Object.keys(files)
    .flatMap((file) => file.match(/^content\/(.+)\.toml$/)?.[1] ?? [])
    .filter((name) => !['config', 'news', HOME].includes(name) && !pages.has(name));
}

/** Whether every page has an address of its own. */
export function checkAddresses({ config, i18n, menu, onePage, publicFiles = {}, report }: Site) {
  const folders = i18n.locales.filter((locale) => locale !== i18n.defaultLocale);
  const taken = new Map<string, PageEntry>();

  for (const entry of menu.filter(isPageEntry)) {
    const { index, title, target } = entry;
    const place = { file: CONFIG, path: ['navigation', index, 'target'], line: config.lineOf(['navigation', index, 'target']) };
    const address = target === HOME ? '' : addressOf(target);
    // Windows, macOS and some hosts do not tell “CV” and “cv” apart
    const id = address.toLowerCase();
    const replaced = address ? `${address}/index.html` : 'index.html';

    const [sign] = address.match(addressSign) ?? [];
    if (sign && !onePage) report('address-sign', { ...place, params: { title, sign } });
    if (reservedAddresses.includes(id)) report('address-reserved', { ...place, params: { title, address } });
    if (folders.includes(id.split('/')[0])) report('address-language', { ...place, params: { title, locale: id.split('/')[0] } });
    const other = taken.get(id);
    // Several entries can lead to the same page
    if (other && other.target !== target) report('address-taken', { ...place, params: { title, other: other.title, address } });
    else if (Object.hasOwn(publicFiles, address)) report('address-file', { ...place, params: { title, found: `public/${address}` } });
    else if (Object.hasOwn(publicFiles, replaced)) report('address-public', { ...place, params: { title, found: `public/${replaced}` } });
    taken.set(id, entry);
  }

  for (const locale of folders) {
    const found = Object.keys(publicFiles).find((name) => name.split('/')[0].toLowerCase() === locale);
    if (found) report('language-folder', { file: `public/${found}`, params: { folder: `public/${found.split('/')[0]}`, locale } });
  }
}
