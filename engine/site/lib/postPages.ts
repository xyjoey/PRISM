// The pages of a blog: lists, tags and single posts, and what feed readers get.
import type { BlogHint, FoundPost, PostData, PostListData, PostOwner, PostTag } from '@/types/post';
import { loadPeople } from './collaborators';
import { getConfig } from './config';
import { readDate } from './dates';
import { listFiles, remember } from './files';
import { getLanguages } from './i18n/languages';
import { resolveLinks, toImageAddress } from './links';
import { readExcerpt, renderMarkdown } from './markdown';
import { hasFeed, type PageArticle, type SitePage } from './pageData';
import { DEFAULT_PAPERS } from './pages';
import { comesFrom, partOf } from './origin';
import { loadPapers } from './papers';
import { sizeOf } from './pictures';
import { tagsOf } from './postFiles';
import { forList, linkTo, loadBlogs, showDate, versionFor, type Blog, type Post } from './posts';
import { loadProfile } from './profile';
import { SITE_ROOT } from './siteRoot';
import { loadMessages } from './text';
import { versionOf } from './theme/customCss';

export interface FeedItem {
  title: string;
  href: string;
  date?: string;
  updated?: string;
  summary: string;
  authors: string[];
  tags: string[];
  image?: string;
  /** The text as HTML, for the newest posts */
  html?: string;
}

const FEED_LENGTH = 30;
const FULL_TEXTS = 10;
/** Fewer posts are quicker to read through. */
const MIN_FOR_SEARCH = 15;
/** A smaller picture is good enough for the list, but not above a post. */
const MIN_COVER_WIDTH = 480;

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, name) => String(values[name]));

/** Address of the first picture in a text. */
const firstPicture = (html: string) => html.match(new RegExp(`<img [^>]*?src="(${SITE_ROOT}(?!\\./)[^"]+|https?:[^"]+)"`))?.[1].replace(SITE_ROOT, '/');

function describeArticle(post: Post, locale: string): PageArticle {
  const { settings, text } = versionFor(post.versions, locale)[1];
  const { cover, tags } = post.summaries[locale];
  const names = tagsOf(settings.authors);

  return {
    published: post.date,
    authors: names.length > 0 ? names : [getConfig(locale).author.name],
    tags: tags.map(({ title }) => title),
    image: cover ?? firstPicture(text.html),
    hasCover: cover !== undefined,
  };
}

/** The papers of all .bib files by their BibTeX keys. If two files have the same key, the usual file counts. */
const papersByKey = (locale: string) => remember(`papers by key ${locale}`, () => {
  const sources = listFiles().flatMap((file) => file.match(/^content\/(.+\.bib)$/)?.[1] ?? []);
  sources.sort((a, b) => Number(a === DEFAULT_PAPERS) - Number(b === DEFAULT_PAPERS));
  return new Map(sources.flatMap((source) => loadPapers(source, locale)).map((paper) => [paper.id, paper]));
});

