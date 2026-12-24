import { z } from 'zod';
import { label } from './fields.ts';

/** Entry types that PRISM tells apart. It lists all others as “Other”, or as journal articles if they name a journal. */
export const entryTypes = [
  'article', 'inproceedings', 'conference', 'proceedings', 'workshop', 'incollection', 'inbook', 'book', 'booklet', 'collection', 'mvbook',
  'phdthesis', 'mastersthesis', 'thesis', 'techreport', 'report', 'manual', 'unpublished', 'misc', 'online', 'patent', 'software', 'dataset',
] as const;

/** LaTeX commands that give text another look. */
export const textCommands = ['emph', 'textit', 'textsl', 'textbf', 'textsc', 'textsuperscript', 'textsubscript'] as const;

/** The fields of a BibTeX entry that PRISM reads. Others stay in the citation that visitors can copy. */
export const entrySchema = z.looseObject({
  title: z.string().meta(label(
    'Title', 'Allows \\textit{}, \\textbf{} and similar commands.',
    '标题', '支持 \\textit{}、\\textbf{} 等命令。')),
  subtitle: z.string().optional().meta(label(
    'Subtitle', 'Follows the title after a colon.',
    '副标题', '显示在标题之后，以冒号分隔。')),
  author: z.string().optional().meta(label(
    'Authors', 'Joined by “and”. Add * after corresponding authors and # after equal contributors.',
    '作者', '以 and 分隔。通讯作者后加 *，共同一作后加 #。')),
  editor: z.string().optional().meta(label(
    'Editors', 'Joined by “and”. Shown for books without authors.',
    '编者', '以 and 分隔。书籍无作者时显示。')),
  collaboration: z.string().optional().meta(label(
    'Collaboration', 'Such as ATLAS. Shown after the authors.',
    '合作组', '例如 ATLAS，显示在作者之后。')),
  year: z.string().optional().meta(label(
    'Year', 'Four digits.',
    '年份', '四位数字。')),
  month: z.string().optional().meta(label(
    'Month', 'Such as jun or 6. Sorts papers of the same year.',
    '月份', '例如 jun 或 6，用于同年论文的排序。')),
  date: z.string().optional().meta({ ...label(
    'Date', 'The BibLaTeX way to write year and month, such as 2025-06.',
    '日期', 'BibLaTeX 中的年月写法，例如 2025-06。', 'date'), movedTo: 'year' }),
  journal: z.string().optional().meta(label(
    'Journal', 'Name of the journal.',
    '期刊', '期刊名称。')),
  booktitle: z.string().optional().meta(label(
    'Conference or book', 'Name of the proceedings or the book.',
    '会议或书名', '会议论文集或书的名称。')),
  journaltitle: z.string().optional().meta({ ...label('Journal', 'The BibLaTeX name of “journal”.', '期刊', 'journal 在 BibLaTeX 中的名称。'), movedTo: 'journal' }),
  venue_short: z.string().optional().meta(label(
    'Short venue', 'Such as NeurIPS. Lists with short_venues = true show it in place of the full name.',
    '会议或期刊简称', '例如 NeurIPS。列表设置 short_venues = true 时代替全称。')),
  series: z.string().optional().meta(label(
    'Series', 'Shown on the page of the paper. A name with a year, such as KDD \'23, is the short venue if there is none.',
    '丛书', '显示在论文页面。带年份的名称，例如 KDD \'23，无简称时作为简称使用。')),
  publisher: z.string().optional().meta(label(
    'Publisher', 'Shown for books, and for others without a venue.',
    '出版社', '书籍或未填写期刊、会议时显示。')),
  school: z.string().optional().meta(label(
    'University', 'Where a thesis was written.',
    '学校', '学位授予单位。')),
  institution: z.string().optional().meta(label(
    'Institution', 'Who published a report.',
    '机构', '发布报告的机构。')),
  volume: z.string().optional().meta(label('Volume', 'Volume of the journal or series.', '卷', '期刊或丛书的卷号。')),
  number: z.string().optional().meta(label('Issue', 'Issue of the journal.', '期', '期刊的期号。')),
  pages: z.string().optional().meta(label('Pages', 'Such as 12--34.', '页码', '例如 12--34。')),
  doi: z.string().optional().meta(label(
    'DOI', 'Such as 10.1000/182. Adds a DOI button.',
    'DOI', '例如 10.1000/182。填写后显示 DOI 按钮。')),
  url: z.string().optional().meta(label(
    'Web address', 'Page of the paper. Adds a Paper button, unless another button leads there.',
    '网址', '论文网页。填写后显示论文按钮，其他按钮已指向该网址时除外。', 'link')),
  pdf: z.string().optional().meta(label(
    'PDF', 'Web address, or the name of a file in public/pdf/. Adds a PDF button.',
    'PDF', '网址或 public/pdf/ 中的文件名。填写后显示 PDF 按钮。', 'link')),
  pdfurl: z.string().optional().meta({ ...label('PDF', 'Another name of “pdf”.', 'PDF', 'pdf 的另一种写法。'), movedTo: 'pdf' }),
  arxiv: z.string().optional().meta(label(
    'arXiv', 'Such as 2501.01234. Adds an arXiv button.',
    'arXiv', '例如 2501.01234。填写后显示 arXiv 按钮。')),
  eprint: z.string().optional().meta(label(
    'Preprint number', 'Used as the arXiv number if the next field says arxiv.',
    '预印本编号', '预印本平台为 arxiv 时，作为 arXiv 编号使用。')),
  archiveprefix: z.string().optional().meta(label('Preprint server', 'Such as arxiv.', '预印本平台', '例如 arxiv。')),
  eprinttype: z.string().optional().meta({ ...label('Preprint server', 'The BibLaTeX name of “archiveprefix”.', '预印本平台', 'archiveprefix 在 BibLaTeX 中的名称。'), movedTo: 'archiveprefix' }),
  code: z.string().optional().meta(label(
    'Code', 'Address of the source code. Adds a Code button.',
    '代码', '源代码网址。填写后显示代码按钮。', 'link')),
  slides: z.string().optional().meta(label(
    'Slides', 'Web address, or the name of a file in public/slides/. Adds a Slides button.',
    '幻灯片', '网址或 public/slides/ 中的文件名。填写后显示幻灯片按钮。', 'link')),
  video: z.string().optional().meta(label(
    'Video', 'Web address, or the name of a file in public/video/. Adds a Video button.',
    '视频', '网址或 public/video/ 中的文件名。填写后显示视频按钮。', 'link')),
  badges: z.string().optional().meta(label(
    'Badges', 'Short labels such as Best Paper, CCF-A, separated by commas.',
    '徽章', '短标签，例如 Best Paper, CCF-A，以逗号分隔。')),
  status: z.string().optional().meta(label(
    'Status', 'accepted, under-review, submitted, in-preparation, draft or your own words. Left empty, the paper counts as published.',
    '状态', 'accepted、under-review、submitted、in-preparation、draft 或自定义文字。留空表示已发表。')),
  abstract: z.string().optional().meta(label(
    'Abstract', 'Opens with a button.',
    '摘要', '点击按钮后展开。', 'longtext')),
  description: z.string().optional().meta(label(
    'Summary', 'One or two sentences below the authors.',
    '一句话介绍', '一两句话，显示在作者下方。', 'longtext')),
  note: z.string().optional().meta(label(
    'Note', 'Shown when there is no summary, unless a program wrote it, such as “Publisher: Springer”.',
    '备注', '未填写一句话介绍时显示。软件自动生成的备注除外，例如“Publisher: Springer”。', 'longtext')),
  keywords: z.string().optional().meta(label(
    'Keywords', 'Separated by commas.',
    '关键词', '以逗号分隔。')),
  selected: z.string().optional().meta(label(
    'Show on the home page', 'true or false.',
    '显示在首页', 'true 或 false。')),
  preview: z.string().optional().meta(label(
    'Preview image', 'File name of an image in public/papers/, or a web address.',
    '预览图', 'public/papers/ 中的图片文件名或网址。', 'image')),
  id: z.string().optional().meta(label(
    'Id', 'Stands in for a missing citation key.',
    '编号', '无引用名时使用。')),
}).meta(label('Paper', 'One entry of a BibTeX file.', '论文', 'BibTeX 文件中的一个条目。'));

/** Fields that become buttons. */
export const linkFields = ['pdf', 'pdfurl', 'doi', 'url', 'arxiv', 'code', 'slides', 'video'] as const;

export type EntryField = keyof typeof entrySchema.shape;
