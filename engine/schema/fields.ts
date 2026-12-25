import { z } from 'zod';

/** Which control a form shows. Given only where the type of a field does not say it. */
export type Control = 'text' | 'longtext' | 'markdown' | 'date' | 'email' | 'link' | 'contact' | 'image' | 'icon' | 'file' | 'html' | 'color' | 'font' | 'theme';

export interface FieldMeta {
  title: string;
  description: string;
  zh: { title: string; description: string };
  control?: Control;
  /** PRISM accepts the field but shows it nowhere. This is the place to use instead, and forms leave the field out. */
  movedTo?: string;
  /** Kinds of section that use the field. The others ignore it, and forms leave it out. */
  onlyFor?: string[];
  /** What a list of fixed choices means when it is left out, or that a switch is on then */
  usual?: string[] | true;
  /** The smallest and the largest number of a percentage, where 100 is the usual size */
  percent?: [min: number, max: number];
}

/** Title and description of a field in English and in Chinese, for .meta(). */
export function label(title: string, description: string, zhTitle: string, zhDescription: string, control?: Control) {
  return { title, description, zh: { title: zhTitle, description: zhDescription }, ...(control && { control }) } satisfies FieldMeta;
}

/** Text that goes on the page as it is. A number without quotes, such as date = 2024, looks the same there. */
export const printed = () => z.union([z.string(), z.number()]);

/** Text and colour of the small labels on papers, cards and posts. */
export const badges = () => z.array(z.strictObject({
  name: printed().meta(label(
    'Name', 'What you write into the papers, such as Oral in badges = {Oral}.',
    '名称', '论文中填写的名称，例如 badges = {Oral} 中的 Oral。', 'text')),
  label: printed().optional().meta(label(
    'Text', 'Shown to visitors. The name if left empty.',
    '文字', '访客看到的文字，留空时使用名称。', 'text')),
  color: z.string().optional().meta(label(
    'Colour', 'Such as green, or #0a7d4f. PRISM keeps it readable in light and dark.',
    '颜色', '例如 green 或 #0a7d4f。自动适配浅色和深色模式。')),
})).optional().meta(label('Badges', 'Text and colour of the badges on papers, cards and posts. Badges that are not listed here work too.', '徽章', '论文、卡片和文章上徽章的文字和颜色。未列出的徽章同样可用。'));

/** The schema inside .optional(). */
export function unwrap(schema: z.ZodType): z.ZodType {
  return schema instanceof z.ZodOptional ? unwrap(schema.unwrap() as z.ZodType) : schema;
}

export function fieldMeta(schema: z.ZodType): FieldMeta | undefined {
  const meta = schema.meta() as FieldMeta | undefined;
  return meta ?? (schema instanceof z.ZodOptional ? fieldMeta(schema.unwrap() as z.ZodType) : undefined);
}

export type Path = Array<string | number>;

/** Every field of the data that the schema knows, with its place and what a form knows about it. */
export function* walkFields(schema: z.ZodType, value: unknown, path: Path = []): Generator<{ path: Path; value: unknown; meta?: FieldMeta }> {
  const inner = unwrap(schema);

  if (inner instanceof z.ZodArray && Array.isArray(value)) {
    for (const [index, item] of value.entries()) yield* walkFields(inner.element as z.ZodType, item, [...path, index]);
  } else if (inner instanceof z.ZodObject && typeof value === 'object' && value !== null) {
    for (const [key, field] of Object.entries(inner.shape as Record<string, z.ZodType>)) {
      if (Object.hasOwn(value, key)) yield* walkFields(field, (value as Record<string, unknown>)[key], [...path, key]);
    }
  } else {
    yield { path, value, meta: fieldMeta(schema) };
  }
}

/** Label, address and icon of a link. The same everywhere: under the photo, in cards, in the footer. */
export const linkFields = {
  label: printed().optional().meta(label(
    'Text', 'Name of the link, such as Code. The address if left empty.',
    '文字', '链接名称，例如“代码”。留空时显示网址。', 'text')),
  url: z.string().meta(label(
    'Address', 'A web address, a page of this site such as /cv, or a file in public/ such as /slides.pdf.',
    '地址', '网址、站内页面（例如 /cv）或 public/ 中的文件（例如 /slides.pdf）。', 'link')),
  icon: printed().optional().meta(label(
    'Icon', 'A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg.',
    '图标', 'v0.lucide.dev/icons 中的名称、品牌标志（例如 bluesky、zhihu）、表情符号，或图片（例如 /icons/lab.svg）。', 'icon')),
};

export const links = (title: string, text: string, zhTitle: string, zhText: string) =>
  z.array(z.strictObject(linkFields)).optional().meta(label(title, text, zhTitle, zhText));

/** The badges of one thing. Their colours are in [[badges]]. */
export const badgeNames = z.array(printed()).optional().meta(label(
  'Badges', 'Coloured words next to the title, such as Best Demo. [[badges]] in config.toml gives them a colour.',
  '徽章', '标题旁的彩色标签，例如“最佳演示”。颜色在 config.toml 的 [[badges]] 中设置。'));
