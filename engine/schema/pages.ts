import { z } from 'zod';
import { badgeNames, badges, label, linkFields, links, printed } from './fields.ts';
import { paperListFields, paperTypes } from './paper-list.ts';
import { blogPageSchema, postLayout } from './posts.ts';

export const sectionTypes = ['markdown', 'publications', 'list', 'cards', 'timeline', 'gallery', 'posts', 'links', 'embed', 'custom'] as const;
export type SectionType = (typeof sectionTypes)[number];

/** A field that only some kinds of sections use. */
const only = <Schema extends z.ZodType>(types: SectionType[], schema: Schema) => schema.meta({ ...schema.meta()!, onlyFor: types });

const title = printed().optional().meta(label(
  'Title', 'Heading of the page and name in the browser tab. Without one, the tab shows the name in the menu.',
  '标题', '页面标题，同时显示在浏览器标签页上。留空时标签页显示菜单名称。', 'text'));

const pageType = <Type extends string>(type: Type) => z.literal(type).meta(label(
  'Kind of page', 'Decides which other fields the page has.',
  '页面类型', '决定页面可用的字段。'));

const description = z.string().optional().meta(label(
  'Description', 'Shown below the title. Markdown works here.',
  '简介', '显示在标题下方，支持 Markdown。', 'markdown'));

const itemWidth = z.enum(['full', 'half']).optional().meta(label(
  'Width', '“full” takes the whole row, “half” leaves room for another one beside it. Without it, the columns decide. On phones everything is full.',
  '宽度', 'full 占满一行；half 占半行，可与另一项并排。未填写时由列数决定。手机上均为整行。'));

const itemFields = {
  title: printed().optional().meta(label(
    'Title', 'Plain text, such as the name of an award, a project or a position.',
    '标题', '纯文字，例如奖项、项目或职位的名称。', 'text')),
  subtitle: printed().optional().meta(label(
    'Subtitle', 'Such as the organisation or your role.',
    '副标题', '例如机构或担任的角色。', 'text')),
  date: printed().optional().meta(label(
    'Date', 'Any form works, such as 2025, 2025-11 or 2021 – Present.',
    '时间', '格式不限，例如 2025、2025-11 或 2021 – 至今。', 'date')),
  place: printed().optional().meta(label(
    'Place', 'Such as a city.',
    '地点', '例如城市。', 'text')),
  content: printed().optional().meta(label(
    'Text', 'Markdown works here, for example [text](https://example.com) for a link.',
    '内容', '支持 Markdown，例如链接：[文字](https://example.com)。', 'markdown')),
  width: only(['cards', 'gallery'], itemWidth),
  image: only(['cards', 'timeline', 'gallery', 'custom'], z.string().optional().meta(label(
    'Picture', 'Put it in public/ and write its path, such as /projects/robot.jpg.',
    '图片', '填写 public/ 中的文件路径，例如 /projects/robot.jpg。', 'image'))),
  icon: only(['cards', 'timeline', 'custom'], linkFields.icon),
  link: z.string().optional().meta(label(
    'Link', 'Where the title and the picture lead to: a web address, a page such as /cv, or a file such as /slides.pdf.',
    '链接', '点击标题或图片时打开的地址：网址、站内页面（例如 /cv）或文件（例如 /slides.pdf）。', 'link')),
  links: only(['list', 'cards', 'timeline', 'custom'], links('Buttons', 'Links at the bottom, such as Code or Website.', '按钮', '显示在底部的链接，例如代码或网站。')),
  tags: only(['list', 'cards', 'timeline', 'custom'], z.array(printed()).optional().meta(label(
    'Tags', 'Short words at the bottom.',
    '标签', '显示在底部的短标签。'))),
  badges: only(['list', 'cards', 'timeline', 'custom'], badgeNames),
};
const items = z.array(z.strictObject(itemFields)).optional().meta(label('Items', 'Shown in this order.', '条目', '按此顺序显示。'));

const columns = z.number().optional().meta(label(
  'Columns', '1, 2 or 3 next to each other. Phones show fewer.',
  '列数', '每行显示 1、2 或 3 个，手机上自动减少。'));
const image_fit = z.enum(['cover', 'contain']).optional().meta(label(
  'Pictures', '“cover” fills the frame and cuts off the edges, “contain” shows the whole picture, which is good for logos.',
  '图片显示方式', 'cover 填满画框并裁剪边缘；contain 显示完整图片，适合标志。'));

