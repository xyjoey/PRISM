// What pages carry: everything from the content files, ready to be drawn
import type { Badge } from './badge';
import type { IconData } from './icon';
import type { PaperListOptions } from './page';
import type { Publication } from './publication';

/** Markdown as people write it, for <MarkdownText> and <InlineMarkdown> */
export type MarkdownSource = string;

export interface LinkData {
  label: string;
  /** A web address, a path from the site root, "#name", "mailto:" or "tel:" */
  url: string;
  icon?: IconData;
}

export interface ItemData {
  title?: string;
  subtitle?: string;
  date?: string;
  place?: string;
  content?: MarkdownSource;
  image?: string;
  icon?: IconData;
  link?: string;
  links: LinkData[];
  tags: string[];
  badges: Badge[];
}

interface BlockHead {
  /** Name for links such as "/#news" */
  id?: string;
  title?: string;
  description?: MarkdownSource;
}

export type ImageFit = 'cover' | 'contain';

export type BlockData = BlockHead &
  (
    | { type: 'markdown'; content: MarkdownSource }
    /** "more" leads to the page with all papers. */
    | { type: 'publications'; view: 'short' | 'full'; publications: Publication[]; options: PaperListOptions; more?: string }
    | { type: 'list' | 'timeline'; items: ItemData[] }
    | { type: 'cards' | 'gallery'; items: ItemData[]; columns: number; imageFit: ImageFit }
    | { type: 'links'; links: LinkData[] }
    | { type: 'embed'; html: string }
  );

export interface PageContent {
  /** Name of the page's file without .toml */
  id: string;
  title?: string;
  description?: MarkdownSource;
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
  title: MarkdownSource;
  institution: MarkdownSource;
  avatar?: string;
  avatarShape: 'rounded' | 'circle' | 'square';
  /** Which part of the photo stays in view, as in the CSS property object-position */
  avatarPosition?: string;
  avatarLink?: string;
  links: ProfileLink[];
  researchInterests: MarkdownSource[];
  showLikes: boolean;
}

export interface MenuItem {
  title: string;
  href: string;
  icon?: IconData;
  /** The page's name, on sites that show all pages below each other */
  page?: string;
}

export interface FooterData {
  text?: MarkdownSource;
  links: LinkData[];
  lastUpdated?: string;
  showPrism: boolean;
}
