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
}

export type SectionType = 'markdown' | 'publications' | 'list' | 'cards' | 'timeline' | 'gallery' | 'links' | 'embed';

/** What a section can say, whether it stands in [[sections]] or is the page itself. */
export interface SectionConfig {
    id?: string;
    type: SectionType;
    title?: string;
    description?: string;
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
}

/** A button for papers. It shows on each paper that has a BibTeX field of this name. */
export interface PaperButtonConfig {
    field: string;
    label?: string;
    icon?: string;
}

export interface BasePageConfig {
    type: 'about' | 'page' | 'publication' | 'card' | 'text';
    title: string;
    description?: string;
    sections?: SectionConfig[];
    buttons?: PaperButtonConfig[];
}

export interface PublicationPageConfig extends BasePageConfig {
    type: 'publication';
    source: string;
}
