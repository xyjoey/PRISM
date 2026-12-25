import { z } from 'zod';
import { messages, type LocaleMessages } from '../site/lib/i18n/messages.ts';
import { socialPresets } from '../site/lib/socialLinks.ts';
import { badges, label, linkFields, printed, unwrap, type FieldMeta, type Path } from './fields.ts';
import { themeSchema } from './theme.ts';

const site = z.strictObject({
  title: z.string().meta(label(
    'Site title', 'Shown in the menu bar and in the browser tab.',
    '网站标题', '显示在菜单栏和浏览器标签页上。')),
  description: z.string().optional().meta(label(
    'Site description', 'One sentence for search engines and link previews.',
    '网站简介', '一句话介绍，用于搜索引擎和链接预览。', 'longtext')),
  url: z.string().optional().meta(label(
    'Site address', 'Where the finished site lives, such as https://username.github.io.',
    '网站地址', '网站发布后的地址，例如 https://username.github.io。', 'link')),
  favicon: z.string().optional().meta(label(
    'Icon', 'Small image in the browser tab. Put it in public/ and write its path, such as /favicon.svg.',
    '图标', '浏览器标签页图标。填写 public/ 中的文件路径，例如 /favicon.svg。', 'image')),
  last_updated: printed().optional().meta(label(
    'Last updated', 'Date at the bottom of every page. Left empty, it shows the day on which the site was built.',
    '更新日期', '显示在每页底部。留空时显示网站的生成日期。', 'date')),
}).meta(label('Site', 'Title, icon and description of the whole site.', '网站', '整个网站的标题、图标和简介。'));

const author = z.strictObject({
  name: z.string().meta(label(
    'Your name', 'Shown under your photo and highlighted in the author lists of your papers.',
    '姓名', '显示在头像下方，并在论文作者列表中突出显示。')),
  aliases: z.array(printed()).optional().meta(label(
    'Other spellings of your name', 'Highlighted in your papers too, such as "J. Liu" or your name in another script.',
    '姓名的其他写法', '在论文中同样突出显示，例如 "J. Liu" 或英文名。')),
  title: printed().optional().meta(label(
    'Position', 'Such as PhD Student or Assistant Professor. It can have several lines, and links such as [text](https://example.com).',
    '身份', '例如博士生、助理教授。支持多行和链接：[文字](https://example.com)。', 'markdown')),
  institution: printed().optional().meta(label(
    'Institution', 'Your university or company. It can have several lines, and links such as [text](https://example.com).',
    '单位', '学校或公司。支持多行和链接：[文字](https://example.com)。', 'markdown')),
  avatar: z.string().optional().meta(label(
    'Photo', 'Put it in public/ and write its path, such as /bio.jpg.',
    '头像', '填写 public/ 中的文件路径，例如 /bio.jpg。', 'image')),
  avatar_size: z.number().optional().meta({ ...label(
    'Size of the photo', 'In percent of the usual size, from 25 to 150, such as 80. It is never wider than its column.',
    '头像大小', '相对于默认大小的百分比，范围为 25 至 150，例如 80。不会超出所在栏的宽度。'), percent: [25, 150] } satisfies FieldMeta),
  avatar_shape: z.enum(['rounded', 'circle', 'square']).optional().meta(label(
    'Shape of the photo', '“rounded” has round corners, “circle” is a circle, “square” has sharp corners.',
    '头像形状', 'rounded 圆角，circle 圆形，square 直角。未填写时由主题决定。')),
  avatar_position: z.string().optional().meta(label(
    'Part of the photo', 'Which part stays in view if the photo is not square, such as “center”, “top” or “30% 20%” (from the left and from the top).',
    '头像显示区域', '非正方形照片的保留区域，例如 center（居中）、top（顶部）或 30% 20%（距左侧和顶部的位置）。', 'text')),
  avatar_link: z.string().optional().meta(label(
    'Link of the photo', 'Opens when visitors click on the photo.',
    '头像链接', '点击头像时打开的地址。', 'link')),
}).meta(label('About you', 'Name, position and photo on the home page.', '个人信息', '首页显示的姓名、身份和头像。'));

const profileFields = Object.fromEntries(socialPresets.map(({ field, name, nameZh = name, address }) => [field, printed().optional().meta(label(
  name, address ? 'The address, or only your name or number there. Left empty, the icon is hidden.' : 'The address, or a text to show. Left empty, the icon is hidden.',
  nameZh, address ? '网址、用户名或号码。留空时不显示图标。' : '网址或显示的文字。留空时不显示图标。', 'contact'))]));