/** Which papers a list shows. */
const paperFilters = {
  filter: z.enum(['selected', 'all']).optional().meta(label(
    'Which papers', '“selected” shows only papers with selected = {true} in the .bib file.',
    '论文范围', 'selected 仅显示 .bib 文件中标记了 selected = {true} 的论文。')),
  keywords: z.array(printed()).optional().meta(label(
    'Only with these keywords', 'Papers that have one of them in their keywords field.',
    '按关键词筛选', '仅显示 keywords 字段包含任一关键词的论文。')),
  types: z.array(z.enum(paperTypes)).optional().meta(label(
    'Only these kinds', 'Such as journal, conference, preprint or thesis.',
    '按类型筛选', '例如 journal（期刊）、conference（会议）、preprint（预印本）或 thesis（学位论文）。')),
  years: z.array(z.number()).optional().meta(label(
    'Only these years', 'Such as 2024 and 2025.',
    '按年份筛选', '例如 2024 和 2025。')),
};

const sectionListFields = Object.fromEntries(
  Object.entries(paperListFields).map(([name, field]) => [name, only(['publications'], field)]),
) as typeof paperListFields;

const withItems: SectionType[] = ['list', 'cards', 'timeline', 'gallery', 'custom'];

const sections = z.array(z.strictObject({
  id: printed().optional().meta(label(
    'Name', 'A short name that no other section has. Links reach the section with it: /#news on the home page, /cv#news on another one.',
    '名称', '唯一的短名称，用于链接到此区块：首页为 /#news，其他页面为 /cv#news。', 'text')),
  type: z.enum(sectionTypes).meta(label(
    'Kind of section', '“markdown” for text, “publications” for papers, “list” for news, “cards” for projects, “timeline” for education and positions, “gallery” for pictures, “posts” for the newest posts of your blog, “links” for buttons, “embed” for a map, a video or other HTML, “custom” for a component that you have written yourself.',
    '区块类型', 'markdown 文字，publications 论文，list 动态，cards 卡片，timeline 教育和工作经历，gallery 图片，posts 博客最新文章，links 按钮，embed 地图、视频等 HTML，custom 自定义组件。')),
  title: printed().optional().meta(label(
    'Heading', 'Shown above the section. Without it, the section has no heading.',
    '标题', '显示在区块上方，留空时无标题。', 'text')),
  description,
  width: z.enum(['full', 'half']).optional().meta(label(
    'Width', 'Two sections with “half” in a row stand side by side. On phones everything is full.',
    '宽度', '相邻的两个 half（半宽）区块并排显示。手机上均为整行。')),
  source: only(['markdown', 'publications', 'posts', 'embed', ...withItems], z.string().optional().meta(label(
    'File', 'A file with the content of the section, such as bio.md, publications.bib or news.toml. It can also be the file of another page, such as awards.toml.',
    '文件', '存放区块内容的文件，例如 bio.md、publications.bib、news.toml，或其他页面的文件，例如 awards.toml。', 'file'))),
  content: only(['markdown', 'custom'], z.string().optional().meta(label(
    'Text', 'The text itself, if you do not want a file for it. Markdown works here.',
    '文字', '直接填写内容，无需单独的文件。支持 Markdown。', 'markdown'))),
  html: only(['embed'], z.string().optional().meta(label(
    'HTML', 'Code that another website gives you, for example for a map or a video.',
    'HTML', '其他网站提供的代码，例如地图或视频的嵌入代码。', 'html'))),
  items: only(withItems, items),
  links: only(['links', 'custom'], links('Links', 'A row of buttons.', '链接', '一排按钮。')),
  limit: only(['publications', 'posts', ...withItems], z.number().optional().meta(label(
    'How many', 'Shows only the first ones. Without it, a short list of papers shows 5, posts show 3 and everything else shows all.',
    '显示数量', '仅显示前几项。未填写时，简短论文列表显示 5 篇，博客文章显示 3 篇，其他内容全部显示。'))),
  view: only(['publications'], z.enum(['short', 'full']).optional().meta(label(
    'Size of the list', '“short” shows titles and authors, “full” adds pictures, buttons, search and filters.',
    '列表样式', 'short 仅显示标题和作者，full 包含图片、按钮、搜索和筛选。'))),
  filter: only(['publications'], paperFilters.filter),
  keywords: only(['publications'], paperFilters.keywords),
  types: only(['publications'], paperFilters.types),
  years: only(['publications'], paperFilters.years),
  ...sectionListFields,
  tag: only(['posts'], printed().optional().meta(label(
    'Only with this tag', 'Shows only posts that have this tag.',
    '按标签筛选', '仅显示包含此标签的文章。', 'text'))),
  layout: only(['posts'], postLayout('the title and one line of the summary', '标题和一行摘要')),
  columns: only(['cards', 'gallery'], columns),
  image_fit: only(['cards', 'gallery'], image_fit),
  component: only(['custom'], z.string().optional().meta(label(
    'Component', 'Name of the file in custom/sections/ without its ending, such as Map for custom/sections/Map.tsx.',
    '组件', 'custom/sections/ 中的文件名，不含后缀，例如 custom/sections/Map.tsx 填写 Map。', 'text'))),
  props: only(['custom'], z.record(z.string(), z.unknown()).optional().meta(label(
    'Values', 'Settings for the component, with any names, such as zoom = 4 below a line [sections.props].',
    '参数', '传递给组件的设置，名称不限，例如在 [sections.props] 下方填写 zoom = 4。'))),
})).optional().meta(label('Sections', 'Parts of the page, in this order.', '区块', '页面的各个部分，按此顺序显示。'));

