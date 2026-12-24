// Finds and reads the posts of a blog. Runs in Node as it is, for the check, so it imports nothing from "@/".
import { readFrontMatter } from '../../edit/front-matter.ts';
import type { PostSettings } from '../types/post.ts';
import { withOriginal } from './translation.ts';

export interface PostFile {
  /** Path in a content folder, such as "blog/hello.md" */
  name: string;
  /** Address below the page of the blog, such as "hello" */
  slug: string;
  /** Another post that would have the same address, so this one has a number at the end */
  sameAs?: string;
}

export type PostText =
  | { ok: true; settings: PostSettings; body: string }
  /** The settings cannot be read, and this is the line to look at. */
  | { ok: false; line: number; mistake?: 'fence' | 'duplicate' | 'tab' };

/** Turns a name into a part of an address. Letters of all languages stay. */
export function toSlug(text: string): string {
  const words = text.normalize('NFC').toLowerCase().replace(/\+/g, 'plus').replace(/#/g, 'sharp');
  // A dot would make the address look like that of a file
  return words.replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
}

/** Folder with the posts of a page. The file in content/ names it for all languages. */
export const folderOf = (source: unknown, page: string) => (typeof source === 'string' && source ? source : page).replace(/^\/+|\/+$/g, '');

/** Tags, authors and papers can also be one text with commas. */
export const tagsOf = (value: unknown): string[] =>
  (Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、]/) : []).filter((tag) => typeof tag !== 'object').map((tag) => String(tag).trim()).filter(Boolean);

/** Whoever writes draft: "yes" does not want to publish the post either. */
export const isOn = (value: unknown) => value !== undefined && !/^(false|no|off|0|)$/i.test(String(value));

const isPost = (name: string) => name.endsWith('.md') && !/(^|\/)(_index|readme)\.md$/i.test(name);

/** The posts in content/<folder>/ and its translations. Files of the same name are one post in several languages. */
export function listPosts(files: string[], folder: string): PostFile[] {
  const names = files.flatMap((file) => {
    const [, language, name] = file.match(/^(content(?:_[\w-]+)?)\/(.+)$/) ?? [];
    return name?.startsWith(`${folder}/`) && isPost(name) ? [{ name, isDefault: language === 'content' }] : [];
  });
  // The default language comes first, so that its posts keep their address
  const sorted = names.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || (a.name < b.name ? -1 : 1));

  const taken = new Map<string, string>();
  return [...new Set(sorted.map(({ name }) => name))].map((name) => {
    const path = name.slice(folder.length + 1, -'.md'.length).replace(/\/index$/, '');
    // The pages of the list and of the tags are at /page/2 and /tags/music
    const wanted = path.split('/').map(toSlug).filter(Boolean).join('/').replace(/^(page|tags)\//, '$1-') || 'post';
    let slug = wanted;
    for (let number = 2; taken.has(slug); number++) slug = `${wanted}-${number}`;
    taken.set(slug, name);

    return { name, slug, ...(slug !== wanted && { sameAs: taken.get(wanted) }) };
  });
}

/** A first line that is meant as a setting, although it does not stand between lines of --- as "name: value". */
const LOST_SETTING = /^\s*(?:\+\+\+[^\S\n]*\n|(?:---[^\S\n]*\n\s*)?(?:title|date|updated|description|authors|tags|cover|links|papers|pinned|draft)\s*[:：=])/i;

/** YAML wants quotes around a title such as "Causal inference: a primer", but people leave them out. */
const quoteWords = (text: string) =>
  text.replace(/^---[^]*?\n---/, (settings) =>
    settings.replace(/^(title|description)[ \t]*:[ \t]+(?!["'|>])(\S.*?)[ \t\r]*$/gm, (_, field: string, words: string) => `${field}: ${JSON.stringify(words)}`));

/** A line such as "cover:" says nothing. */
function withoutEmpty(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((item) => item !== null).map(withoutEmpty);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== null).map(([key, item]) => [key, withoutEmpty(item)]));
}

/** The settings at the top of a post and the text below them. */
export function readPostFile(text: string): PostText {
  const source = text.replace(/^\s+(?=---)/, '');
  const linesAbove = text.slice(0, text.length - source.length).split('\n').length - 1;

  const asWritten = readFrontMatter(source);
  const post = asWritten.ok ? asWritten : readFrontMatter(quoteWords(source));
  if (!post.ok) {
    const [, found = 0] = post.detail?.match(/ at line (\d+)/) ?? [];
    const line = 1 + Number(found);
    // A quote or bracket that stays open comes to light at the end
    const mistake = /unique/.test(post.detail ?? '') ? 'duplicate' : /^tabs? /i.test(post.detail ?? '') ? 'tab' : undefined;
    return { ok: false, ...(mistake && { mistake }), line: linesAbove + (line > 1 && source.split('\n')[line - 1]?.startsWith('---') ? line - 1 : line) };
  }

  const [lost] = (Object.keys(post.data).length === 0 && source.match(LOST_SETTING)) || [];
  if (lost) return { ok: false, line: linesAbove + lost.trimEnd().split('\n').length, ...(!/^---[^]*?\n---/.test(source) && { mistake: 'fence' }) };
  return { ok: true, settings: withoutEmpty(post.data) as PostSettings, body: post.body };
}

/** A post in each content folder that has it. What a translation leaves out is as in content/, apart from the words. */
export function readPost(name: string, folders: string[], readFile: (path: string) => string | undefined): Array<PostText & { folder: string }> {
  const hasOriginal = readFile(`content/${name}`) !== undefined;
  const texts = folders.flatMap((folder) => {
    const text = readFile(`${folder}/${name}`);
    // An empty file is no translation yet
    if (text === undefined || (hasOriginal && folder !== 'content' && !text.trim())) return [];
    return [{ folder, ...readPostFile(text) }];
  });
  const original = texts.find(({ folder }) => folder === 'content');
  if (!original?.ok) return texts;

  const shared: PostSettings = { ...original.settings, title: undefined, description: undefined };
  return texts.map((text) => (text.ok && text !== original ? { ...text, settings: withOriginal(shared, text.settings) } : text));
}

/** The title of a post: its own, its first heading, that of the original, or else the name of its file. */
export function titleOf(name: string, ...posts: Array<PostText | undefined>): string {
  const titles = posts.flatMap((post) => (post?.ok ? [post.settings.title, firstHeading(post.body)?.text] : []));
  return String(titles.find(Boolean) ?? name.replace(/^.*\/(?=.)|\.md$/g, '').replace(/[-_]+/g, ' '));
}

/** The heading that a post starts with, if it stands in for the title. */
export function firstHeading(body: string): { text: string; end: number } | undefined {
  const found = body.match(/^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/);
  return found ? { text: found[1].replace(/[*`]/g, ''), end: found[0].length } : undefined;
}
