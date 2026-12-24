import { z } from 'zod';
import { label, printed } from './fields.ts';
import { themeSchema } from './theme.ts';

const site = z.strictObject({
  title: z.string().meta(label(
    'Site title', 'Shown in the menu bar and in the browser tab.',
    '网站标题', '显示在菜单栏和浏览器标签页上。')),
  description: z.string().optional().meta(label(
    'Site description', 'One sentence for search engines and link previews.',
    '网站简介', '一句话，给搜索引擎和分享链接时的预览用。', 'longtext')),
  url: z.string().optional().meta(label(
    'Site address', 'Where the finished site lives, such as https://username.github.io.',
    '网站地址', '网站上线后的地址，例如 https://username.github.io。', 'link')),
  favicon: z.string().optional().meta(label(
    'Icon', 'Small image in the browser tab. Put it in public/ and write its path, such as /favicon.svg.',
    '图标', '浏览器标签页上的小图。放在 public/ 里，填它的路径，例如 /favicon.svg。', 'image')),
  last_updated: printed().optional().meta(label(
    'Last updated', 'Date at the bottom of every page. Left empty, it shows today’s date.',
    '更新日期', '显示在每页底部。留空就显示当天日期。', 'date')),
}).meta(label('Site', 'Title, icon and description of the whole site.', '网站', '整个网站的标题、图标和简介。'));

const author = z.strictObject({
  name: z.string().meta(label(
    'Your name', 'Shown under your photo and highlighted in the author lists of your papers.',
    '姓名', '显示在头像下面，并在论文作者列表里突出显示。')),
  title: printed().optional().meta(label(
    'Position', 'Such as PhD Student or Assistant Professor.',
    '身份', '例如博士生、助理教授。', 'text')),
  institution: printed().optional().meta(label(
    'Institution', 'Your university or company.',
    '单位', '你的学校或公司。', 'text')),
  avatar: z.string().optional().meta(label(
    'Photo', 'Put it in public/ and write its path, such as /bio.jpg.',
    '头像', '放在 public/ 里，填它的路径，例如 /bio.jpg。', 'image')),
}).meta(label('About you', 'Name, position and photo on the home page.', '个人信息', '首页上的姓名、身份和头像。'));

const profileLink = (name: string) => z.string().optional().meta(label(
  name, `Full address of your ${name} page. Left empty, the icon is hidden.`,
  name, `你的 ${name} 主页的完整网址。留空就不显示图标。`, 'link'));

const social = z.strictObject({
  email: z.string().optional().meta(label(
    'E-mail', 'Shown with “(at)” to keep robots away. Left empty, the icon is hidden.',
    '邮箱', '显示时用“(at)”代替 @，防止被机器抓取。留空就不显示图标。', 'email')),
  location: printed().optional().meta(label(
    'Location', 'City and country.',
    '所在地', '城市和国家。', 'text')),
  location_url: z.string().optional().meta(label(
    'Map link', 'Address of the place on a map site.',
    '地图链接', '这个地点在地图网站上的网址。', 'link')),
  location_details: z.array(printed()).optional().meta(label(
    'Postal address', 'One line per item. Shown when visitors point at the location icon.',
    '详细地址', '每项一行。访客把鼠标移到地点图标上时显示。')),
  google_scholar: profileLink('Google Scholar'),
  orcid: profileLink('ORCID'),
  github: profileLink('GitHub'),
  linkedin: profileLink('LinkedIn'),
}).meta(label('Contact', 'Icons under your name. Empty ones are hidden.', '联系方式', '姓名下面的图标。没填的不显示。'));

const features = z.strictObject({
  enable_likes: z.boolean().optional().meta(label(
    'Like button', 'Only remembered in the visitor’s own browser. Nothing is counted.',
    '点赞按钮', '只记在访客自己的浏览器里，不计数。')),
  enable_one_page_mode: z.boolean().optional().meta(label(
    'One-page mode', 'Shows all pages below each other on the home page.',
    '单页模式', '把所有页面依次显示在首页上。')),
}).meta(label('Features', 'Things to switch on or off.', '功能', '可以打开或关闭的功能。'));

