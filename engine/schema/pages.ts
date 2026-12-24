import { z } from 'zod';
import { label, printed } from './fields.ts';

const title = printed().optional().meta(label(
  'Title', 'Heading of the page and name in the browser tab.',
  '标题', '页面的大标题，也显示在浏览器标签页上。', 'text'));

const pageType = <Type extends string>(type: Type) => z.literal(type).meta(label(
  'Kind of page', 'Decides which other fields the page has.',
  '页面类型', '决定这个页面还有哪些字段。'));

export const sectionTypes = ['markdown', 'publications', 'list'] as const;
export type SectionType = (typeof sectionTypes)[number];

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
      'Research interests', 'A short list under your photo.',
      '研究兴趣', '显示在头像下面的短列表。')),
  }).optional().meta(label('Profile', 'More about you, below your photo.', '个人简况', '头像下面的更多信息。')),
  sections: z.array(z.strictObject({
    id: printed().optional().meta(label(
      'Name', 'Any short name that no other section has.',
      '名称', '任意短名称，不和其他区块重复。', 'text')),
    type: z.enum(sectionTypes).meta(label(
      'Kind of section', '“markdown” for text, “publications” for papers, “list” for news.',
      '区块类型', '“markdown”是文字，“publications”是论文，“list”是动态。')),
    title: printed().optional().meta(label(
      'Heading', 'Shown above the section.',
      '标题', '显示在区块上方。', 'text')),
    source: z.string().optional().meta(label(
      'File', 'Where the text or the news come from, such as bio.md or news.toml.',
      '文件', '文字或动态来自哪个文件，例如 bio.md 或 news.toml。', 'file')),
    filter: z.enum(['selected', 'all']).optional().meta(label(
      'Which papers', '“selected” shows only papers with selected = {true} in the .bib file.',
      '显示哪些论文', '“selected”只显示 .bib 文件里写了 selected = {true} 的论文。')),
    limit: z.number().optional().meta(label(
      'How many papers', 'The newest come first. 5 if left empty.',
      '显示几篇', '最新的在前。留空就是 5 篇。')),
  })).optional().meta(label('Sections', 'Parts of the home page, in this order.', '区块', '首页的各个部分，按这个顺序显示。')),
}).meta(label('Home page', 'about.toml', '首页', 'about.toml'));

export const publicationPageSchema = z.strictObject({
  type: pageType('publication'),
  title,
  description: z.string().optional().meta(label(
    'Description', 'Shown below the title.',
    '简介', '显示在标题下面。', 'longtext')),
  source: z.string().meta(label(
    'BibTeX file', 'File with your papers, such as publications.bib.',
    'BibTeX 文件', '存放论文的文件，例如 publications.bib。', 'file')),
  buttons: z.array(z.strictObject({
    field: printed().meta(label(
      'BibTeX field', 'One word, such as poster. A paper with this field shows the button. The name of a built-in button, such as pdf, changes that one.',
      'BibTeX 字段', '一个单词，例如 poster。写了这个字段的论文会显示按钮。填 pdf 等自带按钮的名字，就是修改那个按钮。', 'text')),
    label: printed().optional().meta(label(
      'Text', 'Shown on the button. The name of the field if left empty.',
      '文字', '显示在按钮上。留空就用字段名。', 'text')),
    icon: printed().optional().meta(label(
      'Icon', 'A name from v0.lucide.dev/icons, an emoji, or an image such as /icons/poster.svg.',
      '图标', 'v0.lucide.dev/icons 上的名称、表情，或图片，例如 /icons/poster.svg。', 'icon')),
  })).optional().meta(label('Buttons', 'Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video.', '按钮', '除了 PDF、DOI、论文、arXiv、代码、幻灯片和视频，你自己加的论文按钮。')),
}).meta(label('List of papers', 'Shows the entries of a BibTeX file, with search and filters.', '论文列表', '显示一个 BibTeX 文件里的论文，可搜索和筛选。'));

export const textPageSchema = z.strictObject({
  type: pageType('text'),
  title,
  description: z.string().optional().meta(label(
    'Description', 'Shown below the title.',
    '简介', '显示在标题下面。', 'longtext')),
  source: z.string().meta(label(
    'Markdown file', 'File with the text of the page, such as cv.md.',
    'Markdown 文件', '存放页面正文的文件，例如 cv.md。', 'file')),
}).meta(label('Text page', 'Shows a Markdown file. Good for a CV.', '文字页面', '显示一个 Markdown 文件，适合放简历。'));

export const cardPageSchema = z.strictObject({
  type: pageType('card'),
  title,
  description: z.string().optional().meta(label(
    'Description', 'Shown below the title. Markdown works here.',
    '简介', '显示在标题下面，可以用 Markdown。', 'markdown')),
  items: z.array(z.strictObject({
    title: printed().optional().meta(label(
      'Title', 'Such as the name of an award, a course or a project.',
      '标题', '例如奖项、课程或项目的名称。', 'text')),
    subtitle: printed().optional().meta(label(
      'Subtitle', 'Such as the organisation or your role.',
      '副标题', '例如颁发机构或你的角色。', 'text')),
    date: printed().optional().meta(label(
      'Date', 'Any form works, such as 2025, 2025-11 or 2021 – Present.',
      '时间', '写法不限，例如 2025、2025-11 或 2021 – 至今。', 'date')),
    content: z.string().optional().meta(label(
      'Text', 'Markdown works here, for example [text](https://example.com) for a link.',
      '内容', '可以用 Markdown，例如用 [文字](https://example.com) 写链接。', 'markdown')),
    tags: z.array(printed()).optional().meta(label(
      'Tags', 'Short words at the bottom of the card.',
      '标签', '显示在卡片底部的短词。')),
    link: z.string().optional().meta({ ...label(
      'Link', 'Cards do not show it. Put the link into the text.',
      '链接', '卡片上不显示，请把链接写在内容里。', 'link'), movedTo: '“content”' }),
    image: z.string().optional().meta({ ...label(
      'Image', 'Cards do not show it. Put the image into the text.',
      '图片', '卡片上不显示，请把图片写在内容里。', 'image'), movedTo: '“content”' }),
  })).meta(label('Cards', 'One card per item, in this order.', '卡片', '每项一张卡片，按这个顺序显示。')),
}).meta(label('Cards page', 'A list of cards. Good for awards, teaching and services.', '卡片页面', '一组卡片，适合放奖项、教学和学术服务。'));

export const newsSchema = z.strictObject({
  news: z.array(z.strictObject({
    date: printed().optional().meta(label(
      'Date', 'Any form works, such as 2025-11.',
      '时间', '写法不限，例如 2025-11。', 'date')),
    content: printed().optional().meta(label(
      'News', 'One sentence. Plain text only.',
      '动态', '一句话，只能用纯文字。', 'longtext')),
  })).optional().meta(label('News', 'Shown in this order, so put the newest first.', '动态', '按这个顺序显示，请把最新的放在最前面。')),
}).meta(label('News list', 'Items for a section of type “list” on the home page.', '动态列表', '首页上“list”区块的内容。'));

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
  publication: publicationPageSchema,
  text: textPageSchema,
  card: cardPageSchema,
};

export type PageType = keyof typeof pageSchemas;
export const pageTypes = Object.keys(pageSchemas) as PageType[];