const social = z.object({
  email: z.string().optional().meta(label(
    'E-mail', 'Shown with “(at)” to keep robots away. Left empty, the icon is hidden.',
    '邮箱', '显示时以“(at)”代替 @，防止自动抓取。留空时不显示图标。', 'email')),
  location: printed().optional().meta(label(
    'Location', 'City and country.',
    '所在地', '城市和国家。', 'text')),
  location_url: z.string().optional().meta(label(
    'Map link', 'Address of the place on a map site.',
    '地图链接', '该地点在地图网站上的网址。', 'link')),
  location_details: z.array(printed()).optional().meta(label(
    'Postal address', 'One line per item. Shown when visitors point at the location icon.',
    '详细地址', '每项一行，鼠标悬停在地点图标上时显示。')),
  ...profileFields,
}).catchall(z.union([z.string(), z.number(), z.array(printed())])).meta(label('Contact', 'Icons under your name, in this order. Empty ones are hidden, and names that PRISM does not know show as text.', '联系方式', '姓名下方的图标，按此顺序显示。未填写的项目不显示，无法识别的名称以文字显示。'));

const links = z.array(z.strictObject({
  ...linkFields,
  url: linkFields.url.optional(),
  detail: z.string().optional().meta(label(
    'Text on hover', 'Shown when visitors point at the link or click on it, such as a name on WeChat. It can have several lines.',
    '悬停文字', '鼠标悬停或点击链接时显示，例如微信号。支持多行。', 'longtext')),
})).optional().meta(label('Your own links', 'Shown after the contact icons. Every link has the icon and text that you choose.', '自定义链接', '显示在联系方式图标之后，图标和文字均可自定义。'));

const footer = z.strictObject({
  text: z.string().optional().meta(label(
    'Text', 'Such as a copyright note. Links such as [text](https://example.com) work here.',
    '文字', '例如版权说明。支持链接：[文字](https://example.com)。', 'markdown')),
  show_date: z.boolean().optional().meta({ ...label(
    'Show the date', 'When the site was last updated.',
    '显示更新日期', '显示网站的更新日期。'), usual: true }),
  links: z.array(z.strictObject(linkFields)).optional().meta(label(
    'Links', 'Such as a privacy note or your group.',
    '链接', '例如隐私说明或课题组主页。')),
}).optional().meta(label('Bottom of every page', 'Your own text and links.', '页脚', '自定义文字和链接。'));

const textGroups: Record<string, [string, string]> = {
  common: ['General', '通用'],
  navigation: ['Menu', '菜单'],
  theme: ['Light and dark', '明暗主题'],
  profile: ['Under the photo', '头像下方'],
  home: ['Home page', '首页'],
  publications: ['Papers', '论文'],
  buttons: ['Buttons', '按钮'],
  status: ['Status', '状态'],
  types: ['Kinds', '类型'],
  markdown: ['Texts', '正文'],
  callouts: ['Boxes', '提示框'],
  blog: ['Blog', '博客'],
  footer: ['Bottom of the page', '页脚'],
  notFound: ['Page that does not exist', '页面不存在时'],
};

/** One field for every text of the interface, so that new ones need no work here. */
function textFields(en: object, zh: object, name?: string): z.ZodType {
  const fields = Object.entries(en).map(([key, text]) => {
    const zhText = (zh as Record<string, unknown>)[key];
    if (typeof text === 'object') return [key, textFields(text, zhText as object, key)];
    return [key, printed().optional().meta(label(text, `Shown instead of “${text}”.`, String(zhText), `替换“${zhText}”。`, 'text'))];
  });
  const [title, zhTitle] = (name && textGroups[name]) || (name ? [name, name] : ['Words', '文字']);
  return z.strictObject(Object.fromEntries(fields)).optional().meta(label(title, 'Leave out what should stay as it is.', zhTitle, '仅填写需要修改的项目。'));
}

const text = textFields(messages.en satisfies LocaleMessages, messages.zh);

const head = z.strictObject({
  html: z.string().optional().meta(label(
    'HTML', 'Goes into the head of every page. It can also stand in the file content/head.html.',
    'HTML', '添加到每个页面的 head，也可写入 content/head.html。', 'html')),
}).optional().meta(label('Code for every page', 'For visitor statistics, such as Google Analytics or Plausible. Only add code from people you trust.', '全站代码', '用于访问统计，例如 Google Analytics 或 Plausible。请仅添加可信来源的代码。'));

const features = z.strictObject({
  enable_likes: z.boolean().optional().meta(label(
    'Like button', 'Only remembered in the visitor’s own browser. Nothing is counted.',
    '点赞按钮', '仅记录在访客的浏览器中，不统计数量。')),
  enable_one_page_mode: z.boolean().optional().meta(label(
    'One-page mode', 'Shows all pages below each other on the home page. The blog keeps its own page.',
    '单页模式', '所有页面依次显示在首页，博客仍为独立页面。')),
}).meta(label('Features', 'Things to switch on or off.', '功能', '可开启或关闭的功能。'));

export const navigationTypes = ['page', 'section', 'link'] as const;

