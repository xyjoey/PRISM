import { z } from 'zod';
import type { ShownText } from '../model/blocks.ts';
import type { Origin } from '../../site/lib/origin.ts';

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

/** From the preview to the Builder. Code in the content can send messages as well, so only this form is accepted. */
export const fromFrame = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  /** A click on something that is edited: where it comes from, and the word or the lines */
  z.object({
    type: z.literal('pick'),
    origin: z.tuple([z.string()], z.union([z.string(), z.number()])),
    at: z.object({ line: z.number(), end: z.number(), word: z.string(), before: z.number(), signs: z.string(), inFront: z.boolean() }).partial(),
  }),
  /** A click on a link to another page, such as "/publications/", or to one in another language, such as "/zh/publications/" */
  z.object({ type: z.literal('go'), path: z.string() }),
  /** The keys that open the search were pressed in the page */
  z.object({ type: z.literal('search') }),
  z.object({ type: z.literal('theme'), theme: z.enum(['light', 'dark']) }),
]);
export type FromFrame = z.infer<typeof fromFrame>;
