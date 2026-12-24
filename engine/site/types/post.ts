import type { Badge } from './badge';
import type { LinkData } from './blocks';
import type { Heading, MarkdownHtml } from './markdown';
import type { LinkConfig } from './page';

/** Settings at the top of a post. The names of tags and links can be written in several ways. */
export interface PostSettings {
  title?: string;
  date?: string;
  updated?: string;
  description?: string;
  tags?: string[];
  cover?: string;
  badges?: string[];
  links?: LinkConfig[];
  pinned?: boolean;
  draft?: boolean;
}

export interface BlogPageConfig {
  type: 'blog';
  /** The title of the menu entry if left empty */
  title?: string;
  description?: string;
  /** Folder with the posts */
  source?: string;
}

export interface PlaceLink {
  title: string;
  href: string;
}

/** A post in a list. */
export interface PostSummary extends PlaceLink {
  /** Language that it is written in */
  locale: string;
  /** Name of that language */
  language: string;
  date?: string;
  minutes: number;
  summary: MarkdownHtml;
  tags: PlaceLink[];
  badges: Badge[];
  cover?: string;
  pinned?: boolean;
  draft?: boolean;
}

export interface PostData extends PostSummary {
  blog: PlaceLink;
  updated?: string;
  links: LinkData[];
  newer?: PlaceLink;
  older?: PlaceLink;
}

/** The text of a post. Visitors who read another language see it too, if there is no translation. */
export interface PostContent extends MarkdownHtml {
  headings: Heading[];
}

export interface PostTag extends PlaceLink {
  /** Number of posts */
  count: number;
}

export interface PostListData {
  blog: PlaceLink;
  description?: MarkdownHtml;
  /** The list shows the posts with this tag only */
  tag?: string;
  tags: PostTag[];
  posts: PostSummary[];
  page: number;
  /** Address of each page of the list */
  pages: string[];
  feed: boolean;
}