const navigation = z.array(z.strictObject({
  title: printed().meta(label(
    'Menu text', 'Short name in the menu.',
    '菜单文字', '显示在菜单中的名称。', 'text')),
  type: z.enum(navigationTypes).optional().meta(label(
    'Kind', '“page” for a page of this site, “section” for a section of the home page, such as href = "/#news", “link” for a file or another website.',
    '类型', 'page 为站内页面，section 为首页区块（例如 href = "/#news"），link 为文件或其他网站。')),
  target: z.string().optional().meta(label(
    'Page', 'Name of the page’s file without .toml. It is also the page’s address.',
    '页面', '页面文件名，不含 .toml，同时也是页面网址。')),
  href: z.string().meta(label(
    'Address', 'A slash and the page name, such as /publications, or a full web address.',
    '地址', '斜杠加页面名，例如 /publications，或完整网址。')),
  icon: linkFields.icon,
  hidden: z.boolean().optional().meta(label(
    'Hide', 'Leaves the entry out of the menu. Its page keeps its address, so links to it still work.',
    '隐藏', '不在菜单中显示。页面网址不变，现有链接仍然有效。')),
})).meta(label('Menu', 'Pages and links in the menu bar, in this order.', '菜单', '菜单栏中的页面和链接，按此顺序显示。'));

export const languageModes = ['auto', 'fixed'] as const;

const i18n = z.strictObject({
  enabled: z.boolean().optional().meta(label(
    'More than one language', 'Uses the translations in folders such as content_zh/.',
    '多语言', '启用 content_zh/ 等文件夹中的译文。')),
  locales: z.array(z.string()).optional().meta(label(
    'Languages', 'Language codes such as en and zh.',
    '语言', '语言代码，例如 en 和 zh。')),
  default_locale: z.string().optional().meta(label(
    'Main language', 'Its pages have the plain addresses, such as /cv/. Other languages are at addresses such as /zh/cv/.',
    '默认语言', '默认语言的网址形如 /cv/，其他语言形如 /zh/cv/。')),
  mode: z.enum(languageModes).optional().meta(label(
    'First language', '“auto” opens the homepage in the language of the visitor’s browser, “fixed” always starts with one language.',
    '初始语言', 'auto 跟随访客的浏览器语言，fixed 使用固定语言。')),
  fixed_locale: z.string().optional().meta(label(
    'Fixed language', 'The first language when the mode is “fixed”.',
    '固定语言', '初始语言为 fixed 时显示的语言。')),
  persist: z.boolean().optional().meta({ ...label(
    'Remember the choice', 'Visitors see the language they chose last time.',
    '记住选择', '再次访问时沿用上次选择的语言。'), usual: true }),
  switcher: z.boolean().optional().meta({ ...label(
    'Language switcher', 'Shows a button to change the language.',
    '语言切换按钮', '显示语言切换按钮。'), usual: true }),
  labels: z.record(z.string(), printed()).optional().meta(label(
    'Language names', 'Names in the language switcher, one per language code. A language without one shows its own name, such as Deutsch.',
    '语言名称', '切换按钮中显示的名称，每个语言代码对应一个。未填写时使用该语言自身的名称，例如 Deutsch。')),
}).meta(label('Languages', 'For sites in more than one language.', '多语言设置', '用于多语言网站。'));

const sections = z.array(z.unknown()).optional().meta({ ...label(
  'Sections', 'The sections of the home page are in about.toml.',
  '区块', '首页区块在 about.toml 中设置。'), movedTo: 'content/about.toml' });

export const configSchema = z.strictObject({
  site,
  author,
  social: social.optional(),
  links,
  features: features.optional(),
  i18n: i18n.optional(),
  theme: themeSchema.optional(),
  navigation,
  footer,
  text,
  head,
  sections,
  badges: badges(),
}).meta(label('Site settings', 'content/config.toml', '网站设置', 'content/config.toml'));

const translated = <Shape extends z.core.$ZodLooseShape>(schema: z.ZodObject<Shape, z.core.$strict>) => schema.partial().optional().meta(schema.meta()!);

/** config.toml in content_<locale>/. It replaces what it contains, the rest comes from content/config.toml. */
export const translatedConfigSchema = z.strictObject({
  site: translated(site.omit({ url: true, favicon: true }).meta(site.meta()!)),
  author: translated(author.omit({ avatar_size: true }).meta(author.meta()!)),
  social: social.optional(),
  links,
  navigation: navigation.optional(),
  footer,
  text,
  sections,
  badges: badges(),
}).meta(label('Translated site settings', 'config.toml of a translation. Fields left out come from content/config.toml.', '网站设置的翻译', '译文文件夹中的 config.toml。未填写的字段沿用 content/config.toml。'));

/** Whether a setting is the same in all languages, so that it only stands in content/config.toml. */
export function isShared([part, field]: Path): boolean {
  const isIn = field !== undefined && (part === 'site' || part === 'author');
  const has = ({ shape }: z.ZodObject) => Object.hasOwn(shape, part) && (!isIn || Object.hasOwn((unwrap(shape[part] as z.ZodType) as z.ZodObject).shape, field));
  return has(configSchema) && !has(translatedConfigSchema);
}

export type SiteConfig = z.infer<typeof configSchema>;
export type TranslatedConfig = z.infer<typeof translatedConfigSchema>;
