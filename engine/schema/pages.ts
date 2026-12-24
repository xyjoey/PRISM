import { z } from 'zod';
import { badges, label, printed } from './fields.ts';
import { paperListFields, paperTypes } from './paper-list.ts';

export const sectionTypes = ['markdown', 'publications', 'list', 'cards', 'timeline', 'gallery', 'links', 'embed'] as const;
export type SectionType = (typeof sectionTypes)[number];

/** A field that only some kinds of sections use. */
const only = <Schema extends z.ZodType>(types: SectionType[], schema: Schema) => schema.meta({ ...schema.meta()!, onlyFor: types });

const title = printed().optional().meta(label(
  'Title', 'Heading of the page and name in the browser tab.',
  '标题', '页面的大标题，也显示在浏览器标签页上。', 'text'));

const pageType = <Type extends string>(type: Type) => z.literal(type).meta(label(
  'Kind of page', 'Decides which other fields the page has.',
  '页面类型', '决定这个页面还有哪些字段。'));

const description = z.string().optional().meta(label(
  'Description', 'Shown below the title. Markdown works here.',
  '简介', '显示在标题下面，可以用 Markdown。', 'markdown'));

/** Label, address and icon of a link. The same everywhere: under the photo, in cards, in the footer. */
export const linkFields = {
  label: printed().optional().meta(label(
    'Text', 'Name of the link, such as Code. The address if left empty.',
    '文字', '链接的名称，例如“代码”。留空就显示网址。', 'text')),
  url: z.string().meta(label(
    'Address', 'A web address, a page of this site such as /cv, or a file in public/ such as /slides.pdf.',
    '地址', '一个网址，本站的页面，例如 /cv，或者 public/ 里的文件，例如 /slides.pdf。', 'link')),
  icon: printed().optional().meta(label(
    'Icon', 'A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg.',
    '图标', 'v0.lucide.dev/icons 上的名称、bluesky 或 zhihu 这类标志、表情，或图片，例如 /icons/lab.svg。', 'icon')),
};

const links = (title: string, text: string, zhTitle: string, zhText: string) =>
  z.array(z.strictObject(linkFields)).optional().meta(label(title, text, zhTitle, zhText));

const items = z.array(z.strictObject({
  title: printed().optional().meta(label(
    'Title', 'Such as the name of an award, a project or a position.',
    '标题', '例如奖项、项目或职位的名称。', 'text')),
  subtitle: printed().optional().meta(label(
    'Subtitle', 'Such as the organisation or your role.',
    '副标题', '例如机构或你的角色。', 'text')),
  date: printed().optional().meta(label(
    'Date', 'Any form works, such as 2025, 2025-11 or 2021 – Present.',
    '时间', '写法不限，例如 2025、2025-11 或 2021 – 至今。', 'date')),
  place: printed().optional().meta(label(
    'Place', 'Such as a city.',
    '地点', '例如城市。', 'text')),
  content: printed().optional().meta(label(
    'Text', 'Markdown works here, for example [text](https://example.com) for a link.',
    '内容', '可以用 Markdown，例如用 [文字](https://example.com) 写链接。', 'markdown')),
  image: only(['cards', 'timeline', 'gallery'], z.string().optional().meta(label(
    'Picture', 'Put it in public/ and write its path, such as /projects/robot.jpg.',
    '图片', '放在 public/ 里，填它的路径，例如 /projects/robot.jpg。', 'image'))),
  icon: only(['cards', 'timeline'], linkFields.icon),
  link: z.string().optional().meta(label(
    'Link', 'Where the title and the picture lead to: a web address, a page such as /cv, or a file such as /slides.pdf.',
    '链接', '点标题和图片时打开的地址：一个网址，本站的页面，例如 /cv，或者文件，例如 /slides.pdf。', 'link')),
  links: only(['list', 'cards', 'timeline'], links('Buttons', 'Links at the bottom, such as Code or Website.', '按钮', '底部的链接，例如代码或网站。')),
  tags: only(['list', 'cards', 'timeline'], z.array(printed()).optional().meta(label(
    'Tags', 'Short words at the bottom.',
    '标签', '显示在底部的短词。'))),
  badges: only(['list', 'cards', 'timeline'], z.array(printed()).optional().meta(label(
    'Badges', 'Coloured words next to the title, such as Best Demo. [[badges]] in config.toml gives them a colour.',
    '徽章', '标题旁边的彩色短词，例如“最佳演示”。颜色在 config.toml 的 [[badges]] 里设置。'))),
})).optional().meta(label('Items', 'Shown in this order.', '条目', '按这个顺序显示。'));

const columns = z.number().optional().meta(label(
  'Columns', '1, 2 or 3 next to each other. Phones show fewer.',
  '列数', '一行并排放 1、2 或 3 个，手机上会更少。'));
const image_fit = z.enum(['cover', 'contain']).optional().meta(label(
  'Pictures', '“cover” fills the frame and cuts off the edges, “contain” shows the whole picture, which is good for logos.',
  '图片显示方式', '“cover”填满画框，会裁掉边缘；“contain”显示整张图，适合标志。'));

