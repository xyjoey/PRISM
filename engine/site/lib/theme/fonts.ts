/** Fonts for headings and running text. Chinese characters come from the --han fonts of the stylesheet. */
interface Fonts {
  name: string;
  title: { en: string; zh: string };
  heading: string;
  body: string;
}

const system = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, var(--han-sans)";
const apple = "-apple-system, BlinkMacSystemFont, 'Inter Variable', 'Segoe UI', var(--han-sans)";
const inter = "'Inter Variable', Inter, var(--han-sans)";
const geist = "'Geist Variable', Geist, var(--han-sans)";
const grotesque = "'Helvetica Neue', Helvetica, 'Arial Nova', Arial, 'Nimbus Sans', var(--han-sans)";
const stix = "'STIX Two Text', var(--han-serif)";
const atkinson = "'Atkinson Hyperlegible Next', var(--han-sans)";

export const fonts = [
  {
    name: 'georgia',
    title: { en: 'Georgia headings, sans-serif text', zh: 'Georgia 标题（中文宋体），正文无衬线' },
    heading: 'Georgia, Gelasio, var(--han-serif)',
    body: system,
  },
  {
    name: 'source-serif',
    title: { en: 'Source Serif headings, sans-serif text', zh: 'Source Serif 标题（中文宋体），正文无衬线' },
    heading: "'Source Serif 4 Variable', 'Source Serif 4', var(--han-serif)",
    body: system,
  },
  {
    name: 'garamond',
    title: { en: 'Garamond headings, sans-serif text', zh: 'Garamond 标题（中文宋体），正文无衬线' },
    heading: "'EB Garamond Variable', 'EB Garamond', var(--han-serif)",
    body: system,
  },
  {
    name: 'palatino',
    title: { en: 'Palatino headings, sans-serif text', zh: 'Palatino 标题（中文楷体，设备上没有时用宋体），正文无衬线' },
    heading: "Palatino, 'Palatino Linotype', 'URW Palladio L', P052, 'Book Antiqua', var(--han-kai)",
    body: system,
  },
  {
    name: 'stix',
    title: { en: 'STIX, the serif of scientific journals, everywhere', zh: '全部用科技期刊的衬线体 STIX（中文宋体）' },
    heading: stix,
    body: stix,
  },
  {
    name: 'system',
    title: { en: 'The font of the device everywhere, such as San Francisco', zh: '全部用设备自带字体，例如苹果设备的 San Francisco（中文黑体）' },
    heading: apple,
    body: apple,
  },
  {
    name: 'inter',
    title: { en: 'Inter everywhere', zh: '全部用 Inter（中文黑体）' },
    heading: inter,
    body: inter,
  },
  {
    name: 'geist',
    title: { en: 'Geist everywhere', zh: '全部用 Geist（中文黑体）' },
    heading: geist,
    body: geist,
  },
  {
    name: 'helvetica',
    title: { en: 'Helvetica or Arial everywhere', zh: '全部用 Helvetica 或 Arial（中文黑体）' },
    heading: grotesque,
    body: grotesque,
  },
  {
    name: 'atkinson',
    title: { en: 'Atkinson Hyperlegible, made for easy reading, everywhere', zh: '全部用易读的 Atkinson Hyperlegible（中文黑体）' },
    heading: atkinson,
    body: atkinson,
  },
] as const satisfies Fonts[];

export type FontName = (typeof fonts)[number]['name'];