/** They work for all papers of the site, whichever page they stand on. */
const buttons = z.array(z.strictObject({
  field: printed().meta(label(
    'BibTeX field', 'One word, such as poster. A paper with this field shows the button. The name of a built-in button, such as pdf, changes that one.',
    'BibTeX 字段', '一个单词，例如 poster。包含此字段的论文会显示按钮。填写 pdf 等内置按钮的名称可修改该按钮。', 'text')),
  label: printed().optional().meta(label(
    'Text', 'Shown on the button. The name of the field if left empty.',
    '文字', '显示在按钮上，留空时使用字段名。', 'text')),
  icon: linkFields.icon,
})).optional().meta(label('Buttons', 'Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video.', '按钮', '自定义论文按钮，补充内置的 PDF、DOI、论文、arXiv、代码、幻灯片和视频。'));

/**
 * A section shows its own text or entries, or else its file. Of the two fields for it, this is the one that means nothing:
 * "source", or the field that the file stands for.
 */
export function unusedContent({ type, source, ...own }: Record<string, unknown>): string | undefined {
  const field = type === 'embed' ? 'html' : type === 'markdown' || (type === 'custom' && !String(source).endsWith('.toml')) ? 'content' : withItems.includes(type as SectionType) ? 'items' : undefined;
  if (!source || !field) return undefined;
  const value = own[field];
  return (typeof value === 'string' ? value.trim() : Array.isArray(value) && value.length > 0) ? 'source' : field;
}

export const aboutSchema = z.strictObject({
  type: pageType('about').optional(),
  title: printed().optional().meta(label(
    'Title', 'For your own reference. Visitors see the menu text and the site title.',
    '标题', '仅供自己识别，访客看到的是菜单文字和网站标题。', 'text')),
  description: printed().optional().meta({ ...label(
    'Description', 'The home page uses the site description.',
    '简介', '首页使用网站简介。', 'longtext'), movedTo: 'content/config.toml' }),
  profile: z.strictObject({
    research_interests: z.array(printed()).optional().meta(label(
      'Research interests', 'A short list under your photo. Links such as [text](https://example.com) work here.',
      '研究兴趣', '显示在头像下方的列表。支持链接：[文字](https://example.com)。')),
  }).optional().meta(label('Profile', 'More about you, below your photo.', '个人简况', '显示在头像下方的更多信息。')),
  sections,
  buttons,
}).meta(label('Home page', 'about.toml', '首页', 'about.toml'));

const moreSections = sections.meta(label('More sections', 'Shown below the rest of the page, in this order.', '更多区块', '显示在页面其他内容下方，按此顺序排列。'));

export const sectionsPageSchema = z.strictObject({
  type: pageType('page').optional(),
  title,
  description,
  sections,
  buttons,
}).meta(label('Page with sections', 'Text, papers, cards, pictures and more, in any order.', '区块页面', '文字、论文、卡片、图片等，顺序不限。'));

