import type { HasOrigin } from '@/lib/origin';
import type { Badge } from './badge';
import type { IconData } from './icon';

export interface Author {
  name: string;
  isHighlighted?: boolean;
  isCorresponding?: boolean;
  isCoAuthor?: boolean;
  homepage?: string;
}

export type BibTeXInlineNode =
  | { type: 'text'; text: string }
  | {
    type: 'em' | 'strong' | 'smallCaps' | 'sup' | 'sub';
    children: BibTeXInlineNode[];
  };

/** A button of a paper, ready to be drawn. */
export interface PublicationLink {
  /** The BibTeX field that it comes from */
  field: string;
  label: string;
  /** A web address, or a path from the site root */
  url: string;
  icon?: IconData;
}

export interface Publication extends HasOrigin {
  /** The citation key. Different for each paper of a list. */
  id: string;
  /** Place in the .bib file, counted from 0 */
  position: number;
  title: string;
  titleNodes?: BibTeXInlineNode[];
  authors: Author[];
  /** The author list ends with "and others" */
  moreAuthors?: boolean;
  /** The book has no authors, so its editors are shown */
  areEditors?: boolean;
  /** Such as "ATLAS" */
  collaboration?: string;
  /** With an empty line between its paragraphs */
  abstract?: string;
  /** Those of each paragraph. Only there if the text has formulas or other formatting. */
  abstractNodes?: BibTeXInlineNode[][];
  journal?: string;
  conference?: string;
  /** University of a thesis, or institution of a report */
  institution?: string;
  publisher?: string;
  /** Such as "Lecture Notes in Computer Science" */
  series?: string;
  /** Abbreviated journal or conference */
  venueShort?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  year?: number;
  month?: number;
  day?: number;
  doi?: string;
  links: PublicationLink[];
  badges?: Badge[];
  keywords?: string[];
  type: PublicationType;
  /** A known status, or the author's own words */
  status: PublicationStatus | (string & {});
  bibtex?: string;
  selected?: boolean;
  /** Address of a picture */
  preview?: string;
  description?: string;
  descriptionNodes?: BibTeXInlineNode[];
  /** The paper has no description, so its note is shown */
  isNote?: boolean;
  /** Path of the paper's own page from the site root, if it has one */
  page?: string;
}

export type PublicationType =
  | 'journal'
  | 'conference'
  | 'workshop'
  | 'book-chapter'
  | 'book'
  | 'thesis'
  | 'preprint'
  | 'patent'
  | 'technical-report'
  | 'software'
  | 'dataset'
  | 'other';

export type PublicationStatus =
  | 'published'
  | 'accepted'
  | 'under-review'
  | 'submitted'
  | 'in-preparation'
  | 'draft';
