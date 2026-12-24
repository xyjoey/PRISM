import type { BadgeConfig } from './badge';
import type { PostLayout } from './post';

/** A link as people write it: in a card, in the footer, under the photo. */
export interface LinkConfig {
    label?: string;
    url: string;
    icon?: string;
}

/** One thing in a list. The kind of the section decides whether it becomes a card, a step of a timeline, a picture or a line. */
export interface ItemConfig {
    title?: string;
    subtitle?: string;
    date?: string;
    place?: string;
    content?: string;
    image?: string;
    icon?: string;
    link?: string;
    links?: LinkConfig[];
    tags?: string[];
    badges?: string[];
    width?: 'full' | 'half';
}

/** How a list of papers looks. Every option can be left out. */
export interface PaperListOptions {
    order?: 'newest' | 'oldest' | 'file';
    group_by?: 'year' | 'type';
    /** What visitors can search and choose. Search, year and type if left out. */
    filters?: Array<'search' | 'year' | 'type' | 'keywords'>;
    /** Counts upwards, or down to 1 for the last paper */
    numbering?: 'up' | 'down';
    previews?: 'crop' | 'square' | 'whole' | 'none';
    max_authors?: number;
    short_venues?: boolean;
}

export type SectionType = 'markdown' | 'publications' | 'list' | 'cards' | 'timeline' | 'gallery' | 'posts' | 'links' | 'embed' | 'custom';

/** What a section can say, whether it stands in [[sections]] or is the page itself. */
export interface SectionConfig extends PaperListOptions {
    id?: string;
    type: SectionType;
    title?: string;
    description?: string;
    width?: 'full' | 'half';
    /** A file in content/ that holds the text, the papers or the items */
    source?: string;
    content?: string;
    html?: string;
    items?: ItemConfig[];
    links?: LinkConfig[];
    limit?: number;
    columns?: number;
    image_fit?: 'cover' | 'contain';
    filter?: 'selected' | 'all';
    keywords?: string[];
    types?: string[];
    years?: number[];
    view?: 'short' | 'full';
    /** Only posts with this tag */
    tag?: string;
    /** How posts are shown */
    layout?: PostLayout;
    /** Name of a file in custom/sections/ without its ending */
    component?: string;
    /** Values for the component */
    props?: Record<string, unknown>;
}

/** A button for papers. It shows on each paper that has a BibTeX field of this name. */
export interface PaperButtonConfig {
    field: string;
    label?: string;
    icon?: string;
}

export interface BasePageConfig {
    type: 'about' | 'page' | 'publication' | 'card' | 'text' | 'blog';
    title: string;
    description?: string;
    sections?: SectionConfig[];
    buttons?: PaperButtonConfig[];
    badges?: BadgeConfig[];
}

export interface PublicationPageConfig extends BasePageConfig, PaperListOptions {
    type: 'publication';
    source: string;
    paper_pages?: boolean;
}
