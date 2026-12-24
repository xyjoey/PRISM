import { getRuntimeI18nConfig, labelOf } from '../../site/lib/i18n/config.ts';
import { folderOf as folderOfPosts, listPosts } from '../../site/lib/postFiles.ts';
import { isShared, pageSchemas, type Path } from '../../schema/index.ts';
import { isDeviceName, nameIn, withFile, withoutFiles, type ProjectFiles } from './project.ts';
import { arrangeList, hasFile, isBorrowed, isEmpty, moved, readTable, setValue, shownFile, shownTable, valueAt, without, writeTable, type Data } from './toml.ts';
import { fold } from './words.ts';

export const CONFIG = 'content/config.toml';
export const HOME = 'about';

/** Where a setting stands. Some are the same in all languages. */
export const fileOfSetting = (file: string, path: Path) => (nameIn(file) === nameIn(CONFIG) && isShared(path) ? CONFIG : file);

export interface Language {
  code: string;
  name: string;
  /** Where its files are. The default language uses content/. */
  folder: string;
  isDefault: boolean;
}

export const tableOf = (value: unknown): Data => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Data) : {});
export const listOf = (value: unknown): Data[] => (Array.isArray(value) ? value.map(tableOf) : []);
export const textOf = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' ? String(value) : value instanceof Date ? value.toISOString() : '');

/** Languages that can be chosen. A file can name any other one. */
export const usualLanguages = ['en', 'zh', 'ja', 'ko', 'fr', 'de', 'es', 'it', 'pt', 'ru'];

