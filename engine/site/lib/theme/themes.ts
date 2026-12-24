import type { FontName } from './fonts.ts';

export type Radius = 'none' | 'small' | 'medium' | 'large';
export type Width = 'narrow' | 'normal' | 'wide';
export type Density = 'compact' | 'normal' | 'spacious';

/** The colours of a theme in light or in dark mode. All others are mixed from these. */
export interface Palette {
  background: string;
  text: string;
  accent: string;
  /** Cards and input fields */
  surface: string;
  /** Cards on the home page, if they have a colour of their own */
  card?: string;
  /** Five panels and lines, then four greys for text, from the weakest to the strongest. Only for a theme that does not want mixed ones. */
  greys?: string[];
}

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
  headingWeight: number;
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
    description: { en: 'Navy and gold with Georgia headings. The look of PRISM since the first version.', zh: '深蓝配金色，Georgia 标题。PRISM 一直以来的样子。' },
    light: {
      background: '#fefffe', text: '#0f172a', accent: '#d4a562', surface: '#ffffff', card: '#f8fafc',
      greys: ['#f8fafc', '#f1f5f9', '#e2e8f0', '#cbd5e1', '#94a3b8', '#64748b', '#475569', '#334155', '#1e293b'],
    },
    dark: {
      background: '#0f172a', text: '#f8fafc', accent: '#e4b976', surface: '#0f172a', card: '#1e293b',
      greys: ['#0f172a', '#1e293b', '#334155', '#475569', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0', '#f8fafc'],
    },
    font: 'georgia', radius: 'medium', width: 'normal', density: 'normal', headingWeight: 700, headingSize: 1, headingTracking: '0', shadow: 1,
  },
  {
    name: 'paper',
    title: { en: 'Paper', zh: '论文' },
    description: { en: 'Like a printed article: black serif text on white, thin lines, dark red links.', zh: '像一篇印好的论文：白底黑字的衬线体，细线，深红色链接。' },
    light: { background: '#ffffff', text: '#000000', accent: '#a31621', surface: '#ffffff' },
    dark: { background: '#1c1b1a', text: '#ece8e1', accent: '#f0958b', surface: '#1c1b1a' },
    font: 'stix', radius: 'none', width: 'narrow', density: 'normal', headingWeight: 700, headingSize: 1, headingTracking: '0', shadow: 0,
  },
  {
    name: 'modern',
    title: { en: 'Modern', zh: '现代' },
    description: { en: 'Large sans-serif headings, plain grey panels and a strong blue, like a Swiss poster.', zh: '醒目的无衬线大标题，素净的灰色块，配一点鲜明的蓝色，像瑞士海报。' },
    light: { background: '#ffffff', text: '#0b0b0b', accent: '#0a3cff', surface: '#f5f5f5' },
    dark: { background: '#000000', text: '#fafafa', accent: '#7c9bff', surface: '#141414' },
    font: 'helvetica', radius: 'small', width: 'wide', density: 'spacious', headingWeight: 700, headingSize: 1.2, headingTracking: '-0.03em', shadow: 0,
  },
  {
    name: 'blackboard',
    title: { en: 'Blackboard', zh: '黑板' },
    description: { en: 'Chalk on a green board in dark mode, green ink on white in light mode. Palatino headings.', zh: '深色时是绿色黑板上的粉笔字，浅色时是白纸上的绿墨水。标题用 Palatino，设备上有楷体时中文用楷体。' },
    light: { background: '#fdfefc', text: '#14261e', accent: '#1f6f50', surface: '#ffffff' },
    dark: { background: '#1d3029', text: '#f3f5ec', accent: '#f4d982', surface: '#243a32' },
    font: 'palatino', radius: 'small', width: 'normal', density: 'normal', headingWeight: 700, headingSize: 1, headingTracking: '0', shadow: 0.6,
  },
  {
    name: 'iris',
    title: { en: 'Iris', zh: '鸢尾' },
    description: { en: 'White cards on a pale violet ground, round corners, and letters made for easy reading.', zh: '淡紫底色上的白色卡片，圆角更大，用专为易读设计的字体。' },
    light: { background: '#f3f1f8', text: '#25213a', accent: '#6a4fb3', surface: '#ffffff' },
    dark: { background: '#1b1928', text: '#efecf7', accent: '#bda9f2', surface: '#262338' },
    font: 'atkinson', radius: 'large', width: 'normal', density: 'spacious', headingWeight: 700, headingSize: 1, headingTracking: '-0.01em', shadow: 0.8,
  },
] as const satisfies Theme[];

export type ThemeName = (typeof themes)[number]['name'];