function postPages({ href, posts, lists }: Blog, locale: string): SitePage[] {
  const people = loadPeople(locale);
  const { name, title: [position], avatar, avatarPosition } = loadProfile(locale);
  const owner: PostOwner = { name, title: position, avatar, avatarPosition };

  return posts.map((post, index) => {
    const { title, settings, text, summary } = versionFor(post.versions, locale)[1];
    const summaryInList = post.summaries[locale];
    const { cover } = summaryInList;
    const size = cover && !cover.endsWith('.svg') ? sizeOf(cover) : undefined;
    const authors = tagsOf(settings.authors);

    const data: PostData = {
      ...summaryInList,
      blog: { title: lists[locale].title, href },
      updated: showDate(settings.updated, locale),
      lead: settings.description ? { html: summary.html } : undefined,
      authors: authors.map((author) => ({ name: author, homepage: people.homepageOf(author) })),
      owner: authors.length === 0 || authors.some(people.isOwner) ? owner : undefined,
      papers: tagsOf(settings.papers).flatMap((key) => papersByKey(locale).get(key) ?? []).map((paper) => ({
        ...paper,
        // The reader is there already
        links: paper.links.filter(({ url }) => url !== post.href),
        // Somebody who writes the post wants to choose other papers here, and not to change them
        from: undefined,
      })),
      links: resolveLinks(settings.links, partOf(summaryInList, 'links')),
      cover: size && size.width < MIN_COVER_WIDTH ? undefined : cover,
      coverSize: size,
      newer: posts[index - 1] && linkTo(posts[index - 1], locale),
      older: posts[index + 1] && linkTo(posts[index + 1], locale),
    };
    return {
      path: `${post.href}/`,
      view: 'post',
      props: { post: data, content: { html: text.html, headings: text.headings.filter(({ level }) => level <= 3).map(({ id, html, level }) => ({ id, html, level })) } },
      languages: Object.keys(post.versions),
      meta: { title: `${title.text} | ${getConfig(locale).site.title}`, description: summary.text || undefined, headline: title.text, modified: readDate(settings.updated) ?? post.date, article: describeArticle(post, locale) },
    };
  });
}

/** The posts with a tag. For a tag that only another language has, those with the one that takes its place, if there is one. */
function findTagged({ posts, lists }: Blog, locale: string, tagHref: string): { tag: PostTag; posts: Post[]; isOwn: boolean } {
  const { tags, posts: all } = lists[locale];
  const withTag = (href: string) => all.filter((post) => post.summaries[locale].tags.some((tag) => tag.href === href));
  const own = tags.find(({ href }) => href === tagHref);
  if (own) return { tag: own, posts: withTag(tagHref), isOwn: true };

  // Translations list their tags in the same order: [Physics, Notes] and [物理, 随笔]
  const counts = new Map<string, number>();
  let name = '';
  for (const { summaries } of posts) {
    for (const { tags: others } of Object.values(summaries)) {
      const place = others.findIndex(({ href }) => href === tagHref);
      if (place < 0) continue;
      name = others[place].title;
      const { tags: here } = summaries[locale];
      if (here.length === others.length) counts.set(here[place].href, (counts.get(here[place].href) ?? 0) + 1);
    }
  }
  const [match] = [...counts].sort(([, a], [, b]) => b - a)[0] ?? [];
  if (match) return { tag: tags.find(({ href }) => href === match)!, posts: withTag(match), isOwn: false };

  const tagged = all.filter(({ summaries }) => Object.values(summaries).some(({ tags: others }) => others.some(({ href }) => href === tagHref)));
  return { tag: { title: name, href: tagHref, count: tagged.length }, posts: tagged, isOwn: false };
}

const forSearch = (post: Post, locale: string): FoundPost => {
  const [language, { text, summary }] = versionFor(post.versions, locale);
  const { title, href, tags, draft } = post.summaries[locale];
  return {
    title,
    href,
    locale: language,
    date: showDate(post.date, locale, 'short'),
    draft,
    summary: summary.text,
    words: [...tags.map((tag) => tag.title), ...text.headings.map((heading) => heading.text)].join(' \n '),
  };
};

/** The file that the search of a long blog looks through. Its address changes with it, so that nobody searches in an old one. */
const loadSearch = ({ href, posts, lists }: Blog, locale: string) => remember(`search ${href} ${locale}`, () => {
  if (posts.length < MIN_FOR_SEARCH) return undefined;
  const { folder } = getLanguages().find((language) => language.locale === locale)!;
  const file = `${folder}${href.slice(1)}/search.json`;
  const found = lists[locale].posts.map((post) => forSearch(post, locale));
  return { file, posts: found, address: `/${file}?v=${versionOf(JSON.stringify(found))}` };
});

