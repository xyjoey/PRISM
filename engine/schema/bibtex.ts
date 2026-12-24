import { z } from 'zod';
import { label } from './fields.ts';

/** Entry types that PRISM tells apart. It lists all others as journal articles. */
export const entryTypes = [
  'article', 'inproceedings', 'conference', 'incollection', 'book',
  'phdthesis', 'mastersthesis', 'techreport', 'unpublished', 'misc',
] as const;

/** LaTeX commands that work in titles. In other fields only their text stays. */
export const textCommands = ['emph', 'textit', 'textbf', 'textsc', 'textsuperscript', 'textsubscript'] as const;

/** The fields of a BibTeX entry that PRISM reads. Others stay in the citation that visitors can copy. */
export const entrySchema = z.looseObject({
  title: z.string().meta(label(
    'Title', 'Allows \\textit{}, \\textbf{} and similar commands.',
    '标题', '可以用 \\textit{}、\\textbf{} 等命令。')),
  author: z.string().optional().meta(label(
    'Authors', 'Joined by “and”. Add * after corresponding authors and # after equal contributors.',
    '作者', '用 “and” 隔开。通讯作者后面加 *，共同一作后面加 #。')),
  year: z.string().optional().meta(label(
    'Year', 'Four digits.',
    '年份', '四位数字。')),
  month: z.string().optional().meta(label(
    'Month', 'Such as jun or 6. Sorts papers of the same year.',
    '月份', '例如 jun 或 6，用来给同一年的论文排序。')),
  journal: z.string().optional().meta(label(
    'Journal', 'Name of the journal.',
    '期刊', '期刊名称。')),
  booktitle: z.string().optional().meta(label(
    'Conference or book', 'Name of the proceedings or the book.',
    '会议或书名', '会议论文集或书的名称。')),
  volume: z.string().optional().meta(label('Volume', 'Volume of the journal.', '卷', '期刊的卷号。')),
  number: z.string().optional().meta(label('Issue', 'Issue of the journal.', '期', '期刊的期号。')),
  pages: z.string().optional().meta(label('Pages', 'Such as 12--34.', '页码', '例如 12--34。')),
  doi: z.string().optional().meta(label(
    'DOI', 'Such as 10.1000/182. Adds a DOI button.',
    'DOI', '例如 10.1000/182。填了会显示 DOI 按钮。')),
  url: z.string().optional().meta(label(
    'Web address', 'Only part of the citation that visitors can copy.',
    '网址', '只出现在访客可以复制的引用里。', 'link')),
  code: z.string().optional().meta(label(
    'Code', 'Address of the source code. Adds a Code button.',
    '代码', '源代码的网址。填了会显示代码按钮。', 'link')),
  abstract: z.string().optional().meta(label(
    'Abstract', 'Opens with a button.',
    '摘要', '点按钮后展开。', 'longtext')),
  description: z.string().optional().meta(label(
    'Summary', 'One or two sentences below the authors.',
    '一句话介绍', '显示在作者下面的一两句话。', 'longtext')),
  note: z.string().optional().meta(label(
    'Note', 'Shown when there is no summary.',
    '备注', '没有一句话介绍时显示。', 'longtext')),
  keywords: z.string().optional().meta(label(
    'Keywords', 'Separated by commas.',
    '关键词', '用逗号隔开。')),
  selected: z.string().optional().meta(label(
    'Show on the home page', 'true or false.',
    '显示在首页', '填 true 或 false。')),
  preview: z.string().optional().meta(label(
    'Preview image', 'File name of an image in public/papers/.',
    '预览图', 'public/papers/ 里的图片文件名。', 'image')),
  id: z.string().optional().meta(label(
    'Id', 'Stands in for a missing citation key.',
    '编号', '没有引用名时代替它。')),
}).meta(label('Paper', 'One entry of a BibTeX file.', '论文', 'BibTeX 文件里的一个条目。'));

export type EntryField = keyof typeof entrySchema.shape;
