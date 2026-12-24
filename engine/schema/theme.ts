import { z } from 'zod';
import { fonts } from '../site/lib/theme/fonts.ts';
import { themes } from '../site/lib/theme/themes.ts';
import { label } from './fields.ts';

export { fonts as fontList } from '../site/lib/theme/fonts.ts';
export { themeCss, themeList } from '../site/lib/theme/css.ts';

const names = <Item extends { name: string }>(list: readonly Item[]) => list.map(({ name }) => name) as [Item['name'], ...Array<Item['name']>];

const howToWrite = 'Such as #1e5aa8, rgb(30 90 168) or steelblue.';
const howToWriteZh = '例如 #1e5aa8、rgb(30 90 168) 或 steelblue。';

const colors = {
  accent: z.string().optional().meta(label(
    'Accent colour', `For buttons, links and your own name. PRISM makes it darker or lighter where it is hard to read. ${howToWrite}`,
    '强调色', `用于按钮、链接和作者本人的姓名，对比度不足时自动调整。${howToWriteZh}`, 'color')),
  background: z.string().optional().meta(label(
    'Background', `Colour of the page. Panels and lines are mixed from it. ${howToWrite}`,
    '背景色', `页面底色，色块和线条的颜色据此生成。${howToWriteZh}`, 'color')),
  text: z.string().optional().meta(label(
    'Text colour', `Colour of titles, from which the greys are mixed. ${howToWrite}`,
    '文字颜色', `标题颜色，各级灰色据此生成。${howToWriteZh}`, 'color')),
};

export const themeSchema = z.strictObject({
  name: z.enum(names(themes)).optional().meta(label(
    'Theme', 'The look of the site, each in light and dark. Everything below comes from it until you set it yourself.',
    '主题', '网站的整体外观，均包含浅色和深色模式。以下各项未填写时使用主题自带的设置。', 'theme')),
  ...colors,
  dark: z.strictObject(colors).optional().meta(label(
    'Colours in dark mode', 'The accent colour above also works in dark mode. Set it here only if you want another one there.',
    '深色模式的颜色', '强调色默认同时用于深色模式，需要不同颜色时在此设置。')),
  font: z.enum(names(fonts)).optional().meta(label(
    'Fonts', 'For headings and text. Nothing is loaded from other websites.',
    '字体', '标题和正文字体，均随网站提供，不从其他网站下载。', 'font')),
  radius: z.enum(['none', 'small', 'medium', 'large']).optional().meta(label(
    'Round corners', 'How round cards, buttons and your photo are.',
    '圆角', '卡片、按钮和头像的圆角大小。')),
  width: z.enum(['narrow', 'normal', 'wide']).optional().meta(label(
    'Page width', 'How much of a large screen the pages fill.',
    '页面宽度', '页面在大屏幕上的最大宽度。')),
  density: z.enum(['compact', 'normal', 'spacious']).optional().meta(label(
    'Spacing', 'How much room there is between things.',
    '疏密', '内容之间的留白。')),
  cards: z.enum(['raised', 'outlined', 'filled', 'plain']).optional().meta(label(
    'Cards', 'Look of papers, projects and posts: with a line and a shadow, with a line, on a colour, or without a box and with lines between them.',
    '卡片样式', '用于论文、项目和文章：raised 边框和阴影，outlined 仅边框，filled 底色，plain 无边框，以细线分隔。')),
  menu: z.enum(['tint', 'grey', 'underline', 'plain']).optional().meta(label(
    'Current menu entry', 'How the menu marks the page that is open: on a tint of the accent colour, on grey, underlined, or only darker.',
    '当前菜单项', '当前页面在菜单中的标示方式：tint 强调色浅底，grey 灰底，underline 下划线，plain 仅加深文字。')),
  mode: z.enum(['system', 'light', 'dark']).optional().meta(label(
    'Light or dark', 'What visitors see first. “system” follows their device.',
    '浅色或深色', '首次访问时的显示模式，system 跟随访客设备。')),
  switcher: z.boolean().optional().meta({ ...label(
    'Light and dark button', 'Shows a button to change between light and dark.',
    '深浅色按钮', '显示浅色和深色模式的切换按钮。'), usual: true }),
  css: z.string().optional().meta(label(
    'Your own CSS', 'File in content/ with your own styles. custom.css is used without being named here.',
    '自定义 CSS', 'content/ 中的样式文件，文件名为 custom.css 时无需填写。', 'file')),
}).meta(label('Look', 'Colours, fonts and shape of the whole site.', '外观', '全站的颜色、字体和形状。'));