/** The posts of the whole blog or those with the tag at an address, some on each page. */
function listPages(blog: Blog, locale: string, tagHref?: string): SitePage[] {
  const views = Object.fromEntries(Object.entries(blog.lists).map(([language, { perPage, posts }]) => {
    const found = tagHref ? findTagged(blog, language, tagHref) : { tag: undefined, posts, isOwn: true };
    const pages = Math.max(1, Math.ceil(found.posts.length / perPage));
    // A tag that takes the place of this one has its further pages at its own address
    return [language, { ...found, pages, pagesHere: found.tag?.href === tagHref ? pages : 1 }];
  }));
  const { title, description, layout, perPage, tags } = blog.lists[locale];
  const { tag, posts, pages: count } = views[locale];
  const { blog: messages } = loadMessages(locale);
  const shown = posts.map((post) => forList(post, locale, layout === 'years' ? 'day' : 'long'));
  const addresses = (href: string, pages: number) => Array.from({ length: pages }, (_, index) => `${href}${index ? `/page/${index + 1}` : ''}`);

  return addresses(tagHref ?? blog.href, Math.max(...Object.values(views).map(({ pagesHere }) => pagesHere))).map((address, index) => {
    // Another language can have more posts with the tag
    const page = Math.min(index, count - 1);
    const languages = Object.keys(views).filter((language) => index < views[language].pagesHere);
    const written = languages.filter((language) => views[language].isOwn && blog.languages.includes(language));
    const props: PostListData = {
      ...comesFrom(`${blog.href.slice(1)}.toml`),
      blog: { title, href: blog.href },
      description: description ? renderMarkdown(description, { locale }) : undefined,
      tag,
      tags,
      posts: shown.slice(page * perPage || 0, (page + 1) * perPage),
      layout,
      page: page + 1,
      pages: addresses(tag?.href ?? blog.href, count),
      feed: hasFeed(),
      search: loadSearch(blog, locale)?.address,
    };
    const name = page > 0 ? `${title} · ${fill(messages.pageOf, { page: page + 1, pages: count })}` : title;

    return {
      path: `${address}/`,
      view: 'post-list',
      props,
      languages: written.length > 0 ? written : languages,
      meta: {
        title: [tag?.title, name, getConfig(locale).site.title].filter(Boolean).join(' | '),
        description: tag ? fill(messages.aboutTag, { tag: tag.title }) : description && readExcerpt(description).text,
        headline: tag ? `${tag.title} · ${name}` : name,
        // A page with one post says nothing that the post does not say better
        unlisted: tag && posts.length < 2,
      },
    };
  });
}

/** Lists, tags and single posts of all blogs for the visitors of one language, the newest posts for RSS, and what the search looks through. */
export function loadPosts(locale: string): { pages: SitePage[]; feed: FeedItem[]; searches: Array<{ file: string; posts: FoundPost[] }> } {
  const blogs = loadBlogs();

  const pages = blogs.flatMap((blog) => {
    const tags = new Set(Object.values(blog.lists).flatMap((list) => list.tags.map((tag) => tag.href)));
    return [...listPages(blog, locale), ...[...tags].flatMap((tag) => listPages(blog, locale, tag)), ...postPages(blog, locale)];
  });
  const newest = blogs.flatMap(({ posts }) => posts).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, FEED_LENGTH);
  const feed = newest.map((post, index): FeedItem => {
    const { settings, summary, text } = versionFor(post.versions, locale)[1];
    const { authors, tags } = describeArticle(post, locale);
    return {
      title: post.summaries[locale].title,
      href: post.href,
      date: post.date,
      updated: readDate(settings.updated),
      summary: summary.text,
      authors,
      tags,
      image: toImageAddress(settings.cover),
      html: index < FULL_TEXTS ? text.html : undefined,
    };
  });

  return { pages, feed, searches: blogs.flatMap((blog) => loadSearch(blog, locale) ?? []) };
}

/** The newest posts of each blog, for readers of a link to a post that is gone. */
export const loadBlogHints = (locale: string): BlogHint[] =>
  loadBlogs().filter(({ posts }) => posts.length > 0).map(({ href, lists, posts }) => ({ title: lists[locale].title, href, posts: posts.slice(0, 3).map((post) => linkTo(post, locale)) }));
