import type { FontName } from './fonts.ts';

export type Radius = 'none' | 'small' | 'medium' | 'large';
export type Width = 'narrow' | 'normal' | 'wide';
export type Density = 'compact' | 'normal' | 'spacious';

/** The colours of a theme in light or in dark mode. All others are mixed from these. */
export interface Palette {
  background: string;
  text: string;
  accent: string;
  /** Text on the accent colour, where the look of the theme counts more than the highest contrast */
  onAccent?: string;
  /** Cards and input fields */
  surface: string;
  /** Cards on the home page, if they have a colour of their own */
  card?: string;
  /** The box next to the photo, if it is not like the cards */
  panel?: string;
  /** Small buttons and tags on cards, if the second grey would not stand out there */
  chip?: string;
  /** Five panels and lines, then four greys for text, from the weakest to the strongest. Only for a theme that does not want mixed ones. */
  greys?: string[];
}

/**
 * Cards of papers, projects and posts. "raised": with a line and a shadow. "outlined": with a line. "filled": with a
 * colour of their own. "plain": no box, only lines between them, as in a printed list.
 */
export type Cards = 'raised' | 'outlined' | 'filled' | 'plain';
/** The entry of the menu that is open: on a tint of the accent colour, on grey, underlined, or only darker than the others. */
export type Menu = 'tint' | 'grey' | 'underline' | 'plain';

export interface Theme {
  name: string;
  title: { en: string; zh: string };
  description: { en: string; zh: string };
  light: Palette;
  dark: Palette;
  font: FontName;
  radius: Radius;
  width: Width;
  density: Density;
  cards: Cards;
  menu: Menu;
  /** Buttons, tags and menu entries with round ends */
  pills: boolean;
  /** Links in running text have the accent colour, or the colour of the text and a line */
  links: 'accent' | 'underline';
  /** The line below the name: in the accent colour or in grey */
  role: 'accent' | 'grey';
  photo: 'rounded' | 'circle';
  headingWeight: number;
  /** Titles of papers and cards */
  titleWeight: number;
  /** 1 is the usual size */
  headingSize: number;
  /** Space between the letters of headings */
  headingTracking: string;
  /** Strength of all shadows. Without shadows, cards also stay where they are under the mouse. */
  shadow: number;
}

