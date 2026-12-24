// Loads the posts of the blog, in all languages, with the pages that show them.
import type { BlogPageConfig, PlaceLink, PostContent, PostData, PostListData, PostSettings, PostSummary, PostTag } from '@/types/post';
import { resolveBadges } from './badges';
import { getConfig } from './config';
import { getPageConfig } from './content';
import { formatDate, readDate } from './dates';
import { listFiles, readFile, remember } from './files';
import { getRuntimeI18nConfig } from './i18n/config';
import { resolveLinks, toImageAddress } from './links';
import { readExcerpt, readMarkdown, renderMarkdown, type Excerpt, type MarkdownText } from './markdown';
import { getBlogPages } from './pages';
import { firstHeading, folderOf, isOn, listPosts, readPost, tagsOf, toSlug } from './postFiles';
import { siteAddress } from './siteAddress';
import { warnOnce } from './warnOnce';

const POSTS_PER_PAGE = 10;

/** A post in one language. */
interface Version {
  title: string;
  settings: PostSettings;
  text: MarkdownText;
  summary: Excerpt;
}

interface Post {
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
  tags: PostTag[];
  /** Pinned ones first */
  posts: PostSummary[];
}

interface Blog {
  /** Address, such as "/blog" */
  href: string;
  /** Newest first */
  posts: Post[];
  lists: Record<string, List>;
}

/** A page that has no file of its own in content/, with everything that generate() needs for it. */
export type PostPage = { path: string; meta: { title: string; description?: string; headline?: string; modified?: string } } & (
  | { view: 'post-list'; props: { dataByLocale: Record<string, PostListData>; defaultLocale: string } }
  | { view: 'post'; props: { dataByLocale: Record<string, PostData>; contentByLocale: Record<string, PostContent>; defaultLocale: string } }
);

export interface FeedItem {
  title: string;
  href: string;
  date?: string;
  summary: string;
  tags: string[];
}

let showDrafts = false;

/** The preview shows drafts, the finished website does not. */
export function setShowDrafts(show: boolean) {
  showDrafts = show;
}

const languages = () => getRuntimeI18nConfig(getConfig().i18n);

/** The language of content/ itself: the default one, unless that has a folder of its own. */
function mainLocale(): string {
  const { defaultLocale, locales } = languages();
  const hasFolder = (locale: string) => listFiles().some((file) => file.startsWith(`content_${locale}/`));

  return hasFolder(defaultLocale) ? locales.find((locale) => !hasFolder(locale)) ?? defaultLocale : defaultLocale;
}

/** A date that PRISM cannot read is shown as it is written. */
const showDate = (value: unknown, locale: string) => {
  const date = readDate(value);
  return date ? formatDate(date, locale) : value ? String(value) : undefined;
};

/** The versions of a post, by language. */
function readVersions(name: string, locales: string[], main: string): Record<string, Version> {
  const folders = ['content', ...locales.map((locale) => `content_${locale}`)];
  const texts = readPost(name, folders, readFile);
  const dateInName = name.match(/(?:^|\/)(\d{4}-\d{2}-\d{2})-/)?.[1];
  const original = texts.find(({ folder }) => folder === 'content');
  const titleInName = name.replace(/^.*\/(?=.)|\.md$/g, '').replace(/[-_]+/g, ' ');

  return Object.fromEntries(locales.flatMap((locale): Array<[string, Version]> => {
    const post = texts.find(({ folder }) => folder === `content_${locale}`) ?? (locale === main ? original : undefined);
    if (post?.ok === false) warnOnce(`${post.folder}/${name} is left out, because line ${post.line} cannot be read.`);
    if (!post?.ok || (isOn(post.settings.draft) && !showDrafts)) return [];

    const settings: PostSettings = { date: dateInName, ...post.settings };
    const heading = firstHeading(post.body);
    const title = String(settings.title || heading?.text || (original?.ok && original.settings.title) || titleInName);
    // The page shows the title by itself
    const text = readMarkdown(heading?.text === title ? post.body.slice(heading.end) : post.body, { locale, anchors: true });
    return [[locale, { title, settings, text, summary: settings.description ? readExcerpt(String(settings.description)) : text.summary }]];
  }));
}