/** Which papers a list shows. */
const paperFilters = {
  filter: z.enum(['selected', 'all']).optional().meta(label(
    'Which papers', '“selected” shows only papers with selected = {true} in the .bib file.',
    '显示哪些论文', '“selected”只显示 .bib 文件里写了 selected = {true} 的论文。')),
  keywords: z.array(printed()).optional().meta(label(
    'Only with these keywords', 'Papers that have one of them in their keywords field.',
    '只要这些关键词', '只显示 keywords 字段里有其中一个关键词的论文。')),
  types: z.array(z.enum(paperTypes)).optional().meta(label(
    'Only these kinds', 'Such as journal, conference, preprint or thesis.',
    '只要这些类型', '例如 journal（期刊）、conference（会议）、preprint（预印本）或 thesis（学位论文）。')),
  years: z.array(z.number()).optional().meta(label(
    'Only these years', 'Such as 2024 and 2025.',
    '只要这些年份', '例如 2024 和 2025。')),
};

const sectionListFields = Object.fromEntries(
  Object.entries(paperListFields).map(([name, field]) => [name, only(['publications'], field)]),
) as typeof paperListFields;

const withItems: SectionType[] = ['list', 'cards', 'timeline', 'gallery'];

const sections = z.array(z.strictObject({
  id: printed().optional().meta(label(
    'Name', 'A short name that no other section has. Links reach the section with it: /#news on the home page, /cv#news on another one.',
    '名称', '不和其他区块重复的短名称。可以用它链接到这个区块：首页上是 /#news，其他页面是 /cv#news。', 'text')),
  type: z.enum(sectionTypes).meta(label(
    'Kind of section', '“markdown” for text, “publications” for papers, “list” for news, “cards” for projects, “timeline” for education and positions, “gallery” for pictures, “links” for buttons, “embed” for a map, a video or other HTML.',
    '区块类型', '“markdown”是文字，“publications”是论文，“list”是动态，“cards”是项目等卡片，“timeline”是教育和工作经历，“gallery”是图片，“links”是一排按钮，“embed”是地图、视频等 HTML。')),
  title: printed().optional().meta(label(
    'Heading', 'Shown above the section. Without it, the section has no heading.',
    '标题', '显示在区块上方。不写就没有标题。', 'text')),
  description,
  source: only(['markdown', 'publications', 'embed', ...withItems], z.string().optional().meta(label(
    'File', 'A file with the content of the section, such as bio.md, publications.bib or news.toml. It can also be the file of another page, such as awards.toml.',
    '文件', '存放区块内容的文件，例如 bio.md、publications.bib 或 news.toml，也可以是另一个页面的文件，例如 awards.toml。', 'file'))),
  content: only(['markdown'], z.string().optional().meta(label(
    'Text', 'The text itself, if you do not want a file for it. Markdown works here.',
    '文字', '不想单独放一个文件时，直接写在这里。可以用 Markdown。', 'markdown'))),
  html: only(['embed'], z.string().optional().meta(label(
    'HTML', 'Code that another website gives you, for example for a map or a video.',
    'HTML', '其他网站提供的代码，例如地图或视频的嵌入代码。', 'html'))),
  items: only(withItems, items),
  links: only(['links'], links('Links', 'A row of buttons.', '链接', '一排按钮。')),
  limit: only(['publications', ...withItems], z.number().optional().meta(label(
    'How many', 'Shows only the first ones. Without it, a short list of papers shows 5 and everything else shows all.',
    '显示几项', '只显示前几项。不写时，简短的论文列表显示 5 篇，其他的全部显示。'))),
  view: only(['publications'], z.enum(['short', 'full']).optional().meta(label(
    'Size of the list', '“short” shows titles and authors, “full” adds pictures, buttons, search and filters.',
    '列表样式', '“short”只显示标题和作者，“full”还有图片、按钮、搜索和筛选。'))),
  filter: only(['publications'], paperFilters.filter),
  keywords: only(['publications'], paperFilters.keywords),
  types: only(['publications'], paperFilters.types),
  years: only(['publications'], paperFilters.years),
  ...sectionListFields,
  columns: only(['cards', 'gallery'], columns),
  image_fit: only(['cards', 'gallery'], image_fit),
})).optional().meta(label('Sections', 'Parts of the page, in this order.', '区块', '页面的各个部分，按这个顺序显示。'));

/** They work for all papers of the site, whichever page they stand on. */
const buttons = z.array(z.strictObject({
  field: printed().meta(label(
    'BibTeX field', 'One word, such as poster. A paper with this field shows the button. The name of a built-in button, such as pdf, changes that one.',
    'BibTeX 字段', '一个单词，例如 poster。写了这个字段的论文会显示按钮。填 pdf 等自带按钮的名字，就是修改那个按钮。', 'text')),
  label: printed().optional().meta(label(
    'Text', 'Shown on the button. The name of the field if left empty.',
    '文字', '显示在按钮上。留空就用字段名。', 'text')),
  icon: linkFields.icon,
})).optional().meta(label('Buttons', 'Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video.', '按钮', '除了 PDF、DOI、论文、arXiv、代码、幻灯片和视频，你自己加的论文按钮。'));

