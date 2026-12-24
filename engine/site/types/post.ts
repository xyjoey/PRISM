import type { HasOrigin } from '@/lib/origin';
import type { Badge } from './badge';
import type { LinkData } from './blocks';
import type { Heading, MarkdownHtml } from './markdown';
import type { LinkConfig } from './page';
import type { Publication } from './publication';

/** Settings at the top of a post. The names of tags and links can be written in several ways. */
export interface PostSettings {
  title?: string;
  date?: string;
  updated?: string;
  description?: string;
  /** The owner of the site if left out */
  authors?: string[];
  tags?: string[];
  cover?: string;
  badges?: string[];
  links?: LinkConfig[];
  /** Keys of the papers that the post is about */
  papers?: string[];
  pinned?: boolean;
  draft?: boolean;
}

/** One post below the other, one line for each below its year, or cards with their pictures. */
export type PostLayout = 'list' | 'years' | 'cards';

export interface BlogPageConfig {
  type: 'blog';
  /** The title of the menu entry if left empty */
  title?: string;
  description?: string;
  /** Folder with the posts */
  source?: string;
  layout?: PostLayout;
  per_page?: number;
}

export interface PlaceLink {
  title: string;
  href: string;
}

export interface PostLink extends PlaceLink {
  /** Only if the title has formulas or other formatting */
  titleHtml?: string;
}

/** A post in a list. */
export interface PostSummary extends PostLink, HasOrigin {
  /** Language of its title */
  locale: string;
  /** Language of its text. A translation can have only a title. */
  textLocale: string;
  /** Name of the language of the text, in the language of the visitor */
  language: string;
  date?: string;
  /** Only for lists that are ordered by it */
  year?: string;
  minutes: number;
  summary: MarkdownHtml;
  tags: PlaceLink[];
  badges: Badge[];
  cover?: string;
  pinned?: boolean;
  draft?: boolean;
}

export interface PostAuthor {
  name: string;
  homepage?: string;
}

/** Who the owner of the site is, for readers who come from elsewhere. */
export interface PostOwner {
  name: string;
  title?: MarkdownHtml;
  avatar?: string;
  avatarPosition?: string;
}

export interface PostData extends PostSummary {
  blog: PlaceLink;
  updated?: string;
  /** The summary, if the post has one of its own */
  lead?: MarkdownHtml;
  /** Only if the post names them */
  authors: PostAuthor[];
  /** Only if the owner is one of the authors */
  owner?: PostOwner;
  papers: Publication[];
  links: LinkData[];
  /** Not for one that is too small to be shown above the post */
  coverSize?: { width: number; height: number };
  newer?: PostLink;
  older?: PostLink;
}

/** The text of a post. Visitors who read another language see it too, if there is no translation. */
export interface PostContent extends MarkdownHtml {
  headings: Heading[];
}

export interface PostTag extends PlaceLink {
  /** Number of posts */
  count: number;
}

export interface PostListData extends HasOrigin {
  blog: PlaceLink;
  description?: MarkdownHtml;
  /** The list shows the posts with this tag only */
  tag?: PostTag;
  tags: PostTag[];
  posts: PostSummary[];
  layout: PostLayout;
  page: number;
  /** Address of each page of the list */
  pages: string[];
  feed: boolean;
  /** Address of the file that the search looks through, if there are enough posts for one */
  search?: string;
}

/** A post in that file. The browser gets it when somebody starts to search. */
export interface FoundPost extends PostLink {
  locale: string;
  date?: string;
  draft?: boolean;
  summary: string;
  /** Tags and headings */
  words: string;
}

/** A blog on the page that is shown at unknown addresses. */
export interface BlogHint extends PlaceLink {
  posts: PostLink[];
}
