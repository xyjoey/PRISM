import { firstHeading, isOn, listPosts, readPostFile, tagsOf, toSlug } from '../../site/lib/postFiles.ts';
import { beside, getFile, nameIn, withFile, withoutFiles, type ProjectFiles } from './project.ts';
import { textOf, type Language } from './site.ts';
import { hasFile, readTable, writeTable, type Data } from './toml.ts';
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
}

const read = remembered(readPostFile, 3000);

/** The posts in a folder below content/, newest first. */
export function postsOf(files: ProjectFiles, folder: string, language: Language): Post[] {
  const posts = listPosts(Object.keys(files.texts), folder).map(({ name, slug }): Post => {
    const original = read(files.texts[`content/${name}`] ?? '');
    const own = `${language.folder}/${name}`;
    const file = hasFile(files, own) ? own : hasFile(files, `content/${name}`) ? `content/${name}` : Object.keys(files.texts).find((path) => path.endsWith(`/${name}`))!;
    const post = read(files.texts[file]);
    const settings = { ...(original.ok && original.settings), ...(post.ok && { title: undefined, ...post.settings }) };
    const title = textOf(settings.title) || (post.ok && firstHeading(post.body)?.text) || name.replace(/^.*\/(?=.)|\.md$/g, '');
    return { name, slug, file, title, date: textOf(settings.date).slice(0, 10) || (/(\d{4}-\d{2}-\d{2})-/.exec(name)?.[1] ?? ''), tags: tagsOf(settings.tags), isDraft: isOn(settings.draft) };
  });
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

/** Changes the settings at the top of a post, or of any other text. */
export const setSettings = (files: ProjectFiles, file: string, change: (data: Data) => Data) => writeTable(files, file, change(readTable(files, file) ?? {}));

/** Hides or publishes a post in all languages. A translation that says nothing about it does as the original in content/. */
export const setDraft = (files: ProjectFiles, { name }: Post, isDraft: boolean) =>
  versionsOf(files, name).reduce((all, file) => setSettings(all, file, ({ draft, ...rest }) => {
    const follows = draft === undefined && file !== `content/${name}` && hasFile(files, `content/${name}`);
    return isDraft && !follows ? { ...rest, draft: isOn(draft) ? draft : true } : rest;
  }), files);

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
    return setSettings(copy, target, (data) => ({ ...data, ...(title && { title: titleOf(title, path.slice(0, path.indexOf('/'))) }), draft: true }));
  }, files);
  return { files: next, name: free };
}
