// Reads the posts of the blogs. The pages that show them are made in postPages.ts.
import type { BlogPageConfig, PostLayout, PostLink, PostSettings, PostSummary, PostTag } from '@/types/post';
import { resolveBadges } from './badges';
import { getConfig } from './config';
import { getPageConfig } from './content';
import { formatDate, readDate, type DateStyle } from './dates';
import { listFiles, readFile, remember } from './files';
import { languageName } from './i18n/config';
import { getI18n, languagesOf, mainLocale, originalOf } from './i18n/languages';
import { toImageAddress } from './links';
import { readExcerpt, readMarkdown, type Excerpt, type MarkdownText } from './markdown';
import { comesFrom } from './origin';
import { getBlogPages } from './pages';
import { firstHeading, folderOf, isOn, listPosts, readPost, tagsOf, titleOf, toSlug } from './postFiles';
import { warnOnce } from './warnOnce';

/** A post in one language. */
interface Version {
  /** Language of its text, which can be missing in a translation */
  locale: string;
  title: Excerpt;
  settings: PostSettings;
  text: MarkdownText;
  summary: Excerpt;
}

export interface Post {
  href: string;
  date?: string;
  versions: Record<string, Version>;
  /** What a visitor sees of it in a list, in each language of the site */
  summaries: Record<string, PostSummary>;
}

/** The first page of the blog in one language. */
interface List {
  title: string;
  description?: string;
  layout: PostLayout;
  perPage: number;
  tags: PostTag[];
  /** Pinned ones first */
  posts: Post[];
}

export interface Blog {
  /** Address, such as "/blog" */
  href: string;
  /** Newest first */
  posts: Post[];
  lists: Record<string, List>;
  /** Languages in which its page or a post is written */
  languages: string[];
}

let showDrafts = false;

/** The preview shows drafts, the finished website does not. */
export function setShowDrafts(show: boolean) {
  showDrafts = show;
}

/** A date that PRISM cannot read is shown as it is written. */
export const showDate = (value: unknown, locale: string, style?: DateStyle) => {
  const date = readDate(value);
  return date ? formatDate(date, locale, style) : value ? String(value) : undefined;
};

