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
    '强调色', `用于按钮、链接和你自己的名字。看不清的地方会自动调深或调浅。${howToWriteZh}`, 'color')),
  background: z.string().optional().meta(label(
    'Background', `Colour of the page. Panels and lines are mixed from it. ${howToWrite}`,
    '背景色', `页面的底色，色块和线条的颜色由它调出来。${howToWriteZh}`, 'color')),
  text: z.string().optional().meta(label(
    'Text colour', `Colour of titles, from which the greys are mixed. ${howToWrite}`,
    '文字颜色', `标题的颜色，深浅不同的灰色由它调出来。${howToWriteZh}`, 'color')),
};

export const themeSchema = z.strictObject({
  name: z.enum(names(themes)).optional().meta(label(
    'Theme', 'The look of the site, each in light and dark. Everything below comes from it until you set it yourself.',
    '主题', '网站的外观，每套都有浅色和深色。下面各项不填就用主题自带的。', 'theme')),
  ...colors,
  dark: z.strictObject(colors).optional().meta(label(
    'Colours in dark mode', 'The accent colour above also works in dark mode. Set it here only if you want another one there.',
    '深色模式的颜色', '上面的强调色在深色模式下也有效。想用别的颜色时再在这里填。')),
  font: z.enum(names(fonts)).optional().meta(label(
    'Fonts', 'For headings and text. Nothing is loaded from other websites.',
    '字体', '标题和正文的字体，都不需要从别的网站下载。', 'font')),
  radius: z.enum(['none', 'small', 'medium', 'large']).optional().meta(label(
    'Round corners', 'How round cards, buttons and your photo are.',
    '圆角', '卡片、按钮和头像的圆角大小。')),
  width: z.enum(['narrow', 'normal', 'wide']).optional().meta(label(
    'Page width', 'How much of a large screen the pages fill.',
    '页面宽度', '页面在大屏幕上占多宽。')),
  density: z.enum(['compact', 'normal', 'spacious']).optional().meta(label(
    'Spacing', 'How much room there is between things.',
    '疏密', '内容之间留多少空白。')),
  cards: z.enum(['raised', 'outlined', 'filled', 'plain']).optional().meta(label(
    'Cards', 'Look of papers, projects and posts: with a line and a shadow, with a line, on a colour, or without a box and with lines between them.',
    '卡片样式', '论文、项目和文章的样式：raised 边框加阴影，outlined 仅边框，filled 底色，plain 无方框、以细线分隔。')),
  menu: z.enum(['tint', 'grey', 'underline', 'text']).optional().meta(label(
    'Current menu entry', 'How the menu marks the page that is open: on a tint of the accent colour, on grey, underlined, or only darker.',
    '当前菜单项', '菜单标出当前页面的方式：tint 强调色浅底，grey 灰底，underline 下划线，text 仅加深文字。')),
  mode: z.enum(['system', 'light', 'dark']).optional().meta(label(
    'Light or dark', 'What visitors see first. “system” follows their device.',
    '浅色或深色', '访客第一次打开时看到的样子。“system”跟随访客的设备。')),
  switcher: z.boolean().optional().meta(label(
    'Light and dark button', 'Shows a button to change between light and dark.',
    '深浅色按钮', '显示切换浅色和深色的按钮。')),
  css: z.string().optional().meta(label(
    'Your own CSS', 'File in content/ with your own styles. custom.css is used without being named here.',
    '自己的 CSS', '放在 content/ 里的样式文件。文件名是 custom.css 时不用填。', 'file')),
}).meta(label('Look', 'Colours, fonts and shape of the whole site.', '外观', '整个网站的颜色、字体和形状。'));