export const navigationTypes = ['page', 'section', 'link'] as const;

const navigation = z.array(z.strictObject({
  title: printed().meta(label(
    'Menu text', 'Short name in the menu.',
    '菜单文字', '菜单里显示的短名称。', 'text')),
  type: z.enum(navigationTypes).optional().meta(label(
    'Kind', '“page” for a page of this site, “link” for a file or another website.',
    '类型', '“page”是本站页面，“link”是文件或其他网站。')),
  target: z.string().optional().meta(label(
    'Page', 'Name of the page’s file without .toml. It is also the page’s address.',
    '页面', '页面文件的名字，不带 .toml，也是这个页面的网址。')),
  href: z.string().meta(label(
    'Address', 'A slash and the page name, such as /publications, or a full web address.',
    '地址', '斜杠加页面名，例如 /publications，或者一个完整的网址。')),
})).meta(label('Menu', 'Pages and links in the menu bar, in this order.', '菜单', '菜单栏里的页面和链接，按这个顺序显示。'));

export const languageModes = ['auto', 'fixed'] as const;

const i18n = z.strictObject({
  enabled: z.boolean().optional().meta(label(
    'More than one language', 'Uses the translations in folders such as content_zh/.',
    '多语言', '使用 content_zh/ 这类文件夹里的翻译。')),
  locales: z.array(z.string()).optional().meta(label(
    'Languages', 'Language codes such as en and zh.',
    '语言', '语言代码，例如 en 和 zh。')),
  default_locale: z.string().optional().meta(label(
    'Main language', 'Shown when a visitor’s language is not available.',
    '默认语言', '没有访客所用的语言时显示它。')),
  mode: z.enum(languageModes).optional().meta(label(
    'First language', '“auto” follows the visitor’s browser, “fixed” always starts with one language.',
    '初始语言', '“auto”跟随访客的浏览器，“fixed”固定用一种语言开始。')),
  fixed_locale: z.string().optional().meta(label(
    'Fixed language', 'The first language when the mode is “fixed”.',
    '固定语言', '模式是“fixed”时最先显示的语言。')),
  persist: z.boolean().optional().meta(label(
    'Remember the choice', 'Visitors see the language they chose last time.',
    '记住选择', '访客下次打开时仍是上次选的语言。')),
  switcher: z.boolean().optional().meta(label(
    'Language switcher', 'Shows a button to change the language.',
    '语言切换按钮', '显示切换语言的按钮。')),
  labels: z.record(z.string(), printed()).optional().meta(label(
    'Language names', 'Names in the language switcher, one per language code.',
    '语言名称', '切换按钮里显示的名称，每个语言代码一个。')),
}).meta(label('Languages', 'For sites in more than one language.', '多语言设置', '给多语言网站用。'));

const sections = z.array(z.unknown()).optional().meta({ ...label(
  'Sections', 'The sections of the home page are in about.toml.',
  '区块', '首页的区块写在 about.toml 里。'), movedTo: 'content/about.toml' });

export const configSchema = z.strictObject({
  site,
  author,
  social,
  features,
  i18n: i18n.optional(),
  theme: themeSchema.optional(),
  navigation,
  sections,
}).meta(label('Site settings', 'content/config.toml', '网站设置', 'content/config.toml'));

const translated = <Shape extends z.core.$ZodLooseShape>(schema: z.ZodObject<Shape, z.core.$strict>) => schema.partial().optional().meta(schema.meta()!);

/** config.toml in content_<locale>/. It replaces what it contains, the rest comes from content/config.toml. */
export const translatedConfigSchema = z.strictObject({
  site: translated(site),
  author: translated(author),
  social: social.optional(),
  navigation: navigation.optional(),
  sections,
}).meta(label('Translated site settings', 'config.toml of a translation. Fields left out come from content/config.toml.', '网站设置的翻译', '某个翻译文件夹里的 config.toml。没写的字段沿用 content/config.toml。'));

export type SiteConfig = z.infer<typeof configSchema>;
export type TranslatedConfig = z.infer<typeof translatedConfigSchema>;
