import { readDate } from '../../site/lib/dates.ts';
import { isOn, listPosts, readPostFile, tagsOf, titleOf, toSlug } from '../../site/lib/postFiles.ts';
import { beside, freeName, getFile, nameIn, toFileStem, withFile, withoutFiles, type ProjectFiles } from './project.ts';
import { blogFolder, textOf, translateFiles, type Language } from './site.ts';
import { hasFile, readTable, shownFile, withValue, wouldBorrow, writeTable, type Data } from './toml.ts';
import { remembered } from './words.ts';

export interface Post {
  /** Path in a content folder, such as "blog/hello.md" */
  name: string;
  /** The last part of its address */
  slug: string;
  /** Its text in the language that is being edited, or the original */
  file: string;
  title: string;
  date: string;
  tags: string[];
  isDraft: boolean;
  isPinned: boolean;
  /** Address of its picture */
  cover: string;
  /** The first words of its text */
  opening: string;
}

const read = remembered(readPostFile, 3000);

/** The first paragraph as plain text, which stands in for a summary. */
export const openingOf = remembered((text): string => {
  const post = read(text);
  const body = (post.ok ? post.body : '').replace(/^ {0,3}(`{3,}|~{3,})[^]*?^ {0,3}\1\s*$/gm, '').replace(/<!--[^]*?-->/g, '');
  const paragraph = body.split(/\n\s*\n/).map((part) => part.trim()).find((part) => part && !/^(#{1,6}\s|!\[|\||<|\$\$|-{3,}|https?:\S+$|>|[-*+]\s|\d+[.)]\s)/.test(part)) ?? '';
  const words = paragraph.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[\^[^\]]+\]/g, '').replace(/\*+|`+|~~|\\(?=[^\w\s])/g, '').replace(/\s+/g, ' ');
  return words.length > 160 ? `${words.slice(0, 160).trimEnd()}…` : words;
}, 3000);

function summaryOf(text: string): string {
  const post = read(text);
  return (post.ok && textOf(post.settings.description)) || openingOf(text);
}

/** The posts in a folder below content/, in the order in which visitors see them: pinned ones first, then the newest. */
export function postsOf(files: ProjectFiles, folder: string, language: Language): Post[] {
  const posts = listPosts(Object.keys(files.texts), folder).map(({ name, slug }): Post => {
    const original = read(files.texts[`content/${name}`] ?? '');
    const shown = shownFile(files, language.folder, name);
    const file = hasFile(files, shown) ? shown : Object.keys(files.texts).find((path) => path.endsWith(`/${name}`))!;
    const post = read(files.texts[file]);
    const settings = { ...(original.ok && original.settings), ...(post.ok && post.settings) };
    const date = textOf(settings.date) || (/(\d{4}-\d{2}-\d{2})-/.exec(name)?.[1] ?? '');
    return { name, slug, file, title: titleOf(name, post, original), date, tags: tagsOf(settings.tags), isDraft: isOn(settings.draft), isPinned: isOn(settings.pinned), cover: textOf(settings.cover), opening: summaryOf(files.texts[file]) || summaryOf(files.texts[`content/${name}`] ?? '') };
  });
  const times = new Map(posts.map((post) => [post, `${readDate(post.date) ?? ''} ${post.date}`]));
  return posts.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || (times.get(a)! < times.get(b)! ? 1 : times.get(a)! > times.get(b)! ? -1 : 0));
}

const folderIn = (file: string) => file.slice(0, file.indexOf('/'));

/** Folders of the languages in which visitors can read a post */
export function publicIn(files: ProjectFiles, name: string): string[] {
  const settings = (file: string) => readTable(files, file) ?? {};
  const original = hasFile(files, `content/${name}`) ? settings(`content/${name}`).draft : undefined;
  return versionsOf(files, name).filter((file) => !isOn(settings(file).draft ?? original)).map(folderIn);
}

/** The post at an address such as "blog/hello" */
export function postOn(files: ProjectFiles, address: string): string | undefined {
  const page = address.slice(0, address.indexOf('/'));
  if (!page || readTable(files, `content/${page}.toml`)?.type !== 'blog') return undefined;
  return listPosts(Object.keys(files.texts), blogFolder(files, page)).find(({ slug }) => `${page}/${slug}` === address)?.name;
}