export const themes = [
  {
    name: 'classic',
    title: { en: 'Classic', zh: '经典' },
    description: { en: 'Navy and gold with Georgia headings. The look of PRISM since the first version.', zh: '深蓝与金色，Georgia 标题，PRISM 的经典外观。' },
    light: {
      background: '#fefffe', text: '#0f172a', accent: '#d4a562', onAccent: '#ffffff', surface: '#ffffff', card: '#f8fafc',
      panel: '#f1f5f9',
      greys: ['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8', '#64748b', '#475569', '#334155', '#1e293b'],
    },
    dark: {
      background: '#0f172a', text: '#f8fafc', accent: '#e4b976', onAccent: '#ffffff', surface: '#0f172a', card: '#1e293b', chip: '#2b384c',
      greys: ['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc'],
    },
    font: 'georgia', radius: 'medium', width: 'normal', density: 'normal', cards: 'raised', menu: 'tint', pills: false, links: 'accent', role: 'accent', photo: 'rounded',
    headingWeight: 700, titleWeight: 600, headingSize: 1, headingTracking: '0', shadow: 1,
  },
  {
    name: 'clay',
    title: { en: 'Clay', zh: '陶土' },
    description: { en: 'Ivory paper, near-black ink and a touch of clay, with calm serif headings.', zh: '象牙白底色，近黑文字，陶土色点缀，沉静的衬线标题。' },
    light: {
      background: '#faf9f5', text: '#141413', accent: '#d97757', onAccent: '#ffffff', surface: '#ffffff', card: '#f0eee6', chip: '#e4e1d6',
      greys: ['#f5f4ed', '#f0eee6', '#e3e1d7', '#d1cfc5', '#a9a79d', '#6b6a63', '#4d4c47', '#33322f', '#141413'],
    },
    dark: {
      background: '#1f1e1d', text: '#faf9f5', accent: '#d97757', onAccent: '#ffffff', surface: '#262624', card: '#2b2a28', chip: '#3b3a37',
      greys: ['#262624', '#30302e', '#41403d', '#57564f', '#7a7972', '#a9a79d', '#c8c6bd', '#e3e1d7', '#faf9f5'],
    },
    font: 'source-serif', radius: 'large', width: 'normal', density: 'normal', cards: 'filled', menu: 'grey', pills: false, links: 'underline', role: 'grey', photo: 'rounded',
    headingWeight: 500, titleWeight: 600, headingSize: 1.1, headingTracking: '-0.015em', shadow: 0,
  },
  {
    name: 'mono',
    title: { en: 'Mono', zh: '黑白' },
    description: { en: 'Black on white and nothing else: large plain headings, soft grey cards, round buttons.', zh: '纯粹的黑与白：醒目的无衬线标题，浅灰卡片，圆角按钮。' },
    light: {
      background: '#ffffff', text: '#0d0d0d', accent: '#0d0d0d', surface: '#ffffff', card: '#f7f7f7', chip: '#eaeaea',
      greys: ['#f9f9f9', '#f3f3f3', '#e6e6e6', '#cfcfcf', '#a3a3a3', '#696969', '#4a4a4a', '#2b2b2b', '#0d0d0d'],
    },
    dark: {
      background: '#0d0d0d', text: '#ffffff', accent: '#ffffff', surface: '#141414', card: '#191919', chip: '#2b2b2b',
      greys: ['#161616', '#1f1f1f', '#303030', '#474747', '#707070', '#a3a3a3', '#c9c9c9', '#e8e8e8', '#ffffff'],
    },
    font: 'geist', radius: 'large', width: 'normal', density: 'spacious', cards: 'filled', menu: 'plain', pills: true, links: 'underline', role: 'grey', photo: 'rounded',
    headingWeight: 600, titleWeight: 600, headingSize: 1.12, headingTracking: '-0.032em', shadow: 0,
  },
  {
    name: 'silver',
    title: { en: 'Silver', zh: '银灰' },
    description: { en: 'White cards that float on light grey, tight bold headings, a round photo and clear blue.', zh: '浅灰底上的白色卡片，紧凑有力的标题，圆形头像，清澈的蓝色。' },
    light: {
      background: '#f5f5f7', text: '#1d1d1f', accent: '#0071e3', surface: '#ffffff', card: '#ffffff', chip: '#e6e6eb',
      greys: ['#fafafc', '#ededf0', '#dcdce0', '#c6c6cb', '#98989d', '#66666b', '#48484c', '#333336', '#1d1d1f'],
    },
    dark: {
      background: '#000000', text: '#f5f5f7', accent: '#2997ff', surface: '#1c1c1e', card: '#1c1c1e', chip: '#2e2e31',
      greys: ['#161617', '#2a2a2d', '#38383b', '#515154', '#7c7c80', '#a1a1a6', '#c7c7cc', '#e5e5ea', '#f5f5f7'],
    },
    font: 'system', radius: 'large', width: 'normal', density: 'spacious', cards: 'filled', menu: 'plain', pills: true, links: 'accent', role: 'grey', photo: 'circle',
    headingWeight: 700, titleWeight: 600, headingSize: 1.12, headingTracking: '-0.022em', shadow: 1,
  },
  {
    name: 'indigo',
    title: { en: 'Indigo', zh: '靛蓝' },
    description: { en: 'Crisp white, deep navy text and an electric indigo. Almost black at night.', zh: '洁净的白底，深海军蓝文字，明亮的靛蓝色，深色模式接近纯黑。' },
    light: {
      background: '#ffffff', text: '#0a2540', accent: '#635bff', surface: '#ffffff', card: '#ffffff', panel: '#f6f9fc',
      greys: ['#f6f9fc', '#eff3f9', '#e0e7ef', '#c5d0dc', '#91a1b3', '#5a6b80', '#425466', '#2b4059', '#0a2540'],
    },
    dark: {
      background: '#0a0b0d', text: '#f7f8f8', accent: '#8b85ff', surface: '#111215', card: '#111215',
      greys: ['#101114', '#1a1b1f', '#292b31', '#3d4048', '#666a74', '#9296a1', '#b9bcc6', '#dcdee3', '#f7f8f8'],
    },
    font: 'inter', radius: 'medium', width: 'normal', density: 'normal', cards: 'raised', menu: 'tint', pills: false, links: 'accent', role: 'accent', photo: 'rounded',
    headingWeight: 650, titleWeight: 600, headingSize: 1.04, headingTracking: '-0.022em', shadow: 1,
  },
  {
    name: 'paper',
    title: { en: 'Paper', zh: '书页' },
    description: { en: 'Set like a printed journal: one serif, fine lines instead of boxes, a deep red.', zh: '如同印刷的期刊：通篇衬线体，以细线代替方框，点缀深红色。' },
    light: {
      background: '#fffffd', text: '#121212', accent: '#8c1c13', surface: '#fffffd', card: '#fffffd',
      greys: ['#faf9f6', '#f4f2ed', '#dfdcd4', '#c7c3b8', '#98948a', '#66625a', '#46433d', '#2b2925', '#121212'],
    },
    dark: {
      background: '#191817', text: '#f0ede6', accent: '#e8998f', surface: '#1f1e1c', card: '#1f1e1c',
      greys: ['#201f1d', '#2a2826', '#3b3936', '#524f4a', '#77736b', '#a6a197', '#c9c5bb', '#e2ded5', '#f0ede6'],
    },
    font: 'stix', radius: 'none', width: 'narrow', density: 'normal', cards: 'plain', menu: 'underline', pills: false, links: 'accent', role: 'grey', photo: 'rounded',
    headingWeight: 600, titleWeight: 600, headingSize: 1.06, headingTracking: '-0.005em', shadow: 0,
  },
  {
    name: 'ivy',
    title: { en: 'Ivy', zh: '常春藤' },
    description: { en: 'An old university in deep green with Garamond headings, and old gold at night.', zh: '古老学院的深绿色，Garamond 标题，深色模式点缀旧金色。' },
    light: {
      background: '#fdfdfa', text: '#14261d', accent: '#1f5f48', surface: '#ffffff', card: '#f5f7f2',
      greys: ['#f7f9f5', '#eff3ec', '#dbe3d9', '#bfcbbf', '#8b9d90', '#566a5d', '#3f5247', '#2a3b31', '#14261d'],
    },
    dark: {
      background: '#0f1a15', text: '#f1f4ec', accent: '#d8bd72', surface: '#16241d', card: '#16241d',
      greys: ['#14211a', '#1d2d25', '#2c4035', '#425a4c', '#6b8275', '#9eb2a5', '#c3d1c7', '#dee7df', '#f1f4ec'],
    },
    font: 'garamond', radius: 'small', width: 'normal', density: 'normal', cards: 'outlined', menu: 'underline', pills: false, links: 'accent', role: 'accent', photo: 'rounded',
    headingWeight: 600, titleWeight: 600, headingSize: 1.16, headingTracking: '-0.005em', shadow: 0,
  },
  {
    name: 'rosewood',
    title: { en: 'Rosewood', zh: '玫瑰木' },
    description: { en: 'Warm white with a muted wine red, soft shapes and light serif headings.', zh: '暖白底色配低饱和的酒红，柔和的圆角，轻盈的衬线标题。' },
    light: {
      background: '#fffdfc', text: '#2a1a1f', accent: '#9a3b57', surface: '#ffffff', card: '#faf4f3', chip: '#f1e5e4',
      greys: ['#fbf6f5', '#f6eeed', '#eadddc', '#d6c4c4', '#a98f93', '#775c62', '#57414a', '#3f2b33', '#2a1a1f'],
    },
    dark: {
      background: '#1b1417', text: '#f8f1f0', accent: '#e39cb0', surface: '#241b1f', card: '#261d21', chip: '#3b2d32',
      greys: ['#221a1d', '#2f2428', '#43353a', '#5c4a50', '#85717a', '#b5a2a8', '#d2c3c7', '#e9dedf', '#f8f1f0'],
    },
    font: 'source-serif', radius: 'large', width: 'normal', density: 'normal', cards: 'filled', menu: 'tint', pills: true, links: 'accent', role: 'accent', photo: 'circle',
    headingWeight: 400, titleWeight: 600, headingSize: 1.12, headingTracking: '-0.015em', shadow: 0.5,
  },
] as const satisfies Theme[];

export type ThemeName = (typeof themes)[number]['name'];