/** The languages of the site, the default one first. */
export function languagesOf(files: ProjectFiles): Language[] {
  const settings = tableOf(readTable(files, CONFIG)?.i18n);
  const { locales, defaultLocale, labels } = getRuntimeI18nConfig(settings as Parameters<typeof getRuntimeI18nConfig>[0]);
  const all = locales.map((code) => ({ code, name: labels[code], folder: folderOf(files, code, defaultLocale), isDefault: code === defaultLocale }));

  return all.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/** Even the default language can have a folder of its own, which then goes first. */
const folderOf = (files: ProjectFiles, code: string, defaultLocale: string) =>
  code !== defaultLocale || Object.keys(files.texts).some((path) => path.startsWith(`content_${code}/`)) ? `content_${code}` : 'content';

export interface Page {
  /** Position in the menu of content/config.toml */
  index: number;
  /** File name without .toml, and address */
  name: string;
  title: string;
  type: string;
  isHome: boolean;
  hidden: boolean;
  /** An entry that leads to a file or another website */
  link?: string;
}

/** The kind of a page. A file that only lists its sections needs none. */
function typeOf(files: ProjectFiles, name: string, folder = 'content'): string {
  const page = [`content/${name}.toml`, `${folder}/${name}.toml`].map((path) => readTable(files, path)).find((table) => table && ('type' in table || 'sections' in table));
  return page ? textOf(page.type ?? 'page') : '';
}

/** The menu in one config.toml. The one in content/ says which entries there are. */
export const menuIn = (files: ProjectFiles, file = CONFIG) => listOf(readTable(files, file)?.navigation);

/** Menu entries in the order of the menu, with their names in one language. */
export function pagesOf(files: ProjectFiles, language: Language): Page[] {
  const menu = menuIn(files);
  const translated = menuIn(files, `${language.folder}/config.toml`);

  return menu.map((entry, index) => {
    const name = textOf(entry.target);
    const isPage = entry.type === 'page';
    const own = translated[placeIn(menu, index, translated)] ?? entry;
    const type = isPage ? typeOf(files, name, language.folder) : '';

    return { index, name, title: textOf(own.title).trim() || titleOf(files, language, entry), type, isHome: isPage && name === HOME, hidden: entry.hidden === true, ...(!isPage && { link: textOf(entry.href) }) };
  });
}

/** What the menu shows for an entry without a name */
const titleOf = (files: ProjectFiles, { folder }: Language, { type, target, href }: Data) =>
  (type === 'page' ? textOf(shownTable(files, folder, `${textOf(target)}.toml`).title) || textOf(target) : textOf(href) || textOf(target));

/** Whether two entries of menus lead to the same page or address */
export const sameEntry = (a: Data, b: Data) => (a.type === 'page' ? b.type === 'page' && a.target === b.target : b.type !== 'page' && a.href === b.href);

/** Where an entry of a menu stands in the menu of a translation, or -1. Two links can have the same address, and then their order counts. */
function placeIn(menu: Data[], index: number, theirs: Data[]): number {
  const isIt = (other: Data) => sameEntry(menu[index], other);
  const before = menu.slice(0, index).filter(isIt).length;
  return theirs.flatMap((other, place) => (isIt(other) ? [place] : []))[before] ?? -1;
}

/** The page or link that stands at a place of one of the menus */
export const pageAt = (files: ProjectFiles, file: string, place: number) =>
  pagesOf(files, languagesOf(files)[0]).find(({ index }) => placeIn(menuIn(files), index, menuIn(files, file)) === place);

/** Every config.toml that has a menu, because each translation lists the whole menu again. */
export const menuFiles = (files: ProjectFiles) =>
  Object.keys(files.texts).filter((path) => /^content(_[\w-]+)?\/config\.toml$/.test(path) && menuIn(files, path).length > 0);

/** Changes one entry in all menus that have it. */
function changeMenus(files: ProjectFiles, index: number, edit: (files: ProjectFiles, file: string, position: number, count: number) => ProjectFiles): ProjectFiles {
  const menu = menuIn(files);
  return menuFiles(files).reduce((all, file) => {
    const theirs = menuIn(all, file);
    const position = placeIn(menu, index, theirs);
    return position < 0 ? all : edit(all, file, position, theirs.length);
  }, files);
}

export function movePage(files: ProjectFiles, from: number, to: number): ProjectFiles {
  const menu = menuIn(files);
  return menuFiles(files).reduce((all, file) => {
    const theirs = menuIn(all, file);
    const order = moved(menu.length, from, to).map((index) => placeIn(menu, index, theirs)).filter((place) => place >= 0);
    // Entries that only this translation has stay at the end
    return arrangeList(all, file, ['navigation'], [...order, ...[...theirs.keys()].filter((place) => !order.includes(place))]);
  }, files);
}

/** With an entry of the main menu in that of a translation, below the same one as there. Not every translation lists it. */
function withEntry(files: ProjectFiles, file: string, index: number): ProjectFiles {
  const [menu, theirs] = [menuIn(files), menuIn(files, file)];
  const places = menu.slice(0, index + 1).map((_, entry) => placeIn(menu, entry, theirs));
  if (places[index] >= 0) return files;
  const order: Array<number | Data> = [...theirs.keys()];
  return arrangeList(files, file, ['navigation'], order.toSpliced((places.findLast((place) => place >= 0) ?? -1) + 1, 0, menu[index]));
}

/** Names a page in one language: in the menu, and above the page if both names were the same. */
export function renamePage(files: ProjectFiles, index: number, language: Language, title: string): ProjectFiles {
  // Somebody deletes the old name to type the new one
  if (!title.trim()) return files;
  const menu = menuIn(files);
  const own = `${language.folder}/config.toml`;
  const file = menuIn(files, own).length > 0 ? own : CONFIG;
  const listed = withEntry(files, file, index);
  const path = ['navigation', placeIn(menu, index, menuIn(listed, file)), 'title'];
  const before = textOf(valueAt(readTable(listed, file), path));
  const renamed = setValue(listed, file, path, title);

  const page = `${language.folder}/${textOf(menu[index].target)}.toml`;
  return menu[index].type === 'page' && hasFile(files, page) && textOf(readTable(files, page)?.title) === before ? setValue(renamed, page, ['title'], title) : renamed;
}

export const setHidden = (files: ProjectFiles, index: number, hidden: boolean): ProjectFiles =>
  changeMenus(files, index, (all, file, position) => setValue(all, file, ['navigation', position, 'hidden'], hidden || undefined));

/** Files that a page names, in one language or all. */
export const sourcesOf = (data: Data | null) => [data, ...listOf(data?.sections)].map((part) => textOf(part?.source)).filter(Boolean);

const foldersIn = (files: ProjectFiles) => [...new Set(Object.keys(files.texts).flatMap((path) => /^content(_[\w-]+)?(?=\/)/.exec(path)?.[0] ?? []))];

/** Deletes those of the given files that no language shows any more. What is a page itself stays, and so do the papers, which the home page reads without naming their file. */
function withoutUnused(files: ProjectFiles, sources: string[]): ProjectFiles {
  const folders = foldersIn(files);
  const tables = [...new Set(Object.keys(files.texts).filter((path) => path.endsWith('.toml')).map(nameIn))];
  const shown = new Set(folders.flatMap((folder) => tables.flatMap((name) => sourcesOf(shownTable(files, folder, name)).map((source) => shownFile(files, folder, source)))));
  const unused = sources.filter((source) => source !== 'publications.bib' && !typeOf(files, source.replace(/\.toml$/, '')));
  return withoutFiles(files, folders.flatMap((folder) => unused.map((source) => `${folder}/${source}`)).filter((file) => !shown.has(file)));
}

/** Folder with the posts of a blog, below content/ */
export const blogFolder = (files: ProjectFiles, page: string) => folderOfPosts(readTable(files, `content/${page}.toml`)?.source, page);

/** The posts that only this page shows, by name. They go with it. */
export function postsOnlyOn(files: ProjectFiles, page: string): string[] {
  if (readTable(files, `content/${page}.toml`)?.type !== 'blog') return [];
  const folder = blogFolder(files, page);
  const others = pagesOf(files, languagesOf(files)[0]).filter(({ name, type }) => type === 'blog' && name !== page && blogFolder(files, name) === folder);
  return others.length > 0 ? [] : listPosts(Object.keys(files.texts), folder).map(({ name }) => name);
}

/** Takes a page out of the menu and deletes its files and posts, unless another page uses them too. */
export function removePage(files: ProjectFiles, index: number): ProjectFiles {
  const entry = menuIn(files)[index];
  const fromMenu = changeMenus(files, index, (all, file, position, count) => arrangeList(all, file, ['navigation'], without(count, position)));
  if (entry.type !== 'page') return fromMenu;

  const name = textOf(entry.target);
  const isPageFile = (path: string) => /^content(_[\w-]+)?\//.test(path) && nameIn(path) === `${name}.toml`;
  const pageFiles = Object.keys(files.texts).filter(isPageFile);
  const posts = new Set(postsOnlyOn(files, name));
  const next = withoutFiles(fromMenu, Object.keys(files.texts).filter((path) => isPageFile(path) || posts.has(nameIn(path))));
  return withoutUnused(next, pageFiles.flatMap((path) => sourcesOf(readTable(files, path))));
}

export type Named = Record<string, string>;
const nameFor = (names: Named, code: string) => names[code] ?? names.en ?? Object.values(names)[0];

export interface NewPage {
  /** File name and address */
  name: string;
  type: string;
  /** Name in the menu by language */
  titles: Named;
}

/** Pages that many academics have */
export const usualPages: NewPage[] = [
  { name: 'publications', type: 'publication', titles: { en: 'Publications', zh: '论文' } },
  { name: 'cv', type: 'text', titles: { en: 'CV', zh: '简历' } },
  { name: 'teaching', type: 'card', titles: { en: 'Teaching', zh: '教学' } },
  { name: 'awards', type: 'card', titles: { en: 'Awards', zh: '奖项' } },
  { name: 'services', type: 'card', titles: { en: 'Services', zh: '学术服务' } },
  { name: 'projects', type: 'card', titles: { en: 'Projects', zh: '项目' } },
  { name: 'blog', type: 'blog', titles: { en: 'Blog', zh: '博客' } },
  { name: 'talks', type: 'card', titles: { en: 'Talks', zh: '报告' } },
];

export function addPage(files: ProjectFiles, { name, type, titles }: NewPage): ProjectFiles {
  const target = pageAddress(files, name);
  return createPage(addToMenus(files, { type: 'page', target, href: `/${target}` }, titles), { name: target, type, titles });
}

/** Writes the files of a page that the menu already has. Files that are there already stay as they are. */
export function createPage(files: ProjectFiles, { name, type, titles }: NewPage): ProjectFiles {
  const languages = languagesOf(files);
  const source = type === 'text' ? `${name}.md` : type === 'publication' ? 'publications.bib' : undefined;
  const content: Data = { ...(source && { source }), ...(type === 'card' && { items: [] }), ...(type === 'page' && { sections: [] }) };

  let next = files;
  for (const { code, folder } of [{ code: languages[0].code, folder: 'content' }, ...languages.slice(1)]) {
    const page = `${folder}/${name}.toml`;
    if (!hasFile(next, page)) next = writeTable(next, page, { type, title: nameFor(titles, code), ...(folder === 'content' && content) });
  }
  return source && !hasFile(next, `content/${source}`) ? withFile(next, `content/${source}`, '') : next;
}

/** Changes one field. The title of the website follows the name of its owner for as long as both are the same. */
export function setField(files: ProjectFiles, file: string, path: Path, value: unknown): ProjectFiles {
  const [part, index, ...field] = path;
  // The address of a link is the same in all languages
  if (file === CONFIG && part === 'navigation' && typeof index === 'number') return changeMenus(files, index, (all, menu, position) => setValue(all, menu, [part, position, ...field], value));
  const next = setValue(files, file, path, value);
  const before = readTable(files, file);
  const isShared = path.join('.') === 'author.name' && textOf(valueAt(before, ['site', 'title'])) === textOf(valueAt(before, path));
  return isShared ? setValue(next, file, ['site', 'title'], value) : next;
}

/** Pages that have a file but no place in the menu, so that nobody can see them. */
export function unlistedPages(files: ProjectFiles): Array<{ name: string; titles: Named }> {
  const languages = languagesOf(files);
  const listed = pagesOf(files, languages[0]).map(({ name }) => name);
  return Object.keys(files.texts).flatMap((path) => {
    const name = path.match(/^content\/([^/]+)\.toml$/)?.[1];
    if (!name || name === HOME || listed.includes(name) || !Object.hasOwn(pageSchemas, typeOf(files, name))) return [];
    return [{ name, titles: Object.fromEntries(languages.map(({ code, folder }) => [code, textOf(readTable(files, `${folder}/${name}.toml`)?.title) || name])) }];
  });
}

export const listPage = (files: ProjectFiles, name: string, titles: Named) => addToMenus(files, { type: 'page', target: name, href: `/${name}` }, titles);

export const addMenuLink = (files: ProjectFiles, href: string, titles: Named) => addToMenus(files, { type: 'link', href }, titles);

function addToMenus(files: ProjectFiles, entry: Data, titles: Named): ProjectFiles {
  const languages = languagesOf(files);
  const menus = [...new Set([CONFIG, ...menuFiles(files)])];
  return menus.reduce((all, file) => {
    const code = languages.find(({ folder }) => file === `${folder}/config.toml`)?.code ?? languages[0].code;
    const { length: count } = menuIn(all, file);
    return arrangeList(all, file, ['navigation'], [...Array.from({ length: count }, (_, i) => i), { title: nameFor(titles, code), ...entry }]);
  }, files);
}

/** A folder in public/ takes the address of a page only with an index.html. The pictures of the blog are in public/blog/. */
const isInPublicFolder = (path: string) => /^public\/[^/]+\/(?!index\.html$)/.test(path);

/** Names of all files and folders in content/ and its translations, and of the files in public/. Any of them can belong to another page. */
const usedNames = (files: ProjectFiles) =>
  new Set([...Object.keys(files.texts), ...Object.keys(files.assets)].filter((path) => !isInPublicFolder(path)).map((path) => path.split('/')[1].replace(/\.(toml|md|bib)$/, '').toLowerCase()));

const RESERVED = ['config', 'about', 'news', 'collaborators', '404', 'prism', 'index'];

/** A name in Latin letters, for files and addresses. Nothing is left of other letters, and a number that stood among them says too little. */
export function toAddressName(title: string): string {
  const name = fold(title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return /[a-z]/.test(name) || !/\p{L}/u.test(title) ? name : '';
}

/** A file name for a page, made from its title. Titles without Latin letters get a number. */
export function pageAddress(files: ProjectFiles, title: string, used = usedNames(files)): string {
  const base = toAddressName(title) || 'page';
  const languages = languagesOf(files).map(({ code }) => code);
  const taken = (name: string) => RESERVED.includes(name) || isDeviceName(name) || languages.includes(name) || used.has(name);
  for (let number = 1; ; number++) {
    const name = number > 1 || base === 'page' ? `${base}-${number}` : base;
    if (!taken(name)) return name;
  }
}

export interface NewSection {
  titles: Named;
  data: Data;
}

/** Where a section stands in a translation, or -1. Sections without an id are the same by their order, if both lists are alike. */
export function findSection(own: Data[], theirs: Data[], index: number): number {
  const { id } = own[index];
  if (id !== undefined) return theirs.findIndex((section) => section.id === id);
  return own.length === theirs.length && own.every(({ type, source }, i) => theirs[i].type === type && theirs[i].source === source) ? index : -1;
}

/** The other languages with sections of their own on a page. A translation without them follows the original. */
const othersWithSections = (files: ProjectFiles, page: string, folder: string) =>
  languagesOf(files).filter((language) => {
    const file = `${language.folder}/${page}.toml`;
    return language.folder !== folder && hasFile(files, file) && !isBorrowed(files, file, 'sections');
  });

/** The other languages that have a section, too, and would keep it if it goes from only one */
export function othersWithSection(files: ProjectFiles, page: string, folder: string, index: number): Language[] {
  const sectionsIn = (language: string) => listOf(readTable(files, `${language}/${page}.toml`)?.sections);
  return othersWithSections(files, page, folder).filter((other) => findSection(sectionsIn(folder), sectionsIn(other.folder), index) >= 0);
}

/** Adds, moves or removes the sections of a page. The other languages follow, so that they stay alike, unless one is to be different. */
export function arrangeSections(files: ProjectFiles, page: string, folder: string, order: Array<number | NewSection>, onlyHere = false): ProjectFiles {
  const languages = languagesOf(files);
  const own = `${folder}/${page}.toml`;
  const sections = listOf(readTable(files, own)?.sections);
  const others = onlyHere ? [] : othersWithSections(files, page, folder).map((language) => `${language.folder}/${page}.toml`);
  const newEntry = ({ titles, data }: NewSection, code: string) => ({ ...data, title: nameFor(titles, code) });
  const codeOf = (file: string) => languages.find((language) => file.startsWith(`${language.folder}/`))?.code ?? 'en';

  const inOwn = arrangeList(files, own, ['sections'], order.map((item) => (typeof item === 'number' ? item : newEntry(item, codeOf(own)))));
  const next = others.reduce((all, file) => {
    const theirs = listOf(readTable(all, file)?.sections);
    const places = sections.map((_, index) => findSection(sections, theirs, index));
    const wanted = order.flatMap((item) => (typeof item === 'number' ? places[item] : newEntry(item, codeOf(file)))).filter((item) => typeof item !== 'number' || item >= 0);
    // Sections that only this language has stay below the one above them
    theirs.forEach((_, i) => {
      if (places.includes(i)) return;
      const above = Array.from({ length: i }, (_, distance) => i - 1 - distance).find((place) => wanted.includes(place));
      wanted.splice(above === undefined ? 0 : wanted.indexOf(above) + 1, 0, i);
    });
    return arrangeList(all, file, ['sections'], wanted);
  }, inOwn);
  // Without its last section, a translation shows none, and not those of the main language
  return [own, ...others].filter((file) => isBorrowed(next, file, 'sections')).reduce((all, file) => setValue(all, file, ['sections'], false), next);
}

/** Removes a section, and its text where no language shows it any more. */
export function removeSection(files: ProjectFiles, page: string, folder: string, index: number, onlyHere = false): ProjectFiles {
  const sections = listOf(readTable(files, `${folder}/${page}.toml`)?.sections);
  const next = arrangeSections(files, page, folder, without(sections.length, index), onlyHere);
  const source = textOf(sections[index]?.source);
  return !source || source.endsWith('.bib') ? next : withoutUnused(next, [source]);
}

const sectionNames: Record<string, Named> = {
  markdown: { en: 'About', zh: '简介' },
  publications: { en: 'Selected Publications', zh: '精选论文' },
  list: { en: 'News', zh: '动态' },
  cards: { en: 'Projects', zh: '项目' },
  timeline: { en: 'Education', zh: '教育经历' },
  gallery: { en: 'Pictures', zh: '图片' },
  posts: { en: 'Latest posts', zh: '最新文章' },
  links: { en: 'Links', zh: '链接' },
};

/** Puts a new section at the end of a page, with an empty file for its text. Translations of the text come later. */
export function addSection(files: ProjectFiles, page: string, folder: string, type: string): ProjectFiles {
  const sections = listOf(readTable(files, `${folder}/${page}.toml`)?.sections);
  const ids = new Set(sections.map((section) => textOf(section.id)));
  const base = type === 'list' ? 'news' : type === 'markdown' ? 'text' : type;
  const used = usedNames(files);
  const isTaken = (name: string) => ids.has(name) || used.has(name);
  let id = base;
  for (let number = 2; isTaken(id); number++) id = `${base}-${number}`;

  const source = type === 'markdown' ? `${id}.md` : type === 'list' ? `${id}.toml` : undefined;
  const data: Data = { id, type, ...(source && { source }), ...(type === 'publications' && { filter: 'selected', limit: 5 }) };
  const next = arrangeSections(files, page, folder, [...sections.map((_, index) => index), { titles: sectionNames[type] ?? { en: '' }, data }]);
  return source ? withFile(next, `content/${source}`, type === 'list' ? 'news = []\n' : '') : next;
}

/** What a post says. Its date, its picture and whether it is a draft follow the original. */
const TRANSLATED = ['title', 'description', 'tags', 'links'];

/** Starts a translation with copies of files in content/ or another language, and of the texts that they name. */
export function translateFiles(files: ProjectFiles, names: string[], folder: string, from = 'content'): ProjectFiles {
  const sources = names.flatMap((name) => (name.endsWith('.toml') ? sourcesOf(readTable(files, `${from}/${name}`)) : [])).filter((source) => !source.endsWith('.bib') && !isEmpty(files, `${from}/${source}`));
  return [...names, ...sources].reduce((all, name) => {
    const [original, translation] = [`${from}/${name}`, `${folder}/${name}`];
    if (!hasFile(all, original) || !isEmpty(all, translation)) return all;
    const next = withFile(all, translation, all.texts[original]);
    const shared = from === 'content' && name.endsWith('.md') ? Object.keys(readTable(files, original) ?? {}).filter((field) => !TRANSLATED.includes(field)) : [];
    return shared.reduce((texts, field) => setValue(texts, translation, [field], undefined), next);
  }, files);
}

export function addLanguage(files: ProjectFiles, code: string): ProjectFiles {
  const config = readTable(files, CONFIG) ?? {};
  const settings = tableOf(config.i18n);
  const current = languagesOf(files).map((language) => language.code);
  const codes = [...current, code];
  const labels = { ...Object.fromEntries(codes.map((each) => [each, labelOf(each)])), ...tableOf(settings.labels) };
  const next = writeTable(files, CONFIG, { ...config, i18n: { mode: 'auto', persist: true, switcher: true, ...settings, enabled: true, locales: codes, default_locale: textOf(settings.default_locale) || current[0], labels } });

  const file = `content_${code}/config.toml`;
  return hasFile(next, file) ? next : writeTable(next, file, { navigation: config.navigation });
}

/** Switches a language off and deletes its translations. */
export function removeLanguage(files: ProjectFiles, code: string): ProjectFiles {
  const rest = languagesOf(files).filter((language) => language.code !== code).map((language) => language.code);
  const settings = tableOf(readTable(files, CONFIG)?.i18n);
  const next = setValue(files, CONFIG, ['i18n'], { ...settings, enabled: rest.length > 1, locales: rest });
  return withoutFiles(next, Object.keys(next.texts).filter((path) => path.startsWith(`content_${code}/`)));
}
