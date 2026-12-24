// Settings in config.toml: contacts, names, links and the menu.
import { socialPresets } from '../site/lib/socialLinks.ts';
import { isPicture, shownIn, tableAround, textOf, walkElements, withSigns } from './code.ts';
import { basePathOf } from './head.ts';
import { CONFIG, decoded, isTable, isTableList, isText, listIn, tableIn, words, type Migration, type TomlData } from './migration.ts';

const PROFILE = 'src/components/home/Profile.tsx';
const CONTACTS = ['email', 'location', 'location_url', 'location_details'];
const OTHER_NAMES = /^(chinese_name|name_(native|zh|cn|en|chinese|english)|(native|english|other)_name|alternate_names?|publication_names|highlight_names?|alias(es)?)$/i;
const SOCIAL_NAMES: Record<string, string> = {
  scholar: 'google_scholar', googlescholar: 'google_scholar', research_gate: 'researchgate', homepage: 'website', weixin: 'wechat', hugging_face: 'huggingface', semanticscholar: 'semantic_scholar',
  rednote: 'xiaohongshu', twitter_x: 'x', open_review: 'openreview', resume: 'cv', telephone: 'phone', tel: 'phone', mobile: 'phone',
};
const isKnown = (name: string) => socialPresets.some(({ field }) => field === name) || CONTACTS.includes(name);
const isPictureFile = (value: unknown) => isText(value) && /\.(png|jpe?g|webp|svg|gif)$/i.test(value);
/** An address of a file in the quotes of code */
const FILES = /(?<=['"`])\/[^'"`$]+(?=['"`])/g;

const configFiles = (site: Migration) => Object.keys(site.files).filter((file) => /^content(_[\w-]+)?\/config\.toml$/.test(file));

function moveContacts(site: Migration, file: string) {
  const author = site.read(file)?.author;
  if (!isTable(author)) return;

  const contacts = CONTACTS.filter((name) => name in author);
  const names = Object.keys(author).filter((name) => OTHER_NAMES.test(name) && name !== 'aliases');
  const at = (name: string) => ({ file, line: site.lineOf(file, new RegExp(`^\\s*${name}\\s*=`)) });

  if (contacts.length > 0) {
    site.change(file, (data) => {
      const [from, to] = [tableIn(data, 'author'), tableIn(data, 'social')];
      const moved = Object.fromEntries(contacts.map((name) => [name, from[name]]));
      for (const name of contacts) delete from[name];
      data.social = { ...moved, ...to };
    });
    site.note('contacts', at(contacts[0]), { names: contacts.join(', ') });
  }
  for (const name of names) {
    const values = [author[name]].flat().filter(isText);
    if (values.length === 0) continue;
    site.change(file, (data) => {
      const own = tableIn(data, 'author');
      delete own[name];
      own.aliases = [...new Set([...[own.aliases ?? []].flat(), ...values])];
    });
    site.note('other-names', at(name), { field: name, names: values.join(', ') });
  }
}

/** Fields such as wechat_qr or twitter_url, which the owner's own code showed. */
function moveSocial(site: Migration, file: string) {
  const social = site.read(file)?.social;
  if (!isTable(social)) return;

  for (const [name, value] of Object.entries(social)) {
    if (isKnown(name) || (!isText(value) && !Array.isArray(value))) continue;
    const plain = name.toLowerCase().replace(/_(qr|qrcode|qr_code|url|link|id|image|img)$/, '');
    const field = isKnown(plain) ? plain : SOCIAL_NAMES[plain];
    const place = { file, line: site.lineOf(file, new RegExp(`^\\s*${name}\\s*=`)) };
    if (isPictureFile(value)) {
      const icon = socialPresets.find((preset) => preset.field === field)?.icon ?? 'qr-code';
      site.change(file, (data) => {
        delete tableIn(data, 'social')[name];
        listIn(data, 'links').push({ label: socialPresets.find((preset) => preset.field === field)?.name ?? words(plain), url: value as string, icon });
      });
      site.note('social-link', place, { field: name });
    } else if (field && !(field in social)) {
      site.change(file, (data) => {
        const own = tableIn(data, 'social');
        data.social = Object.fromEntries(Object.entries(own).map(([key, text]) => [key === name ? field : key, text]));
      });
      site.note('social-name', place, { field: name, name: field });
    }
  }
}

/** Icons whose address is written in the code: `{ name: 'Twitter', href: 'https://…' }`. */
function moveLinksInCode(site: Migration) {
  const text = site.changedText(PROFILE);
  if (text === undefined) return;
  const own = site.changed.get(PROFILE)!;
  const config = site.files[CONFIG] ?? '';
  const lineAt = (position: number) => text.slice(0, position).split('\n').length;
  const links = [...walkElements(text)].filter(({ attributes }) => attributes.href);
  const places = shownIn(text);
  const pictures = [...walkElements(text)].filter(isPicture).map(({ start }) => start);

  for (const { index, 1: written } of text.matchAll(/(?<=href[:=]\s*\{?['"`])(https?:\/\/[^'"`$]+|\/[\w./%-]+\.\w+)(?=['"`])/g)) {
    const number = lineAt(index);
    const url = withSigns(written);
    if (config.includes(url) || !own.some((line) => line.number === number)) continue;
    const link = links.find(({ attributes: { href } }) => index >= href.start && index <= href.start + href.code.length);
    const { start, end } = link ?? tableAround(text, index) ?? { start: index, end: index };
    const code = text.slice(start, end);
    const [, name = ''] = code.match(/(?:name|label|title|aria-label)[:=]\s*\{?['"`]([^'"`$]+)['"`]/) ?? code.match(/\balt=['"]([^'"]+)['"]/) ?? [];
    const label = [link && textOf(link), withSigns(name)].find((shown) => shown && /[\p{L}\p{N}]/u.test(shown));
    const icon = socialPresets.find(({ field, name }) => label && [field, name].some((known) => known.toLowerCase() === label.toLowerCase()))?.icon
      ?? code.match(FILES)?.find((file) => isPictureFile(file) && file !== url && Object.hasOwn(site.publicFiles, file.slice(1)));
    site.change(CONFIG, (data) => listIn(data, 'links').push({ ...(label && { label }), url, icon: icon ?? 'link' }));
    site.note('social-code', { file: PROFILE, line: number }, { label: label ?? url });
    // Whatever is around the link belongs to it, but not other words and pictures. A picture in it is lost if it is not the icon.
    const isOther = (position: number) => position < start || position >= end || (!icon && pictures.includes(position));
    const others = places.filter(isOther).map(lineAt);
    site.explain(PROFILE, ({ number: other }) => other > lineAt(start) - 4 && other < lineAt(end) + 4 && !others.includes(other));
  }
}

function moveMenu(site: Migration, file: string) {
  const menu = site.read(file)?.navigation;
  if (!isTableList(menu)) return;
  const at = (title: unknown) => ({ file, line: isText(title) ? site.old[file]?.split('\n').findIndex((line) => line.includes(title)) + 1 || undefined : undefined });

  // Levels were made with lists inside an entry, or with its name in the entries below it
  const parents = new Set(menu.map(({ parent }) => parent).filter(isText));
  const flatten = (entry: TomlData): TomlData[] => {
    const children = Object.values(entry).find(isTableList) ?? [];
    const isParent = children.length > 0 || [entry.title, entry.target, entry.id].some((name) => isText(name) && parents.has(name));
    const own = Object.fromEntries(Object.entries(entry).filter(([field, value]) => value !== children && !(field === 'parent' && parents.has(String(value)))));
    if (!isParent) return [own];
    site.note('menu-levels', at(entry.title), { title: String(entry.title ?? '') });
    // An entry that only opened the ones below it leads nowhere
    const leads = (isText(own.href) && own.href !== '#') || Object.hasOwn(site.files, `content/${own.target}.toml`);
    return [...(leads ? [own] : []), ...children.flatMap(flatten)];
  };
  const entries = menu.flatMap(flatten).map((entry) => {
    // Where the entry leads counts, and not its target, which PRISM 1 ignored for links
    const place = String(entry.href ?? entry.target ?? '').replace(/^\/|\/$/g, '');
    const page = Object.hasOwn(site.files, `content/${place}.toml`) ? place : undefined;
    const hasFile = page && Object.keys(site.publicFiles).some((path) => path.startsWith(`${page}/index.html`));
    if (entry.type !== 'page' && entry.type !== 'section' && page && page !== 'about' && !hasFile) {
      site.note('menu-page', at(entry.title), { title: String(entry.title ?? page) });
      return { ...entry, type: 'page', target: page, href: `/${page}` };
    }
    return entry;
  });
  if (JSON.stringify(entries) !== JSON.stringify(menu)) site.change(file, (data) => Object.assign(data, { navigation: entries }));
}

/** 1.x needed the name of the repository in front of every address. */
function dropBasePath(site: Migration) {
  const base = basePathOf(site);
  if (!base) return;
  let count = 0;
  let first: string | undefined;
  for (const [file, text] of Object.entries(site.files)) {
    site.files[file] = text.replace(new RegExp(`(?<=["'({=]\\s*)${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/[^"'(){}\\s]*)`, 'g'), (whole, path: string) => {
      const name = decoded(path).slice(1);
      if (name && !Object.hasOwn(site.publicFiles, name) && !Object.hasOwn(site.files, `content/${name.replace(/\/$/, '')}.toml`)) return whole;
      count++;
      first ??= file;
      return path;
    });
  }
  if (count > 0) site.note('base-links', { file: first }, { count, base });
}

/** Nearly every website kept the date of the template, which says nothing about the website. */
function dropTemplateDate(site: Migration, file: string) {
  const own = site.read(file)?.site;
  if (!isTable(own) || !['November 18, 2025', '2025年11月18日'].includes(String(own.last_updated))) return;

  const line = site.lineOf(file, /^\s*last_updated\s*=/);
  site.change(file, (data) => {
    delete tableIn(data, 'site').last_updated;
  });
  site.note('date-of-template', { file, line });
}

export function moveSettings(site: Migration) {
  dropBasePath(site);
  for (const file of configFiles(site)) {
    for (const rule of [moveContacts, moveSocial, moveMenu, dropTemplateDate]) site.attempt(() => rule(site, file), file);
  }
  moveLinksInCode(site);
}
