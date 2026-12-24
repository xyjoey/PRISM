// Pages and sections of kinds that only the owner's own code knew.
import { pageTypes, sectionTypes } from '../schema/pages.ts';
import { isAddress, isShown, ownLists, ownTexts, sectionTypeFor, toItems, toSections } from './items.ts';
import { HOME, isTableList, isText, words, type Migration, type TomlData } from './migration.ts';

const without = (data: TomlData, fields: string[]): TomlData => Object.fromEntries(Object.entries(data).filter(([field]) => !fields.includes(field)));
const addSections = (page: TomlData, sections: TomlData[]) => {
  if (sections.length > 0) page.sections = [...((page.sections as TomlData[] | undefined) ?? []), ...sections];
};

/** A file that a page or section names, in its own language or else in content/. */
function findSource(site: Migration, file: string, source: unknown): string | undefined {
  return isText(source) ? [`${file.split('/')[0]}/${source}`, `content/${source}`].find((name) => Object.hasOwn(site.files, name)) : undefined;
}

function movePage(site: Migration, file: string, name: string) {
  const data = site.read(file);
  if (!data || !site.isPage(name)) return;
  const type = isText(data.type) ? data.type : undefined;
  const source = findSource(site, file, data.source);
  const place = { file, line: site.lineOf(file, /^\s*type\s*=/) ?? 1 };
  // A blog of PRISM 2 is a folder of texts. Before, only the owner's own code knew this type.
  if (type === 'blog' && Object.keys(site.files).some((path) => path.startsWith(`${file.split('/')[0]}/${data.source ?? name}/`) && path.endsWith('.md'))) return;
  // Papers come from the .bib file only, so lists beside it are left to the check
  if (type === 'publication' && !source?.endsWith('.md')) return;

  const lists = ownLists(data);
  const fields = [...new Set(lists.map(({ key }) => key))];
  const isKnown = type === undefined ? 'sections' in data : type === 'about' || ((pageTypes as string[]).includes(type) && !['publication', 'blog'].includes(type));
  if (isKnown) {
    // Lists that nobody's code read were not on the old page either
    const strange = lists.filter((list) => (type === 'card' && list.key === 'items' ? !isShown(list) : site.isInCode(list.key)));
    if (strange.length === 0) return;
    site.change(file, (page) => {
      const [items] = strange.filter(({ key, isPart }) => type === 'card' && key === 'items' && !isPart);
      if (items) page.items = toItems(site, file, items.items);
      const others = strange.filter((list) => list !== items);
      for (const { key } of others) delete page[key];
      addSections(page, toSections(site, file, name, others));
    });
    site.note('page-lists', place, { name });
    return;
  }

  const isTranslation = !file.startsWith('content/');
  if (isTranslation && type === undefined && lists.length === 0) return;
  const texts = ownTexts(data);
  // Sections of other pages can show the entries of a page with cards
  const isSource = site.tomlFiles.some((other) => ((site.read(other)?.sections ?? []) as TomlData[]).some((section) => section.source === `${name}.toml`));
  const isCards = lists.length === 1 && !lists[0].isPart && !source && (isSource || (lists[0].key === 'items' && !/list|feed|timeline/.test(type ?? '')));
  const isFound = lists.length > 0 || source !== undefined || isTableList(data.sections);
  site.change(file, (page) => {
    for (const field of [...fields, ...texts.fields]) delete page[field];
    page.type = isCards ? 'card' : source?.endsWith('.md') ? 'text' : source?.endsWith('.bib') ? 'publication' : 'page';
    if (isCards) page.items = toItems(site, file, lists[0].items);
    if (page.type === 'page' && page.source !== undefined) {
      delete page.source;
      if (source) addSections(page, [{ type: sectionTypeFor(`${type} ${name}`, []), source: data.source }]);
      else if (isAddress(data.source)) addSections(page, [{ type: 'links', links: [{ label: data.title ?? 'PDF', url: data.source, icon: 'file-text' }] }]);
    }
    if (texts.markdown) addSections(page, [{ type: 'markdown', content: texts.markdown }]);
    if (!isCards) addSections(page, toSections(site, file, `${type} ${name}`, lists));
    // A page without any section would not be there at all
    if (page.type === 'page' && !page.sections) {
      page.sections = [{ type: 'markdown', content: page.description ?? page.title ?? words(name) }];
      delete page.description;
    }
  });
  if (type && isFound) site.replace(type);
  site.note(!isFound ? 'page-code' : type ? 'page-type' : 'page-lists', place, { type: type ?? '', name });
}

/** A file with items for a section has to call them "items" in PRISM 2. */
function moveSource(site: Migration, file: string) {
  const data = site.read(file);
  const [list, ...others] = data ? ownLists(data) : [];
  if (!list || others.length > 0 || list.isPart || isShown(list)) return;
  const { key } = list;
  // Names in the text are changed first, so that comments and the order of the fields stay
  const target = key === 'news' ? key : 'items';
  if (target !== key) site.files[file] = site.files[file].replace(new RegExp(`^(\\s*\\[\\[\\s*)${key}(\\s*\\]\\])`, 'gm'), `$1${target}$2`);
  site.change(file, (page) => {
    if (target !== key) delete page[key];
    page[target] = toItems(site, file, list.items);
  });
  site.note('items-file', { file, line: site.lineOf(file, new RegExp(`^\\s*\\[\\[\\s*${key}`)) }, { list: key });
}

