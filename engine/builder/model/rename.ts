// Gives files and pages new names, and corrects everything that leads to them.
import { paperAddresses, paperIds } from '../../site/lib/paperAddress.ts';
import { listPosts, tagsOf } from '../../site/lib/postFiles.ts';
import { moveAddresses, usesIn } from './addresses.ts';
import { changeEach, type Outcome } from './outcome.ts';
import { changePapers, listedPapers, readPapers, setPaperKey, type Paper } from './papers.ts';
import { newPostName, setSettings, versionsOf } from './posts.ts';
import { beside, freeName, getFile, nameIn, toFileStem, withFile, type ProjectFiles } from './project.ts';
import { blogFolder, languagesOf, listOf, menuFiles, pageAddress, pagesOf, textOf, toAddressName } from './site.ts';
import type { Place } from './places.ts';
import { hasFile, readTable, setValue } from './toml.ts';

const PUBLIC = 'public/';
const moveFile = (files: ProjectFiles, from: string, to: string) => withFile(withFile(files, to, getFile(files, from)), from, undefined);

/** What is left of a name in an address: letters of all languages, digits, dots and lines */
const cleanName = (name: string) => name.normalize('NFC').trim().replace(/[^\p{L}\p{M}\p{N}._-]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '');

/** The path of a file with another name in the same folder. The ending says what the file is, so it stays. */
export function newFilePath(files: ProjectFiles, path: string, name: string): string {
  const [, folder, ending] = /^(.*\/)[^/]*?((?:\.[A-Za-z0-9]+)?)$/.exec(path)!;
  const given = cleanName(name);
  const stem = toFileStem((given.toLowerCase().endsWith(ending.toLowerCase()) && ending ? given.slice(0, -ending.length) : given) || 'file');
  const others = Object.keys(files.assets).filter((other) => other !== path);
  return freeName(others, (number) => `${folder}${stem}${number > 1 ? `-${number}` : ''}${ending}`);
}

/** Addresses of a file in public/. A page in HTML has a second one: "demo/index.html" is "demo", too. */
function addressesOf(path: string): string[] {
  const address = path.slice(PUBLIC.length);
  const short = address.replace(/\/index\.html$|\.html$/, '');
  return short === address || address === 'index.html' ? [address] : [address, short];
}

/** Gives a file another path, and corrects everything that leads to it. */
export function renameFile(files: ProjectFiles, path: string, target: string, locked?: string[]): Outcome {
  const addresses = addressesOf(path);
  const { files: moved, skipped } = moveAddresses(files, (address) => (addresses.includes(address) ? target.slice(PUBLIC.length) : undefined), locked);
  return { files: moveFile(moved, path, target), skipped };
}

const isPublic = (files: ProjectFiles, address: string) => ['', '.html', '/index.html'].some((ending) => Object.hasOwn(files.assets, PUBLIC + address + ending));

/** Whether an address leads to a page or to something below it, such as a post. Files in public/ can lie below it, too. */
const isBelow = (files: ProjectFiles, address: string, page: string) => address === page || (address.startsWith(`${page}/`) && !isPublic(files, address));

/** Addresses that belong to another page or to a file of the website. The text of a page can have the name that the page gets. */
const usedAddresses = (files: ProjectFiles, page: string) => new Set([
  ...Object.keys(files.texts).flatMap((file) => /^content(?:_[\w-]+)?\/([^/]+)\.toml$/.exec(file)?.[1].toLowerCase() ?? []).filter((name) => name !== page),
  ...Object.keys(files.assets).flatMap((file) => /^public\/([^/]+?)(?:\.html|\/index\.html)?$/.exec(file)?.[1].toLowerCase() ?? []),
]);

/** The address that a page gets for what somebody has typed. Nothing if there are no Latin letters or digits in it. */
export function newPageAddress(files: ProjectFiles, page: string, typed: string): string {
  const wanted = toAddressName(typed);
  return wanted && pageAddress(files, wanted, usedAddresses(files, page));
}