export const aboutSchema = z.strictObject({
  type: pageType('about').optional(),
  title: printed().optional().meta(label(
    'Title', 'For your own reference. Visitors see the menu text and the site title.',
    '标题', '只给自己看。访客看到的是菜单文字和网站标题。', 'text')),
  description: printed().optional().meta({ ...label(
    'Description', 'The home page uses the site description.',
    '简介', '首页用的是网站简介。', 'longtext'), movedTo: 'content/config.toml' }),
  profile: z.strictObject({
    research_interests: z.array(printed()).optional().meta(label(
      'Research interests', 'A short list under your photo. Links such as [text](https://example.com) work here.',
      '研究兴趣', '显示在头像下面的短列表。可以用 [文字](https://example.com) 写链接。')),
  }).optional().meta(label('Profile', 'More about you, below your photo.', '个人简况', '头像下面的更多信息。')),
  sections,
  buttons,
}).meta(label('Home page', 'about.toml', '首页', 'about.toml'));

const moreSections = sections.meta(label('More sections', 'Shown below the rest of the page, in this order.', '更多区块', '按这个顺序显示在页面其余内容的下面。'));

export const sectionsPageSchema = z.strictObject({
  type: pageType('page').optional(),
  title,
  description,
  sections,
  buttons,
}).meta(label('Page with sections', 'Text, papers, cards, pictures and more, in any order.', '区块页面', '文字、论文、卡片、图片等，顺序随意。'));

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
    '每篇论文一个页面', '点标题会打开这篇论文的页面，有摘要、所有按钮和 BibTeX，谷歌学术也能收录。')),
  badges: badges(),
}).meta(label('List of papers', 'Shows the entries of a BibTeX file, with search and filters.', '论文列表', '显示一个 BibTeX 文件里的论文，可搜索和筛选。'));

export const textPageSchema = z.strictObject({
  type: pageType('text'),
  title,
  description,
  source: z.string().meta(label(
    'Markdown file', 'File with the text of the page, such as cv.md.',
    'Markdown 文件', '存放页面正文的文件，例如 cv.md。', 'file')),
  sections: moreSections,
}).meta(label('Text page', 'Shows a Markdown file. Good for a CV.', '文字页面', '显示一个 Markdown 文件，适合放简历。'));

export const cardPageSchema = z.strictObject({
  type: pageType('card'),
  title,
  description,
  columns,
  image_fit,
  items: items.unwrap().meta(label('Cards', 'One card per item, in this order.', '卡片', '每项一张卡片，按这个顺序显示。')),
  sections: moreSections,
}).meta(label('Cards page', 'A list of cards. Good for projects, awards, teaching and services.', '卡片页面', '一组卡片，适合放项目、奖项、教学和学术服务。'));

export const newsSchema = z.strictObject({
  news: z.array(z.strictObject({
    date: printed().optional().meta(label(
      'Date', 'Any form works, such as 2025-11.',
      '时间', '写法不限，例如 2025-11。', 'date')),
    content: printed().optional().meta(label(
      'News', 'One sentence. Links such as [text](https://example.com), **bold** and *italics* work here.',
      '动态', '一句话。可以用 [文字](https://example.com) 写链接，也可以用 **粗体** 和 *斜体*。', 'markdown')),
    links: links('Buttons', 'Links below the news, such as Paper.', '按钮', '动态下面的链接，例如论文。'),
  })).optional().meta(label('News', 'Shown in this order, so put the newest first.', '动态', '按这个顺序显示，请把最新的放在最前面。')),
}).meta(label('News list', 'Items for a section of type “list”.', '动态列表', '“list”区块的内容。'));

/** A file of items that is not a page itself. */
export const itemsSchema = z.strictObject({ items }).meta(label('Items', 'For sections of a page.', '条目', '给页面里的区块用。'));

export const collaboratorsSchema = z.strictObject({
  people: z.array(z.strictObject({
    name: printed().meta(label(
      'Name', 'As in your papers, first name first or last name first.',
      '姓名', '和论文里的写法一样，名在前或姓在前都可以。', 'text')),
    homepage: z.string().optional().meta(label(
      'Homepage', 'The name links to this address in your papers.',
      '主页', '论文里的名字会链接到这个网址。', 'link')),
    aliases: z.array(printed()).optional().meta(label(
      'Other spellings', 'Such as an abbreviated first name.',
      '其他写法', '例如缩写的名字。')),
  })).optional().meta(label('Co-authors', 'One block per person.', '合作者', '每人一项。')),
}).meta(label('Co-authors', 'Homepages of your co-authors, linked in all papers.', '合作者', '合作者的主页，所有论文里都会自动加上链接。'));

/** Pages that a menu entry can lead to, by their type. The home page is always about.toml. */
export const pageSchemas = {
  page: sectionsPageSchema,
  publication: publicationPageSchema,
  text: textPageSchema,
  card: cardPageSchema,
};

export type PageType = keyof typeof pageSchemas;
export const pageTypes = Object.keys(pageSchemas) as PageType[];
