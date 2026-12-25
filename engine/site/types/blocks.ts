// What pages carry: everything from the content files, ready to be drawn
import type { HasOrigin } from '@/lib/origin';
import type { Badge } from './badge';
import type { IconData } from './icon';
import type { MarkdownHtml } from './markdown';
import type { PaperListOptions } from './page';
import type { PostLayout, PostSummary } from './post';
import type { Publication } from './publication';

export interface LinkData extends HasOrigin {
  label: string;
  /** A web address, a path from the site root, "#name", "mailto:" or "tel:" */
  url: string;
  icon?: IconData;
}

export interface ItemData extends HasOrigin {
  title?: string;
  subtitle?: string;
  date?: string;
  place?: string;
  content?: MarkdownHtml;
  image?: string;
  icon?: IconData;
  link?: string;
  links: LinkData[];
  tags: string[];
  badges: Badge[];
  /** Of the row, if it is not what the columns say */
  width?: 'full' | 'half';
}

interface BlockHead extends HasOrigin {
  /** Name for links such as "/#news" */
  id?: string;
  title?: string;
  description?: MarkdownHtml;
  /** Two halves in a row stand side by side. */
  isHalf?: boolean;
}

export type ImageFit = 'cover' | 'contain';

/** What a component in custom/sections/ gets to draw. */
export interface OwnSectionData {
  /** The table "props" of the section, as it is written */
  props: Record<string, unknown>;
  /** From "content", or from the Markdown file in "source" */
  content?: MarkdownHtml;
  items: ItemData[];
  links: LinkData[];
}

export type BlockData = BlockHead &
  (
    | { type: 'markdown'; content: MarkdownHtml; text?: HasOrigin }
    /** "more" leads to the page with all papers. */
    | { type: 'publications'; view: 'short' | 'full'; publications: Publication[]; options: PaperListOptions; more?: string }
    | { type: 'list' | 'timeline'; items: ItemData[] }
    | { type: 'cards' | 'gallery'; items: ItemData[]; columns: number; imageFit: ImageFit }
    | { type: 'posts'; posts: PostSummary[]; layout: PostLayout; more: string }
    | { type: 'links'; links: LinkData[] }
    | { type: 'embed'; html: string }
    | ({ type: 'custom'; component: string } & OwnSectionData)
    /** For the owner, in place of a section that a preview cannot draw */
    | { type: 'notice'; text: string }
  );

export interface PageContent extends HasOrigin {
  /** Name of the page's file without .toml */
  id: string;
  title?: string;
  description?: MarkdownHtml;
  blocks: BlockData[];
}

/** A link under the photo. */
export interface ProfileLink extends Omit<LinkData, 'url'> {
  url?: string;
  /** Lines that show up when visitors point at the icon or click on it */
  detail?: string[];
  /** Heading of these lines, if it is not the label */
  heading?: string;
  /** Text of the button below these lines */
  action?: string;
}

export interface ProfileData {
  name: string;
  /** One or more lines, like the institution */
  title: MarkdownHtml[];
  institution: MarkdownHtml[];
  avatar?: string;
  /** The theme decides if the owner does not */
  avatarShape?: 'rounded' | 'circle' | 'square';
  /** 1 is the size that the theme gives it */
  avatarSize?: number;
  /** Which part of the photo stays in view, as in the CSS property object-position */
  avatarPosition?: string;
  avatarLink?: string;
  links: ProfileLink[];
  researchInterests: MarkdownHtml[];
  showLikes: boolean;
  /** Where its texts come from */
  author?: HasOrigin;
  interests?: HasOrigin;
}

export interface MenuItem {
  title: string;
  href: string;
  icon?: IconData;
  /** The page's name, on sites that show all pages below each other */
  page?: string;
}

export interface FooterData extends HasOrigin {
  text: MarkdownHtml[];
  links: LinkData[];
  /** What the owner wrote */
  lastUpdated?: string;
  /** The day on which the website was made, if the owner wrote nothing */
  madeOn?: string;
  /** Where its settings come from, if there are any */
  settings?: HasOrigin;
}