/** Gives a page another address, and its files the same name. */
export function renamePageAddress(files: ProjectFiles, page: string, name: string, locked?: string[]): Outcome {
  const folder = blogFolder(files, page);
  const isBlog = readTable(files, `content/${page}.toml`)?.type === 'blog';
  const moved = moveAddresses(files, (address) => (isBelow(files, address, page) ? name + address.slice(page.length) : undefined), locked);

  const inMenus = menuFiles(files).reduce((all, file) =>
    listOf(readTable(all, file)?.navigation).reduce((next, entry, index) => (entry.type === 'page' && entry.target === page ? setValue(next, file, ['navigation', index, 'target'], name) : next), all), moved.files);

  // Other pages can show the content of this one
  const inSections = changeEach(inMenus, Object.keys(files.texts).filter((file) => file.endsWith('.toml')), (file) => file, (all, file) =>
    listOf(readTable(all, file)?.sections).reduce((next, { source, type }, index) => {
      const value = source === `${page}.toml` ? `${name}.toml` : type === 'posts' && source === page ? name : undefined;
      return value ? setValue(next, file, ['sections', index, 'source'], value) : next;
    }, all), locked);

  const renamed = versionsOf(files, `${page}.toml`).reduce((all, file) => moveFile(all, file, beside(file, `${name}.toml`)), inSections.files);
  // The posts stay in their folder, which was found by the name of the page until now
  const withFolder = isBlog && hasFile(renamed, `content/${name}.toml`) && !readTable(renamed, `content/${name}.toml`)?.source ? setValue(renamed, `content/${name}.toml`, ['source'], folder) : renamed;
  return { files: withFolder, skipped: [...moved.skipped, ...inSections.skipped] };
}

/** Pages that show the posts of a folder */
const blogsWith = (files: ProjectFiles, post: string) =>
  pagesOf(files, languagesOf(files)[0]).filter(({ type, name }) => type === 'blog' && post.startsWith(`${blogFolder(files, name)}/`)).map(({ name }) => ({ page: name, folder: blogFolder(files, name) }));

/** Address of a post without the slash at its start, or nothing if no page shows it */
export function postAddress(files: ProjectFiles, post: string): string | undefined {
  const [blog] = blogsWith(files, post);
  const found = blog && listPosts(Object.keys(files.texts), blog.folder).find(({ name }) => name === post);
  return found && `${blog.page}/${found.slug}`;
}

const partsOf = (post: string) => /^(.*)\/([^/]+?)((?:\/index)?\.md)$/.exec(post)!.slice(1);

/** The file name that a post gets for the address that somebody has typed */
export function newPostFile(files: ProjectFiles, post: string, typed: string): string {
  const [folder, , ending] = partsOf(post);
  return newPostName(files, folder, typed, ending, post);
}

/** Gives a post another file name, and with it another address, in all languages. */
export function renamePost(files: ProjectFiles, post: string, name: string, locked?: string[]): Outcome {
  const dateIn = (file: string) => /^(\d{4}-\d{2}-\d{2})-/.exec(partsOf(file)[1])?.[1];
  const date = dateIn(post);
  const original = `content/${post}`;
  const dated = date && !dateIn(name) && hasFile(files, original) && !readTable(files, original)?.date ? setSettings(files, original, (data) => ({ ...data, date })) : files;
  const renamed = versionsOf(files, post).reduce((all, file) => moveFile(all, file, beside(file, name)), dated);

  // Another post can have had a number in its address because of this one
  const moves = new Map<string, string>(blogsWith(files, post).flatMap(({ page, folder: posts }) => {
    const slugs = (all: ProjectFiles) => new Map<string, string>(listPosts(Object.keys(all.texts), posts).map((each) => [each.name, each.slug]));
    const after = slugs(renamed);
    return [...slugs(files)].map(([each, before]) => [`${page}/${before}`, `${page}/${after.get(each === post ? name : each)}`] as const).filter(([before, next]) => before !== next);
  }));
  const linked = moveAddresses(dated, (address) => moves.get(address), locked);
  const result = versionsOf(files, post).reduce((all, file) => moveFile(all, file, beside(file, name)), linked.files);
  return { files: result, skipped: linked.skipped };
}

/** Where the page of each paper is, by its position in the file */
export function paperAddressesOf(files: ProjectFiles, page: string, file: string): Map<number, string> {
  const papers = listedPapers(files, file);
  const ids = paperIds(papers.map(({ key, fields }) => key || fields.id));
  const addresses = paperAddresses(ids);
  return new Map(papers.map(({ index }, at) => [index, `${page}/${addresses.get(ids[at])}`]));
}

