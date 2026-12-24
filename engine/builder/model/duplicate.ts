// Copies of pages and sections, as the start of similar ones.
import { freeText, versionsOf } from './posts.ts';
import { beside, getFile, withFile, type ProjectFiles } from './project.ts';
import { findSection, HOME, languagesOf, listOf, listPage, movePage, pageAddress, pagesOf, setHidden, sourcesOf, textOf, type Named, type Page } from './site.ts';
import { arrangeList, hasFile, isBorrowed, readTable, setValue, writeTable, type Data } from './toml.ts';

/** Copies a text of the content in all languages, except for folders where nothing would use it. Papers are not copied, because they would be there twice. */
function copySource(files: ProjectFiles, source: string, without: string[] = []): { files: ProjectFiles; source: string } {
  if (!/\.(md|toml)$/.test(source) || hasFile(files, `content/${source}`) === false || readTable(files, `content/${source}`)?.type) return { files, source };
  const [, stem, ending] = /^(.*)(\.\w+)$/.exec(source)!;
  const copy = freeText(files, (number) => `${stem}-${number + 1}${ending}`);
  const versions = versionsOf(files, source).filter((path) => !without.some((folder) => path.startsWith(`${folder}/`)));
  const next = versions.reduce((all, path) => withFile(all, beside(path, copy), getFile(files, path)), files);
  return { files: next, source: copy };
}

/** Puts a copy of a section behind it, in all languages that have it. */
export function duplicateSection(files: ProjectFiles, page: string, folder: string, index: number, titleOf: (title: string, folder: string) => string): ProjectFiles {
  const own = listOf(readTable(files, `${folder}/${page}.toml`)?.sections);
  const { id, source } = own[index];
  const pageFiles = versionsOf(files, `${page}.toml`);
  const ids = new Set(pageFiles.flatMap((file) => listOf(readTable(files, file)?.sections).map((section) => textOf(section.id))));
  const base = textOf(id) || textOf(own[index].type);
  let number = 2;
  while (ids.has(`${base}-${number}`)) number++;

  const placeIn = (file: string) => findSection(own, listOf(readTable(files, file)?.sections), index);
  const without = pageFiles.filter((file) => placeIn(file) < 0 && !isBorrowed(files, file, 'sections')).map((file) => file.slice(0, file.indexOf('/')));
  const copied = textOf(source) && own[index].type !== 'posts' ? copySource(files, textOf(source), without) : { files, source: textOf(source) };
  return pageFiles.filter((file) => placeIn(file) >= 0).reduce((all, file) => {
    const sections = listOf(readTable(all, file)?.sections);
    const at = placeIn(file);
    const title = textOf(sections[at].title);
    const copy: Data = { ...sections[at], id: `${base}-${number}`, ...(title && { title: titleOf(title, file.slice(0, file.indexOf('/'))) }), ...(copied.source && sections[at].source === source && { source: copied.source }) };
    return arrangeList(all, file, ['sections'], [...sections.keys()].flatMap((position): Array<number | Data> => (position === at ? [position, copy] : [position])));
  }, copied.files);
}

export const canDuplicate = ({ isHome, link, type }: Page) => !isHome && link === undefined && type !== 'blog' && type !== '';

/** Puts a copy of a page behind it in the menu. It is hidden, so that nobody sees it before it is ready. */
export function duplicatePage(files: ProjectFiles, { name, index }: Page, titleOf: (title: string, folder: string) => string): { files: ProjectFiles; name: string } {
  const languages = languagesOf(files);
  const copy = pageAddress(files, name === HOME ? 'page' : name);
  const titles: Named = Object.fromEntries(languages.map((language) => [language.code, titleOf(pagesOf(files, language)[index].title, language.folder)]));

  const pageFiles = versionsOf(files, `${name}.toml`);
  const copies = new Map<string, string>();
  let next = files;
  for (const source of new Set(pageFiles.flatMap((file) => sourcesOf(readTable(files, file))))) {
    const copied = copySource(next, source);
    next = copied.files;
    copies.set(source, copied.source);
  }
  for (const file of pageFiles) {
    const target = beside(file, `${copy}.toml`);
    next = withFile(next, target, files.texts[file]);
    const data = readTable(next, target)!;
    const swap = (part: Data): Data => (copies.has(textOf(part.source)) ? { ...part, source: copies.get(textOf(part.source)) } : part);
    next = writeTable(next, target, { ...swap(data), ...(Array.isArray(data.sections) && { sections: listOf(data.sections).map(swap) }) });
    if (textOf(data.title)) next = setValue(next, target, ['title'], titleOf(textOf(data.title), file.slice(0, file.indexOf('/'))));
  }

  const listed = listPage(next, copy, titles);
  const last = pagesOf(listed, languages[0]).length - 1;
  return { files: movePage(setHidden(listed, last, true), last, index + 1), name: copy };
}

/** Puts a copy of an entry behind it, such as a card. */
export function duplicateItem(files: ProjectFiles, file: string, path: Array<string | number>, index: number, items: Data[]): ProjectFiles {
  return arrangeList(files, file, path, [...items.keys()].flatMap((position): Array<number | Data> => (position === index ? [position, items[index]] : [position])));
}
