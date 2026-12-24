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
    '顺序', '“newest”最新的在前，“oldest”最早的在前，“file”按 .bib 文件里的顺序。留空就是最新的在前。')),
  group_by: z.enum(['year', 'type']).optional().meta(label(
    'Headings', '“year” puts each year under a heading of its own, “type” each kind of publication.',
    '分组', '“year”按年份分组，“type”按论文类型分组，每组有一个小标题。')),
  filters: z.array(z.enum(['search', 'year', 'type', 'keywords'])).optional().meta(label(
    'Search and filters', 'Any of search, year, type and keywords. The first three if left out, and none with [].',
    '搜索和筛选', '可以填 search（搜索）、year（年份）、type（类型）、keywords（关键词）。不写就是前三个，写 [] 就都不显示。')),
  numbering: z.enum(['up', 'down']).optional().meta(label(
    'Numbers', '“up” counts 1, 2, 3 and so on, “down” ends with 1. No numbers if left empty.',
    '编号', '“up”从 1 开始往上数，“down”倒着数到 1。留空就没有编号。')),
  previews: z.enum(['crop', 'square', 'whole', 'none']).optional().meta(label(
    'Preview images', '“crop” fills a wide frame, “square” a square one, “whole” shows all of the image, “none” hides it.',
    '预览图', '“crop”裁成横图，“square”裁成方图，“whole”完整显示，“none”不显示。')),
  max_authors: z.int().positive().optional().meta(label(
    'Authors at first', 'Longer author lists are cut after so many names. You are always shown, and a click opens the rest.',
    '先显示几位作者', '作者更多时只显示前几位，你自己始终会显示，点一下可以展开全部。')),
  short_venues: z.boolean().optional().meta(label(
    'Short venues', 'Shows venue_short from the .bib file in place of the full name, or a series such as KDD \'23.',
    '用会议或期刊简称', '用 .bib 文件里的 venue_short 代替全称，或用 KDD \'23 这样的 series。')),
};