function moveSections(site: Migration, file: string, emptied: Set<string>) {
  const sections = site.read(file)?.sections;
  if (!isTableList(sections)) return;
  const notes: [number, string, string][] = [];

  const next = sections.flatMap((section, index): TomlData[] => {
    const type = isText(section.type) ? section.type : '';
    const isKnown = (sectionTypes as readonly string[]).includes(type);
    if (['markdown', 'publications', 'posts', 'embed'].includes(type)) return [section];
    const source = findSource(site, file, section.source);
    const name = `${section.id ?? ''} ${type} ${source ?? ''}`;
    const become = (better: string, made: TomlData[]) => {
      if (!isKnown) notes.push([index, type, better]);
      return made;
    };
    const inFile = source?.endsWith('.toml') ? (site.read(source) ?? {}) : {};
    const listsInFile = ownLists(inFile);

    const isOneList = listsInFile.length === 1 && !listsInFile[0].isPart;
    if (isOneList || (source?.endsWith('.toml') && listsInFile.length === 0 && !ownTexts(without(inFile, ['type'])).markdown)) {
      const better = isKnown ? type : sectionTypeFor(name, isOneList ? listsInFile[0].items : []);
      return become(better, [{ ...section, type: better }]);
    }
    if (source && !source.endsWith('.toml')) {
      const better = source.endsWith('.md') ? 'markdown' : 'publications';
      return become(better, [{ ...section, type: better }]);
    }
    const lists = [...ownLists(section), ...listsInFile];
    if (isKnown && lists.every(isShown)) return [section];

    // Several lists are several sections, and the first one keeps the name
    if (lists.length > 0) {
      const { id, title, ...rest } = without(section, [...lists.map(({ key }) => key), ...(listsInFile.length > 0 ? ['source'] : [])]);
      if (listsInFile.length > 0) emptied.add(source!);
      const made = toSections(site, listsInFile.length > 0 ? source! : file, name, lists, isKnown ? type : undefined);
      return become(String(made[0].type), made.map((part, position) => {
        const heading = [title, part.title].filter(isText).join(': ');
        return { ...(position === 0 && { ...(id !== undefined && { id }), ...rest }), ...part, ...(heading && { title: heading }) };
      }));
    }
    const { description, ...data } = section;
    const texts = ownTexts({ ...without(inFile, ['type']), ...data });
    const content = texts.markdown || description;
    if (isKnown || !isText(content)) return [section];
    return become('markdown', [{ ...without(data, [...texts.fields, 'source']), ...(texts.markdown && isText(description) && { description }), type: 'markdown', content }]);
  });
  if (JSON.stringify(next) === JSON.stringify(sections)) return;

  site.change(file, (data) => Object.assign(data, { sections: next }));
  for (const [index, type, better] of notes) {
    site.replace(type);
    site.note('section-type', { file, line: site.lineOf(file, type ? new RegExp(`^\\s*type\\s*=\\s*["']${type}["']`) : /^\s*\[\[\s*sections/) }, { number: index + 1, type: type || '–', better });
  }
}

/** Buttons and pictures of PRISM 2 take one address, and 1.x pages had none of their own. */
function moveFiles(site: Migration, file: string) {
  const data = site.read(file);
  if (!data) return;
  const pdf = Object.entries(data).find(([key, value]) => /^(pdf|pdf_url|pdf_link|download|cv_url|file)$/i.test(key) && isAddress(value));
  if (!pdf || !(pageTypes as string[]).includes(String(data.type))) return;
  site.change(file, (page) => {
    delete page[pdf[0]];
    addSections(page, [{ type: 'links', links: [{ label: 'PDF', url: pdf[1], icon: 'file-text' }] }]);
  });
  site.note('page-pdf', { file, line: site.lineOf(file, new RegExp(`^\\s*${pdf[0]}\\s*=`)) }, { field: pdf[0] });
}

export function movePages(site: Migration) {
  const forEachFile = (rule: (site: Migration, file: string) => void, files = site.tomlFiles) => {
    for (const file of files) site.attempt(() => rule(site, file), file);
  };
  const nameOf = (file: string) => file.replace(/^[^/]+\//, '').replace(/\.toml$/, '');
  forEachFile((_, file) => movePage(site, file, nameOf(file)));
  // Files whose lists stand in the pages themselves after this
  const emptied = new Set<string>();
  forEachFile((_, file) => moveSections(site, file, emptied));
  for (const file of emptied) if (!site.isPage(nameOf(file))) delete site.files[file];
  // Files with the items of sections
  const sources = [HOME, ...site.tomlFiles].flatMap((file) => (site.read(file)?.sections ?? []) as TomlData[]).filter(({ type }) => type !== 'posts').map(({ source }) => source);
  const folders = ['content', ...site.languages.others.map((language) => `content_${language}`)];
  forEachFile(moveSource, [...new Set(sources)].filter(isText).flatMap((source) => folders.map((folder) => `${folder}/${source}`)).filter((file) => file.endsWith('.toml') && Object.hasOwn(site.files, file)));
  forEachFile(moveFiles);
}