export const publicationPageSchema = z.strictObject({
  type: pageType('publication'),
  title,
  description,
  source: z.string().meta(label(
    'BibTeX file', 'File with your papers, such as publications.bib.',
    'BibTeX 文件', '存放论文的文件，例如 publications.bib。', 'file')),
  ...paperFilters,
  buttons,
  sections: moreSections,
  ...paperListFields,
  paper_pages: z.boolean().optional().meta(label(
    'A page for each paper', 'Titles lead to a page with the abstract, all buttons and the BibTeX. Google Scholar can find these pages.',
    '每篇论文一个页面', '点击标题打开论文页面，包含摘要、全部按钮和 BibTeX，并可被谷歌学术收录。')),
  badges: badges().meta(label(
    'Badges', 'Like [[badges]] in config.toml, and these go first. It is easier to keep all of them there.',
    '徽章', '写法与 config.toml 中的 [[badges]] 相同，并优先于后者。建议统一填写在 config.toml 中。')),
}).meta(label('List of papers', 'Shows the entries of a BibTeX file, with search and filters.', '论文列表', '显示 BibTeX 文件中的论文，支持搜索和筛选。'));

export const textPageSchema = z.strictObject({
  type: pageType('text'),
  title,
  description,
  source: z.string().meta(label(
    'Markdown file', 'File with the text of the page, such as cv.md.',
    'Markdown 文件', '存放页面正文的文件，例如 cv.md。', 'file')),
  sections: moreSections,
}).meta(label('Text page', 'Shows a Markdown file. Good for a CV.', '文字页面', '显示 Markdown 文件，适合简历。'));

export const cardPageSchema = z.strictObject({
  type: pageType('card'),
  title,
  description,
  columns,
  image_fit,
  items: items.unwrap().meta(label('Cards', 'One card per item, in this order.', '卡片', '每项一张卡片，按此顺序显示。')),
  sections: moreSections,
}).meta(label('Cards page', 'A list of cards. Good for projects, awards, teaching and services.', '卡片页面', '一组卡片，适合项目、奖项、教学和学术服务。'));

/** What nearly all news consist of */
const newsFields = {
  date: printed().optional().meta(label(
    'Date', 'Any form works, such as 2025-11.',
    '时间', '格式不限，例如 2025-11。', 'date')),
  content: printed().optional().meta(label(
    'News', 'One sentence. Links such as [text](https://example.com), **bold** and *italics* work here. Several lines can have lists and tables.',
    '动态', '一句话。支持链接 [文字](https://example.com)、**粗体**和 *强调*。分多行填写时支持列表和表格。', 'markdown')),
  links: links('Buttons', 'Links below the news, such as Paper.', '按钮', '显示在动态下方的链接，例如论文。'),
};
export const isNewsField = (name: string) => Object.hasOwn(newsFields, name);

export const newsSchema = z.strictObject({
  // Named twice, so that they come first and still have their own words
  news: z.array(z.strictObject({ ...newsFields, ...itemFields, ...newsFields })).optional().meta(label(
    'News', 'Shown in this order, so put the newest first. The other fields of items, such as title and link, work here too.',
    '动态', '按此顺序显示，最新动态请置于最前。条目的其他字段（例如 title 和 link）同样可用。')),
}).meta(label('News list', 'Items for a section of type “list”.', '动态列表', 'list 区块的内容。'));

/** A file of items that is not a page itself. */
export const itemsSchema = z.strictObject({ items }).meta(label('Items', 'For sections of a page.', '条目', '用于页面中的区块。'));

export const collaboratorsSchema = z.strictObject({
  people: z.array(z.strictObject({
    name: printed().meta(label(
      'Name', 'As in your papers, first name first or last name first.',
      '姓名', '与论文中的写法一致，名在前或姓在前均可。', 'text')),
    homepage: z.string().optional().meta(label(
      'Homepage', 'The name links to this address in your papers.',
      '主页', '论文中的姓名会链接到此网址。', 'link')),
    aliases: z.array(printed()).optional().meta(label(
      'Other spellings', 'Such as an abbreviated first name.',
      '其他写法', '例如姓名缩写。')),
  })).optional().meta(label('Co-authors', 'One block per person.', '合作者', '每人一项。')),
}).meta(label('Co-authors', 'Homepages of your co-authors, linked in all papers.', '合作者', '合作者主页，自动链接到所有论文中的姓名。'));

/** Pages that a menu entry can lead to, by their type. The home page is always about.toml. */
export const pageSchemas = {
  page: sectionsPageSchema,
  publication: publicationPageSchema,
  text: textPageSchema,
  card: cardPageSchema,
  blog: blogPageSchema,
};

export type PageType = keyof typeof pageSchemas;
export const pageTypes = Object.keys(pageSchemas) as PageType[];