/** Changes the settings at the top of a post, or of any other text. */
export const setSettings = (files: ProjectFiles, file: string, change: (data: Data) => Data) => writeTable(files, file, change(readTable(files, file) ?? {}));

const putDraft = (files: ProjectFiles, file: string, value?: unknown) => setSettings(files, file, (data) => withValue(data, ['draft'], value));

/** Lets visitors have the post in these languages only. A file is changed if it would say or, like its original, imply something else. */
const showIn = (files: ProjectFiles, name: string, folders: string[]) =>
  versionsOf(files, name).reduce((all, file) => {
    const folder = folderIn(file);
    return publicIn(all, name).includes(folder) === folders.includes(folder) ? all : putDraft(all, file, !folders.includes(folder));
  }, files);

/** Starts a translation with a copy. It is a draft until somebody publishes it, and visitors go on reading what is there. */
export const translatePost = (files: ProjectFiles, name: string, folder: string, from = 'content'): ProjectFiles =>
  showIn(putDraft(translateFiles(files, [name], folder, from), `${folder}/${name}`, true), name, publicIn(files, name));

/** Hides a post in the language of the file, or publishes it there. The other languages stay as visitors have them. */
export function setDraft(files: ProjectFiles, { name, file }: Pick<Post, 'name' | 'file'>, isDraft: boolean): ProjectFiles {
  const others = publicIn(files, name).filter((folder) => folder !== folderIn(file));
  return showIn(putDraft(files, file, isDraft || undefined), name, isDraft ? others : [...others, folderIn(file)]);
}

export function setTags(files: ProjectFiles, { file, tags }: Post, change: (tags: string[]) => string[]): ProjectFiles {
  const next = change(tags);
  return setSettings(files, file, (data) => ({ ...data, tags: next.length > 0 ? next : wouldBorrow(files, file, ['tags']) ? false : undefined }));
}

/** All language versions of a post */
export const versionsOf = (files: ProjectFiles, name: string) => Object.keys(files.texts).filter((path) => /^content(_[\w-]+)?\//.test(path) && nameIn(path) === name);

/** The name of a post after a change of the files. One with a new address is known by its text. */
export function followPost(before: ProjectFiles, after: ProjectFiles, name: string): string | undefined {
  if (versionsOf(after, name).length > 0) return name;
  const texts = versionsOf(before, name).map((file) => before.texts[file]);
  const moved = Object.keys(after.texts).find((file) => file.endsWith('.md') && !hasFile(before, file) && texts.includes(after.texts[file]));
  return moved && nameIn(moved);
}

export const removePost = (files: ProjectFiles, name: string) => withoutFiles(files, versionsOf(files, name));

/** A name that no text has in any language, apart from one that is about to give its name away */
export const freeText = (files: ProjectFiles, wanted: (number: number) => string, own?: string) => freeName(Object.keys(files.texts).map(nameIn).filter((name) => name !== own), wanted);

/** A name for a post, such as "blog/hello.md". Files called readme or _index are notes and no posts. */
export function newPostName(files: ProjectFiles, folder: string, typed: string, ending = '.md', own?: string): string {
  const slug = toFileStem(toSlug(typed) || 'post');
  const isNote = ending === '.md' && /^(readme|_index)$/.test(slug);
  return freeText(files, (number) => `${folder}/${slug}${number > 1 || isNote ? `-${isNote ? number + 1 : number}` : ''}${ending}`, own);
}

/** A copy of a post in all languages. It is a draft, so that nobody sees it before it is ready. */
export function duplicatePost(files: ProjectFiles, name: string, titleOf: (title: string, folder: string) => string): { files: ProjectFiles; name: string } {
  const [, stem, ending] = /^(.*?)((?:\/index)?\.md)$/.exec(name)!;
  const free = freeText(files, (number) => `${stem}-${number + 1}${ending}`);
  const next = versionsOf(files, name).reduce((all, path) => {
    const target = beside(path, free);
    const copy = withFile(all, target, getFile(files, path));
    const post = read(files.texts[path]);
    const title = post.ok ? textOf(post.settings.title) : '';
    return title ? setSettings(copy, target, (data) => ({ ...data, title: titleOf(title, folderIn(path)) })) : copy;
  }, files);
  return { files: versionsOf(next, free).reduce((all, file) => putDraft(all, file, true), next), name: free };
}
