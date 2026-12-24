/** Fonts for headings and running text. Chinese characters come from the --han fonts of the stylesheet. */
interface Fonts {
  name: string;
  title: { en: string; zh: string };
  heading: string;
  body: string;
}

const system = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, var(--han-sans)";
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