/** Posts that show a paper. They know it by its key. */
const postsWith = (files: ProjectFiles, key: string) =>
  Object.keys(files.texts).filter((file) => file.endsWith('.md') && files.texts[file].includes(key) && tagsOf(readTable(files, file)?.papers).includes(key));

/** Gives a paper another citation key, and corrects everything that names it. */
export function renamePaper(files: ProjectFiles, file: string, paper: Paper, key: string, locked?: string[]): Outcome {
  const { index, key: old } = paper;
  const renamed = setPaperKey(files, file, paper, key);
  const pages = Object.keys(files.texts).flatMap((path) => /^content\/([^/]+)\.toml$/.exec(path)?.[1] ?? []).filter((page) => {
    const { type, source, paper_pages: hasPages } = readTable(files, `content/${page}.toml`) ?? {};
    return type === 'publication' && hasPages === true && source === nameIn(file);
  });
  const moves = new Map(pages.flatMap((page) => {
    const after = paperAddressesOf(renamed, page, file);
    return [...paperAddressesOf(files, page, file)].map(([at, before]) => [before, after.get(at)] as const).filter(([before, next]) => before !== next);
  }));
  const linked = moveAddresses(renamed, (address) => moves.get(address), locked);

  // As long as two papers have the same key, everything else means the other one
  const papers = readPapers(files.texts[file]);
  if (papers.some((other) => other.index !== index && other.key === old)) return linked;
  const inVolume = papers.filter(({ fields }) => fields.crossref?.toLowerCase() === old.toLowerCase());
  const named = changeEach(changePapers(linked.files, file, inVolume.map((other) => ({ paper: other, field: 'crossref', value: key }))).files, postsWith(files, old), (post) => post, (all, post) =>
    setSettings(all, post, (data) => ({ ...data, papers: tagsOf(data.papers).map((name) => (name === old ? key : name)) })), locked);
  return { files: named.files, skipped: [...linked.skipped, ...named.skipped] };
}

/** Everything that leads to a file in public/. */
export const usesOfFile = (files: ProjectFiles, path: string): Place[] => addressesOf(path).flatMap((address) => usesIn(files).get(address) ?? []);

/** Everything outside of the menu that leads to pages or posts, except for what they say themselves. */
export function usesOfPages(files: ProjectFiles, addresses: string[], own: (file: string) => boolean): Place[] {
  return [...usesIn(files)]
    .filter(([address]) => addresses.some((page) => isBelow(files, address, page)))
    .flatMap(([, places]) => places)
    .filter(({ file, path }) => !own(file) && path?.[0] !== 'navigation');
}

/** What leads to the pages of some papers, posts that show them, and other papers that take their venue and year from them */
export function usesOfPapers(files: ProjectFiles, page: string, file: string, papers: Paper[]): Place[] {
  const addresses = paperAddressesOf(files, page, file);
  const pages = papers.flatMap(({ index }) => addresses.get(index) ?? []);
  const others = readPapers(files.texts[file]).filter(({ index }) => !papers.some((paper) => paper.index === index));
  const inVolume = others.filter(({ fields }) => papers.some(({ key }) => key.toLowerCase() === fields.crossref?.toLowerCase()));
  // A post finds another paper with the same key, also in another file
  const elsewhere = Object.keys(files.texts).filter((path) => /^content\/.*\.bib$/.test(path) && path !== file).flatMap((path) => readPapers(files.texts[path]));
  const kept = new Set([...others, ...elsewhere].map(({ key }) => key));
  const posts = papers.flatMap(({ key }) => (kept.has(key) ? [] : postsWith(files, key)));
  return [...usesOfPages(files, pages, (other) => other === file), ...posts.map((post) => ({ file: post })), ...inVolume.map(({ index }) => ({ file, paper: index }))];
}

/** Sections of other pages that show the content of this page */
export const sectionsWith = (files: ProjectFiles, page: string): Place[] =>
  Object.keys(files.texts).filter((file) => file.endsWith('.toml')).flatMap((file) =>
    listOf(readTable(files, file)?.sections).flatMap(({ source, type }, index) => (textOf(source) === `${page}.toml` || (type === 'posts' && source === page) ? [{ file, path: ['sections', index, 'title'] }] : [])));