/** The versions of a post, by language. */
function readVersions(name: string, locales: string[], main: string): Record<string, Version> {
  const folders = ['content', ...locales.map((locale) => `content_${locale}`)];
  const texts = readPost(name, folders, readFile);
  const dateInName = name.match(/(?:^|\/)(\d{4}-\d{2}-\d{2})-/)?.[1];
  const original = texts.find(({ folder }) => folder === 'content');

  return Object.fromEntries(locales.flatMap((locale): Array<[string, Version]> => {
    const post = texts.find(({ folder }) => folder === `content_${locale}`) ?? (locale === main ? original : undefined);
    if (post?.ok === false) warnOnce(`${post.folder}/${name} is left out, because line ${post.line} cannot be read.`);
    if (!post?.ok || (isOn(post.settings.draft) && !showDrafts)) return [];

    const settings: PostSettings = { date: dateInName, ...post.settings };
    // Without a text of its own, a translation shows that of the original
    const [written, language] = !post.body.trim() && original?.ok ? [original, main] : [post, locale];
    const heading = firstHeading(written.body);
    // The page shows the title by itself
    const body = heading && heading.text === titleOf(name, written).replace(/[*`]/g, '') ? written.body.slice(heading.end) : written.body;
    const text = readMarkdown(body, { locale: language, anchors: true, isPost: true });
    const description = settings.description || written.settings.description;
    return [[locale, { locale: language, title: readExcerpt(titleOf(name, post, original)), settings: { ...settings, description }, text, summary: description ? readExcerpt(String(description)) : text.summary }]];
  }));
}

/** The language in which a visitor sees the post, and what it says there. */
export function versionFor(versions: Post['versions'], locale: string): [string, Version] {
  const best = versions[locale] ? locale : originalOf(Object.keys(versions));
  return [best, versions[best]];
}

function summarize(name: string, href: string, versions: Post['versions'], blog: string, locale: string): PostSummary {
  const [language, { locale: textLocale, title, settings, text, summary }] = versionFor(versions, locale);
  const tags = new Map(tagsOf(settings.tags).filter(toSlug).map((tag) => [toSlug(tag), tag]));

  return {
    title: title.text,
    ...(title.html.includes('<') && { titleHtml: title.html }),
    href,
    locale: language,
    textLocale,
    language: languageName(textLocale, locale) ?? getI18n().labels[textLocale],
    date: showDate(settings.date, locale),
    minutes: text.minutes,
    summary: { html: summary.html },
    tags: [...tags].map(([address, tag]) => ({ title: tag, href: `${blog}/tags/${address}` })),
    badges: resolveBadges(settings.badges, locale),
    cover: toImageAddress(settings.cover),
    ...(isOn(settings.pinned) && { pinned: true }),
    ...(isOn(settings.draft) && { draft: true }),
    ...comesFrom(name),
  };
}

/** The tags of all posts, those of posts in the language of the visitor first, then the most frequent ones. */
function countTags(posts: PostSummary[], locale: string): PostTag[] {
  const tags = new Map<string, PostTag & { isOwn: boolean }>();
  for (const post of posts) {
    for (const tag of post.tags) {
      const known = tags.get(tag.href) ?? { ...tag, count: 0, isOwn: false };
      tags.set(tag.href, { ...known, count: known.count + 1, isOwn: known.isOwn || post.locale === locale });
    }
  }
  return [...tags.values()].sort((a, b) => Number(b.isOwn) - Number(a.isOwn) || b.count - a.count).map(({ title, href, count }) => ({ title, href, count }));
}

export const layoutOf = (value: unknown): PostLayout => (value === 'years' || value === 'cards' ? value : 'list');

const loadBlog = (page: string) => remember(`blog ${page} ${showDrafts}`, () => readBlog(page));
export const loadBlogs = () => getBlogPages().map(loadBlog);

function readBlog(page: string): Blog {
  const { locales, defaultLocale } = getI18n();
  const main = mainLocale();
  const href = `/${page}`;

  const posts = listPosts(listFiles(), folderOf(getPageConfig<BlogPageConfig>(page)?.source, page)).flatMap(({ name, slug }): Post[] => {
    const versions = readVersions(name, locales, main);
    if (Object.keys(versions).length === 0) return [];

    const address = `${href}/${slug}`;
    const summaries = Object.fromEntries(locales.map((locale) => [locale, summarize(name, address, versions, href, locale)]));
    return [{ href: address, date: readDate(versionFor(versions, defaultLocale)[1].settings.date), versions, summaries }];
  });
  // Two posts of one day are in the order of the time that may stand behind it
  const timeOf = ({ date = '', versions }: Post) => `${date} ${Object.values(versions)[0].settings.date}`;
  posts.sort((a, b) => (timeOf(a) < timeOf(b) ? 1 : timeOf(a) > timeOf(b) ? -1 : 0));

  const lists = Object.fromEntries(locales.map((locale): [string, List] => {
    const { title, description, layout: wanted, per_page } = getPageConfig<BlogPageConfig>(page, locale)!;
    const menuEntry = getConfig(locale).navigation.find(({ type, target }) => type === 'page' && target === page);
    const layout = layoutOf(wanted);
    const isPinned = (post: Post) => post.summaries[locale].pinned;

    return [locale, {
      title: String(title || menuEntry?.title || page),
      description: description && String(description),
      layout,
      // The years are an overview of everything, so they are on one page, and no post leaves its year
      perPage: layout === 'years' ? Infinity : Number(per_page) >= 1 ? Math.floor(Number(per_page)) : 10,
      tags: countTags(posts.map((post) => post.summaries[locale]), locale),
      posts: layout === 'years' ? posts : [...posts.filter(isPinned), ...posts.filter((post) => !isPinned(post))],
    }];
  }));

  const languages = new Set([...languagesOf(() => [`${page}.toml`]), ...posts.flatMap(({ versions }) => Object.keys(versions))]);
  return { href, posts, lists, languages: locales.filter((locale) => languages.has(locale)) };
}

/** What a list shows of a post. Dates are shorter where there is a line for each post. */
export function forList({ date, versions, summaries }: Post, locale: string, style: DateStyle): PostSummary {
  const summary = summaries[locale];
  if (style === 'long') return summary;
  return { ...summary, date: showDate(versionFor(versions, locale)[1].settings.date, locale, style), ...(style === 'day' && { year: date?.slice(0, 4) }) };
}

export const linkTo = (post: Post, locale: string): PostLink => {
  const { title, titleHtml, href } = post.summaries[locale];
  return { title, ...(titleHtml && { titleHtml }), href };
};

export interface LatestPostsData {
  posts: PostSummary[];
  layout: PostLayout;
  /** Address of the blog */
  href: string;
}

interface LatestPostsOptions {
  page?: string;
  limit?: number;
  tag?: string;
  layout?: PostLayout;
  locale?: string;
}

const DATES: Record<PostLayout, DateStyle> = { list: 'short', years: 'day', cards: 'long' };

/** The newest posts of a blog, for a block on any page. Nothing if the site has no blog. */
export function loadLatestPosts({ page = getBlogPages()[0], limit = 3, tag, layout = 'list', locale = getI18n().defaultLocale }: LatestPostsOptions = {}): LatestPostsData | undefined {
  if (!page || !getBlogPages().includes(page)) return undefined;

  const { href, posts } = loadBlog(page);
  const wanted = tag ? posts.filter((post) => post.summaries[locale].tags.some(({ title }) => toSlug(title) === toSlug(tag))) : posts;
  return { posts: wanted.slice(0, limit).map((post) => forList(post, locale, DATES[layout])), layout, href };
}

/** Addresses of the posts about each paper, by its BibTeX key, the oldest first. */
export const postsAboutPapers = () => remember(`posts about papers ${showDrafts}`, () => {
  const posts = new Map<string, string[]>();
  for (const { href, versions } of loadBlogs().flatMap((blog) => blog.posts).reverse()) {
    const keys = new Set(Object.values(versions).flatMap(({ settings }) => tagsOf(settings.papers)));
    for (const key of keys) posts.set(key, [...(posts.get(key) ?? []), href]);
  }
  return posts;
});
