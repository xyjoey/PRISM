import type { ShownText } from '../model/blocks.ts';
import type { Origin } from '../../site/lib/origin.ts';
import type { Place } from '../model/places.ts';

/** From the Builder to the preview */
export type ToFrame =
  | { type: 'page'; html: string; css?: string }
  /** The texts of the page, with the lines of their paragraphs. Another page has none until they are read. */
  | { type: 'texts'; texts?: ShownText[] }
  /** Where the files in public/ are, by address. The frame cannot open addresses made from data by the Builder, so it gets the data. */
  | { type: 'files'; files: Record<string, string | Blob> }
  /** The file that the search of the blog looks through */
  | { type: 'posts'; text: string }
  | { type: 'look'; theme: 'light' | 'dark' }
  /** Scrolls to the place that is being edited */
  | { type: 'reveal'; origin: Origin }
  /** Scrolls along with the cursor in a text */
  | { type: 'follow'; name: string; line: number; isTyping: boolean };

/** From the preview to the Builder */
export type FromFrame =
  | { type: 'ready' }
  /** A click on something that is edited: where it comes from, and the word or the line */
  | { type: 'pick'; origin: Origin; at: Pick<Place, 'line' | 'word' | 'before'> }
  /** A click on a link to another page, such as "/publications/", or to one in another language, such as "/zh/publications/" */
  | { type: 'go'; path: string }
  /** The keys that open the search were pressed in the page */
  | { type: 'search' }
  | { type: 'theme'; theme: 'light' | 'dark' };