/** The language in which a visitor sees the post, and what it says there. */
function versionFor(versions: Post['versions'], locale: string): [string, Version] {
  const best = [locale, languages().defaultLocale].find((candidate) => versions[candidate]) ?? Object.keys(versions)[0];
  return [best, versions[best]];
}

const loadBlog = (page: string) => remember(`blog ${page} ${showDrafts}`, () => drawBlog(page));

function drawBlog(page: string): Blog {
  const { locales, labels, defaultLocale } = languages();
  const main = mainLocale();
  const href = `/${page}`;

  const posts = listPosts(listFiles(), folderOf(getPageConfig<BlogPageConfig>(page)?.source, page)).flatMap(({ name, slug }): Post[] => {
    const versions = readVersions(name, locales, main);
    if (Object.keys(versions).length === 0) return [];

    const summaries = Object.fromEntries(locales.map((locale): [string, PostSummary] => {
      const [language, { title, settings, text, summary }] = versionFor(versions, locale);
      const tags = new Map(tagsOf(settings.tags).filter(toSlug).map((tag) => [toSlug(tag), tag]));
      return [locale, {
        title,
        href: `${href}/${slug}`,
        locale: language,
        language: labels[language],
        date: showDate(settings.date, locale),
        minutes: text.minutes,
        summary: { html: summary.html },
        tags: [...tags].map(([address, tag]) => ({ title: tag, href: `${href}/tags/${address}` })),
        badges: resolveBadges(settings.badges, locale),
        cover: toImageAddress(settings.cover),
        ...(isOn(settings.pinned) && { pinned: true }),
        ...(isOn(settings.draft) && { draft: true }),
      }];
    }));
    return [{ href: `${href}/${slug}`, date: readDate(versionFor(versions, defaultLocale)[1].settings.date), versions, summaries }];
  });
  // Two posts of one day are in the order of the time that may stand behind it
  const timeOf = ({ date = '', versions }: Post) => `${date} ${Object.values(versions)[0].settings.date}`;
  posts.sort((a, b) => (timeOf(a) < timeOf(b) ? 1 : timeOf(a) > timeOf(b) ? -1 : 0));

  const lists = Object.fromEntries(locales.map((locale): [string, List] => {
    const { title, description } = getPageConfig<BlogPageConfig>(page, locale)!;
    const menuEntry = getConfig(locale).navigation.find(({ type, target }) => type === 'page' && target === page);
    const summaries = posts.map((post) => post.summaries[locale]);
    const tags = new Map<string, PostTag>();
    for (const tag of summaries.flatMap((post) => post.tags)) tags.set(tag.href, { ...(tags.get(tag.href) ?? tag), count: (tags.get(tag.href)?.count ?? 0) + 1 });

    return [locale, {
      title: String(title || menuEntry?.title || page),
      description: description && String(description),
      tags: [...tags.values()].sort((a, b) => b.count - a.count),
      posts: [...summaries.filter(({ pinned }) => pinned), ...summaries.filter(({ pinned }) => !pinned)],
    }];
  }));

  return { href, posts, lists };
}

function postPages({ href, posts, lists }: Blog): PostPage[] {
  const { defaultLocale, locales } = languages();
  const neighbour = (post: Post | undefined, locale: string): PlaceLink | undefined => post && { title: post.summaries[locale].title, href: post.href };

  return posts.map((post, index) => {
    const [, { title, settings, summary }] = versionFor(post.versions, defaultLocale);

    return {
      path: `${post.href}/`,
      view: 'post',
      props: {
        dataByLocale: Object.fromEntries(locales.map((locale) => {
          const { settings } = versionFor(post.versions, locale)[1];
          return [locale, {
            ...post.summaries[locale],
            blog: { title: lists[locale].title, href },
            updated: showDate(settings.updated, locale),
            links: resolveLinks(settings.links),
            newer: neighbour(posts[index - 1], locale),
            older: neighbour(posts[index + 1], locale),
          }];
        })),
        contentByLocale: Object.fromEntries(Object.entries(post.versions).map(([locale, { text }]) =>
          [locale, { html: text.html, headings: text.headings.filter(({ level }) => level <= 3) }])),
        defaultLocale,
      },
      meta: { title: `${title} | ${getConfig().site.title}`, description: summary.text, headline: title, modified: readDate(settings.updated) ?? post.date },
    };
  });
}

