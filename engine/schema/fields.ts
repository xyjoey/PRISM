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
}

/** Title and description of a field in English and in Chinese, for .meta(). */
export function label(title: string, description: string, zhTitle: string, zhDescription: string, control?: Control) {
  return { title, description, zh: { title: zhTitle, description: zhDescription }, ...(control && { control }) } satisfies FieldMeta;
}

/** Text that goes on the page as it is. A number without quotes, such as date = 2024, looks the same there. */
export const printed = () => z.union([z.string(), z.number()]);

/** Text and colour of the small labels on papers, cards and posts. For config.toml and all page files. */
export const badges = () => z.array(z.strictObject({
  name: printed().meta(label(
    'Name', 'What you write into the papers, such as Oral in badges = {Oral}.',
    '名称', '写在论文里的名称，例如 badges = {Oral} 里的 Oral。', 'text')),
  label: printed().optional().meta(label(
    'Text', 'Shown to visitors. The name if left empty.',
    '文字', '访客看到的文字。留空就用名称。', 'text')),
  color: z.string().optional().meta(label(
    'Colour', 'Such as green, or #0a7d4f. PRISM keeps it readable in light and dark.',
    '颜色', '例如 green 或 #0a7d4f。浅色和深色模式下都会保持清晰。')),
})).optional().meta(label('Badges', 'Text and colour of your badges. Badges that are not listed here work too.', '徽章', '各个徽章的文字和颜色。没列在这里的徽章也能用。'));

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
