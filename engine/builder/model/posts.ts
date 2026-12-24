import { readDate } from '../../site/lib/dates.ts';
import { firstHeading, isOn, listPosts, readPostFile, tagsOf, toSlug } from '../../site/lib/postFiles.ts';
import { beside, getFile, nameIn, withFile, withoutFiles, type ProjectFiles } from './project.ts';
import { blogFolder, textOf, translateFiles, type Language } from './site.ts';
import { hasFile, readTable, withValue, writeTable, type Data } from './toml.ts';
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

/** The posts in a folder below content/, in the order in which visitors see them: pinned ones first, then the newest. */
export function postsOf(files: ProjectFiles, folder: string, language: Language): Post[] {
  const posts = listPosts(Object.keys(files.texts), folder).map(({ name, slug }): Post => {
    const original = read(files.texts[`content/${name}`] ?? '');
    const own = `${language.folder}/${name}`;
    const file = hasFile(files, own) ? own : hasFile(files, `content/${name}`) ? `content/${name}` : Object.keys(files.texts).find((path) => path.endsWith(`/${name}`))!;
    const post = read(files.texts[file]);
    const settings = { ...(original.ok && original.settings), ...(post.ok && { title: undefined, ...post.settings }) };
    const title = textOf(settings.title) || (post.ok && firstHeading(post.body)?.text) || name.replace(/^.*\/(?=.)|\.md$/g, '');
    const date = textOf(settings.date) || (/(\d{4}-\d{2}-\d{2})-/.exec(name)?.[1] ?? '');
    return { name, slug, file, title, date, tags: tagsOf(settings.tags), isDraft: isOn(settings.draft), isPinned: isOn(settings.pinned), cover: textOf(settings.cover), opening: textOf(settings.description) || openingOf(files.texts[file]) };
  });
  const times = new Map(posts.map((post) => [post, `${readDate(post.date) ?? ''} ${post.date}`]));
  return posts.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || (times.get(a)! < times.get(b)! ? 1 : times.get(a)! > times.get(b)! ? -1 : 0));
}

/** Folders of the languages in which visitors can read a post */
export function publicIn(files: ProjectFiles, name: string): string[] {
  const settings = (file: string) => readTable(files, file) ?? {};
  const original = hasFile(files, `content/${name}`) ? settings(`content/${name}`).draft : undefined;
  return versionsOf(files, name).filter((file) => !isOn(settings(file).draft ?? original)).map((file) => file.slice(0, file.indexOf('/')));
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

/** Starts a translation with a copy. It is a draft until somebody publishes it, and visitors go on reading what is there. */
export function translatePost(files: ProjectFiles, name: string, folder: string, from = 'content'): ProjectFiles {
  const next = putDraft(translateFiles(files, [name], folder, from), `${folder}/${name}`, true);
  // The others would follow a new original
  const hidden = publicIn(files, name).filter((each) => !publicIn(next, name).includes(each));
  return hidden.reduce((all, each) => putDraft(all, `${each}/${name}`, false), next);
}

/**
 * Hides a post in all languages, or publishes it: the whole post, or only this language if visitors have the post in
 * another one. A translation that says nothing about it does as the original in content/, and one that is a draft of its
 * own stays a draft, because it may not be finished.
 */
export function setDraft(files: ProjectFiles, { name, file }: Pick<Post, 'name' | 'file'>, isDraft: boolean): ProjectFiles {
  const original = `content/${name}`;
  if (isDraft) {
    return versionsOf(files, name).reduce((all, each) => {
      const own = readTable(files, each)?.draft;
      return putDraft(all, each, isOn(own) ? own : each === original || !hasFile(files, original) ? true : undefined);
    }, files);
  }
  const isElsewhere = publicIn(files, name).length > 0;
  const next = [...new Set(isElsewhere ? [file] : [original, file])].filter((each) => hasFile(files, each)).reduce((all, each) => putDraft(all, each), files);
  return publicIn(next, name).includes(file.slice(0, file.indexOf('/'))) ? next : putDraft(next, file, false);
}

export function setTags(files: ProjectFiles, { file, tags }: Post, change: (tags: string[]) => string[]): ProjectFiles {
  const next = change(tags);
  return setSettings(files, file, (data) => (next.length > 0 || !file.startsWith('content/') ? { ...data, tags: next } : { ...data, tags: undefined }));
}

/** All language versions of a post */
export const versionsOf = (files: ProjectFiles, name: string) => Object.keys(files.texts).filter((path) => /^content(_[\w-]+)?\//.test(path) && nameIn(path) === name);

export const removePost = (files: ProjectFiles, name: string) => withoutFiles(files, versionsOf(files, name));

/** The first of the wanted names that is free, also on disks that see no difference between capital and small letters */
export function freeName(names: string[], wanted: (number: number) => string): string {
  const taken = new Set(names.map((name) => name.toLowerCase()));
  for (let number = 1; ; number++) if (!taken.has(wanted(number).toLowerCase())) return wanted(number);
}

/** A name that no text has in any language, apart from one that is about to give its name away */
export const freeText = (files: ProjectFiles, wanted: (number: number) => string, own?: string) => freeName(Object.keys(files.texts).map(nameIn).filter((name) => name !== own), wanted);

/** A name for a post, such as "blog/hello.md". Files called readme or _index are notes and no posts. */
export function newPostName(files: ProjectFiles, folder: string, typed: string, ending = '.md', own?: string): string {
  const slug = toSlug(typed) || 'post';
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
    return title ? setSettings(copy, target, (data) => ({ ...data, title: titleOf(title, path.slice(0, path.indexOf('/'))) })) : copy;
  }, files);
  return { files: setDraft(next, { name: free, file: `content/${free}` }, true), name: free };
}