/** The posts in one language, ten on each page, for the whole blog or for the tag at an address. */
function listPages({ href, lists }: Blog, tagHref?: string): PostPage[] {
  const { defaultLocale } = languages();
  const pages: Array<Record<string, PostListData>> = [];

  for (const [locale, { title, description, tags, posts: all }] of Object.entries(lists)) {
    const tag = tags.find((link) => link.href === tagHref);
    // A translation can have other tags
    if (tagHref && !tag) continue;
    const posts = tag ? all.filter((post) => post.tags.some((link) => link.href === tagHref)) : all;
    const addresses = Array.from({ length: Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE)) }, (_, index) => `${tagHref ?? href}${index ? `/page/${index + 1}` : ''}`);

    addresses.forEach((_, index) => {
      (pages[index] ??= {})[locale] = {
        blog: { title, href },
        description: description && !tag ? renderMarkdown(description, { locale }) : undefined,
        tag: tag?.title,
        tags,
        posts: posts.slice(index * POSTS_PER_PAGE, (index + 1) * POSTS_PER_PAGE),
        page: index + 1,
        pages: addresses,
        feed: siteAddress(getConfig().site.url) !== undefined,
      };
    });
  }

  const { description } = lists[defaultLocale];
  return pages.map((dataByLocale, index) => {
    const data = dataByLocale[defaultLocale] ?? Object.values(dataByLocale)[0];
    return {
      path: `${data.pages[index]}/`,
      view: 'post-list',
      props: { dataByLocale, defaultLocale },
      meta: { title: [data.tag, data.blog.title, getConfig().site.title].filter(Boolean).join(' | '), description: description && readExcerpt(description).text },
    };
  });
}

/** Lists, tags and single posts of all blogs, and the newest posts in the default language for RSS. */
export function loadPosts(): { pages: PostPage[]; feed: FeedItem[] } {
  const { defaultLocale } = languages();
  const blogs = getBlogPages().map(loadBlog);

  const pages = blogs.flatMap((blog) => {
    const tags = new Set(Object.values(blog.lists).flatMap((list) => list.tags.map((tag) => tag.href)));
    return [...listPages(blog), ...[...tags].flatMap((tag) => listPages(blog, tag)), ...postPages(blog)];
  });
  const feed = blogs.flatMap(({ posts }) => posts).map(({ href, date, versions, summaries }): FeedItem => {
    const { title, tags } = summaries[defaultLocale];
    return { title, href, date, summary: versionFor(versions, defaultLocale)[1].summary.text, tags: tags.map((tag) => tag.title) };
  });

  return { pages, feed: feed.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 30) };
}

export interface LatestPostsData {
  posts: PostSummary[];
  /** Address of the blog */
  href: string;
}

/** The newest posts of a blog, for a block on any page. Nothing if the site has no blog. */
export function loadLatestPosts({ page = getBlogPages()[0], limit = 3, tag, locale = languages().defaultLocale }: { page?: string; limit?: number; tag?: string; locale?: string } = {}): LatestPostsData | undefined {
  if (!page || !getBlogPages().includes(page)) return undefined;

  const { href, posts } = loadBlog(page);
  const summaries = posts.map((post) => post.summaries[locale]);
  const wanted = tag ? summaries.filter(({ tags }) => tags.some(({ title }) => toSlug(title) === toSlug(tag))) : summaries;
  return { posts: wanted.slice(0, limit), href };
}
