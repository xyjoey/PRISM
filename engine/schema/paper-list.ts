import { z } from 'zod';
import type { PublicationType } from '../site/types/publication.ts';
import { label } from './fields.ts';

/** Kinds of papers, as the filter of the list of papers names them. */
export const paperTypes = [
  'journal', 'conference', 'workshop', 'preprint', 'book', 'book-chapter', 'thesis', 'technical-report', 'patent', 'software', 'dataset', 'other',
] as const satisfies PublicationType[];

/** How a list of papers looks. Every option can be left out. */
export const paperListFields = {
  order: z.enum(['newest', 'oldest', 'file']).optional().meta(label(
    'Order', '“newest” or “oldest” first, or “file” for the order in the .bib file. The newest come first if left empty.',
    '顺序', 'newest 从新到旧，oldest 从旧到新，file 按 .bib 文件中的顺序。默认为 newest。')),
  group_by: z.enum(['year', 'type']).optional().meta(label(
    'Headings', '“year” puts each year under a heading of its own, “type” each kind of publication.',
    '分组', 'year 按年份分组，type 按论文类型分组，每组显示小标题。')),
  filters: z.array(z.enum(['search', 'year', 'type', 'keywords'])).optional().meta({
    ...label(
      'Search and filters', 'Any of search, year, type and keywords. The first three if left out, and none with [].',
      '搜索和筛选', '可选 search（搜索）、year（年份）、type（类型）、keywords（关键词）。默认为前三项，[] 表示全部不显示。'),
    usual: ['search', 'year', 'type'],
  }),
  numbering: z.enum(['up', 'down']).optional().meta(label(
    'Numbers', '“up” counts 1, 2, 3 and so on, “down” ends with 1. No numbers if left empty.',
    '编号', 'up 从 1 递增，down 递减至 1。留空时不编号。')),
  previews: z.enum(['crop', 'square', 'whole', 'none']).optional().meta(label(
    'Preview images', '“crop” fills a wide frame, “square” a square one, “whole” shows all of the image, “none” hides it.',
    '预览图', 'crop 裁剪为横图，square 裁剪为方图，whole 完整显示，none 不显示。')),
  max_authors: z.int().positive().optional().meta(label(
    'Authors at first', 'Longer author lists are cut after so many names, 30 if left out. You are always shown, and a click opens the rest.',
    '显示的作者数量', '仅显示前几位作者和网站主人，点击后展开全部。默认为 30。')),
  short_venues: z.boolean().optional().meta(label(
    'Short venues', 'Shows venue_short from the .bib file in place of the full name, or a series such as KDD \'23.',
    '使用会议或期刊简称', '以 .bib 文件中的 venue_short 或 series（例如 KDD \'23）代替全称。')),
};
