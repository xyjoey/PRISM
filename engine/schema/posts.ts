import { z } from 'zod';
import { badgeNames, label, links, printed } from './fields.ts';

/** How posts are shown, on the page of a blog and in a section with posts. A list shows more of them in a blog. */
export const postLayout = (list: string, zhList: string) => z.enum(['list', 'years', 'cards']).optional().meta(label(
  'Layout', `“list” shows ${list} of each post, “years” shows one line for each post below its year, “cards” shows cards with the pictures. “list” if left empty.`,
  '布局', `list 显示每篇文章的${zhList}，years 按年份分组、每篇一行，cards 以卡片显示封面。留空时为 list。`));

export const blogPageSchema = z.strictObject({
  type: z.literal('blog').meta(label(
    'Kind of page', 'Decides which other fields the page has.',
    '页面类型', '决定页面可用的字段。')),
  title: printed().optional().meta(label(
    'Title', 'Heading of the page and name in the browser tab. The name in the menu if left empty.',
    '标题', '页面标题，同时显示在浏览器标签页上。留空时使用菜单名称。', 'text')),
  description: z.string().optional().meta(label(
    'Description', 'Shown below the title. Markdown works here.',
    '简介', '显示在标题下方，支持 Markdown。', 'markdown')),
  source: z.string().optional().meta(label(
    'Folder', 'Folder in content/ with one .md file for each post. The name of the page if left empty.',
    '文件夹', 'content/ 中存放文章的文件夹，每篇文章对应一个 .md 文件。留空时使用页面名称。')),
  layout: postLayout('title, summary and tags', '标题、摘要和标签'),
  per_page: z.number().optional().meta(label(
    'Posts per page', 'The other posts are on further pages. 10 if left empty. The layout “years” shows all on one page.',
    '每页文章数', '其余文章显示在后续页面，留空时为 10。years 布局在一页中显示全部文章。')),
}).meta(label('Blog', 'Shows the posts of a folder, newest first, with tags.', '博客', '显示文件夹中的文章，按时间从新到旧排列，支持标签筛选。'));

/** The settings between two lines "---" at the top of a post. */
export const postSchema = z.strictObject({
  title: printed().optional().meta(label(
    'Title', 'Heading of the post.',
    '标题', '文章标题。', 'text')),
  date: printed().optional().meta(label(
    'Date', 'Puts the posts in order, such as 2025-11-18.',
    '日期', '用于排序，例如 2025-11-18。', 'date')),
  updated: printed().optional().meta(label(
    'Last change', 'Shown next to the date, if you changed the post later.',
    '更新日期', '文章修改后填写，显示在日期旁。', 'date')),
  description: printed().optional().meta(label(
    'Summary', 'One or two sentences for the list of posts, where bold text and formulas work. The first paragraph if left empty.',
    '摘要', '一两句话，显示在文章列表中，支持加粗和公式。留空时使用第一段。', 'markdown')),
  authors: z.array(printed()).optional().meta(label(
    'Authors', 'Only for posts by several people or by a guest. You are the author if left empty.',
    '作者', '仅用于合写文章或客座文章，留空时为网站作者。')),
  tags: z.array(printed()).optional().meta(label(
    'Tags', 'Each tag gets a page with all its posts.',
    '标签', '每个标签对应一个页面，列出相关文章。')),
  cover: z.string().optional().meta(label(
    'Picture', 'Shown above the post and in the list. Put it in public/ and write its path, such as /blog/picture.jpg.',
    '封面', '显示在文章顶部和列表中。填写 public/ 中的文件路径，例如 /blog/picture.jpg。', 'image')),
  badges: badgeNames,
  links: links('Links', 'Buttons below the title, such as code or slides.', '链接', '标题下方的按钮，例如代码或幻灯片。'),
  papers: z.array(z.string()).optional().meta(label(
    'Papers', 'Keys of the papers that the post is about, as in your .bib file. The post shows them, and each paper gets a button to the post.',
    '相关论文', '文章涉及的论文，填写 .bib 文件中的引用键。论文显示在文章中，论文列表中显示指向文章的按钮。')),
  pinned: z.boolean().optional().meta(label(
    'Keep at the top', 'Shows the post before all others.',
    '置顶', '将文章显示在最前。')),
  draft: z.boolean().optional().meta(label(
    'Draft', 'Only you see it, in the preview. The finished site leaves it out.',
    '草稿', '仅在预览中可见，不包含在发布的网站中。')),
}).meta(label('Post', 'One post of a blog.', '文章', '博客中的一篇文章。'));
