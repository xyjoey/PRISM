// Writes the lists of all fields for the Wiki from engine/schema. Run it after a change there: node docs/reference.ts
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import {
  aboutSchema, blogPageSchema, cardPageSchema, collaboratorsSchema, configSchema, entrySchema, fieldMeta, fontList, newsSchema,
  postSchema, publicationPageSchema, sectionsPageSchema, textPageSchema, themeList, unwrap, type Locale,
} from '../engine/schema/index.ts';
import { messages } from '../engine/site/lib/i18n/messages.ts';

type Fields = Record<string, z.ZodType>;

/** Lists that look the same in every file. They are explained once. */
const shared: Record<string, { en: string; zh: string }> = {
  sections: { en: 'Sections', zh: '区块' },
  items: { en: 'Items', zh: '条目' },
  links: { en: 'Links', zh: '链接' },
  buttons: { en: 'Buttons of papers', zh: '论文按钮' },
};

const words = {
  en: {
    intro: 'All fields that PRISM knows, file by file. This page is made from the same list that `npm run check` uses. Fields marked with * are needed, all others can be left out.',
    language: '**English** · [中文](全部字段)',
    head: '| Field | What it is | Value |\n| --- | --- | --- |',
    profilesHead: '| Profiles | Value |\n| --- | --- |', linksNote: 'In `links = [...]` or in blocks such as `[[sections.links]]`.',
    text: 'text', number: 'number', list: 'list', blocks: 'blocks', table: 'block', or: 'or', isOn: '`true` (default) or `false`',
    settings: 'Settings of the site', home: 'Home page', pages: 'Pages', everywhere: 'Parts of pages', other: 'Other files', papers: 'Papers', posts: 'Posts',
    words: 'Words of the interface', wordsHead: '| Name | English | Chinese |\n| --- | --- | --- |',
    wordsIntro: 'Put your own words below `[text]`, for example `profile.like = "Say hi"`: in `content/config.toml` for the main language, and in `content_<locale>/config.toml` for each other one. Keep what is in braces, such as `{count}`.',
    themes: 'Themes', themesHead: '| Name | Look |\n| --- | --- |', fonts: 'Fonts', fontsHead: '| Name | Letters |\n| --- | --- |',
    postNote: 'Between two lines `---` at the top of a `.md` file in the folder of the blog.',
    paperNote: 'Fields of an entry in the `.bib` file. All other fields are kept in the BibTeX that visitors can copy.',
  },
  zh: {
    intro: '本页按文件列出 PRISM 支持的全部字段，与 `npm run check` 使用同一份清单。标有 * 的字段为必填，其余均可省略。',
    language: '[English](All-fields) · **中文**',
    head: '| 字段 | 作用 | 值 |\n| --- | --- | --- |',
    profilesHead: '| 个人主页 | 值 |\n| --- | --- |', linksNote: '写作 `links = [...]`，或使用单独的块，例如 `[[sections.links]]`。',
    text: '文字', number: '数字', list: '列表', blocks: '多个块', table: '一个块', or: '或', isOn: '`true`（默认）或 `false`',
    settings: '网站设置', home: '首页', pages: '页面', everywhere: '页面内容', other: '其他文件', papers: '论文', posts: '文章',
    words: '界面文字', wordsHead: '| 名称 | 英文 | 中文 |\n| --- | --- | --- |',
    wordsIntro: '在 `[text]` 中填写自定义文字，例如 `profile.like = "打个招呼"`。默认语言填写在 `content/config.toml` 中，其他语言填写在相应的 `content_<locale>/config.toml` 中。请保留花括号中的内容，例如 `{count}`。',
    themes: '主题', themesHead: '| 名称 | 外观 |\n| --- | --- |', fonts: '字体', fontsHead: '| 名称 | 字体 |\n| --- | --- |',
    postNote: '位于博客文件夹中 `.md` 文件开头的两行 `---` 之间。',
    paperNote: '`.bib` 文件中论文条目的字段。其他字段保留在访客复制的 BibTeX 中。',
  },
};

/** Address of a heading, as GitHub makes it. */
export const anchorOf = (heading: string) => heading.toLowerCase().replace(/[^\p{L}\p{N}\p{M} _-]/gu, '').replaceAll(' ', '-');

function reference(locale: Locale): string {
  const word = words[locale];
  const inWords = (meta: { title: string; description: string; zh: { title: string; description: string } }) => (locale === 'zh' ? meta.zh : meta);
  // Markdown in the descriptions is an example of what to write, and the Wiki makes links from double brackets
  const plain = (text: string) => text.replace(/\[[^\][]+\]\(https?:[^)]+\)|\[\[\w+\]\]|(\*+)[^* ]+\1/g, '`$&`').replace(/( )\*( )/g, '$1`*`$2').replace(/\|/g, '\\|').replace(/</g, '&lt;');
  const codes = (names: string[]) => names.map((name) => `\`${name}\``).join(locale === 'zh' ? '、' : ', ');
  const nameOf = (name: string) => shared[name][locale];

  const isBlocks = (schema: z.ZodType) => schema instanceof z.ZodArray && unwrap(schema.element as z.ZodType) instanceof z.ZodObject;

  function valueOf(name: string, field: z.ZodType): string {
    const schema = unwrap(field);
    if (isBlocks(schema)) return Object.hasOwn(shared, name) ? `[${nameOf(name)}](#${anchorOf(nameOf(name))})` : word.blocks;
    if (schema instanceof z.ZodArray) return schema.element instanceof z.ZodEnum ? `${word.list}${locale === 'zh' ? '：' : ': '}${valueOf(name, schema.element)}` : word.list;
    if (schema instanceof z.ZodObject) return word.table;
    if (schema instanceof z.ZodEnum) return codes(schema.options as string[]);
    if (schema instanceof z.ZodLiteral) return `\`${schema.value}\``;
    if (schema instanceof z.ZodBoolean) return fieldMeta(field)?.usual ? word.isOn : `\`true\` ${word.or} \`false\``;
    if (schema instanceof z.ZodNumber) return word.number;
    if (schema instanceof z.ZodRecord) return word.table;
    return word.text;
  }

  function table(fields: Fields, isShown: (name: string) => boolean = () => true): string {
    const rows = Object.entries(fields).filter(([name, field]) => isShown(name) && !fieldMeta(field)?.movedTo).map(([name, field]) => {
      const meta = fieldMeta(field)!;
      const { title, description } = inWords(meta);
      const only = meta.onlyFor ? (locale === 'zh' ? `仅用于 ${codes(meta.onlyFor)}。` : ` Only for ${codes(meta.onlyFor)}.`) : '';
      return `| \`${name}\`${field instanceof z.ZodOptional ? '' : ' *'} | **${plain(title)}**${locale === 'zh' ? '：' : '. '}${plain(description)}${only} | ${valueOf(name, field)} |`;
    });
    return `${word.head}\n${rows.join('\n')}`;
  }

  /** Profiles on other websites all work the same way, so one line is enough for those with the same explanation. */
  function profiles(fields: Fields): string {
    const groups = Map.groupBy(Object.entries(fields), ([, field]) => inWords(fieldMeta(field)!).description);
    const rows = [...groups].map(([description, group]) => `| ${group.map(([name, field]) => `\`${name}\` (${inWords(fieldMeta(field)!).title})`).join(locale === 'zh' ? '、' : ', ')} | ${plain(description)} |`);
    return `${word.profilesHead}\n${rows.join('\n')}`;
  }

  const shapeOf = (schema: z.ZodType): Fields => {
    const inner = unwrap(schema);
    return (inner instanceof z.ZodArray ? (unwrap(inner.element as z.ZodType) as z.ZodObject).shape : (inner as z.ZodObject).shape) as Fields;
  };

  const sections = shapeOf(sectionsPageSchema.shape.sections);
  const items = shapeOf(sections.items);

  /** A block of a file with the blocks in it, such as [theme] and [theme.dark]. What it shares with items is explained there. */
  function block(name: string, field: z.ZodType): string[] {
    const { title, description } = inWords(fieldMeta(field)!);
    const fields = shapeOf(field);
    const heading = isBlocks(unwrap(field)) ? `[[${name}]]` : `[${name}]`;
    const inner = Object.entries(fields).filter(([, part]) => unwrap(part) instanceof z.ZodObject);
    const contacts = Object.entries(fields).filter(([, part]) => fieldMeta(part)?.control === 'contact');
    return [
      `### ${title} \`${heading}\``, plain(description),
      table(fields, (part) => fields[part] !== items[part] && ![...inner, ...contacts].some(([other]) => other === part)),
      ...(contacts.length > 0 ? [profiles(Object.fromEntries(contacts))] : []),
      ...inner.flatMap(([innerName, part]) => block(`${name}.${innerName}`, part)),
    ];
  }

  function page(schema: z.ZodObject): string[] {
    const { title, description } = inWords(fieldMeta(schema)!);
    return [`### ${title}${schema.shape.type ? ` \`type = "${(unwrap(schema.shape.type as z.ZodType) as z.ZodLiteral).value}"\`` : ''}`, plain(description), table(schema.shape as Fields)];
  }

  const part = (name: string, schema: z.ZodType, note?: string) => [`### ${nameOf(name)}`, note ?? plain(inWords(fieldMeta(schema)!).description), table(shapeOf(schema))];

  function* texts(en: object, zh: object, before = ''): Generator<string> {
    for (const [name, text] of Object.entries(en)) {
      const other = (zh as Record<string, unknown>)[name];
      if (typeof text === 'object') yield* texts(text, other as object, `${before}${name}.`);
      else yield `| \`${before}${name}\` | ${plain(text)} | ${plain(String(other))} |`;
    }
  }

  const settings = configSchema.shape as unknown as Fields;
  const about = aboutSchema.shape;

  return `${[
    word.language, word.intro,
    `## ${word.settings}`, '`content/config.toml`',
    ...Object.entries(settings).filter(([name, field]) => name !== 'text' && !fieldMeta(field)?.movedTo).flatMap(([name, field]) => block(name, field)),
    `### ${word.themes}`, `${word.themesHead}\n${themeList.map(({ name, title, description }) => `| \`${name}\` | **${title[locale]}**${locale === 'zh' ? '：' : '. '}${description[locale]} |`).join('\n')}`,
    `### ${word.fonts}`, `${word.fontsHead}\n${fontList.map(({ name, title }) => `| \`${name}\` | ${title[locale]} |`).join('\n')}`,
    `## ${word.home}`, '`content/about.toml`', table(about as unknown as Fields, (name) => name !== 'profile'), ...block('profile', about.profile),
    `## ${word.pages}`, ...[sectionsPageSchema, textPageSchema, cardPageSchema, publicationPageSchema, blogPageSchema].flatMap((schema) => page(schema)),
    `## ${word.everywhere}`,
    ...part('sections', sectionsPageSchema.shape.sections), ...part('items', sections.items), ...part('links', sections.links, word.linksNote),
    ...part('buttons', publicationPageSchema.shape.buttons),
    `## ${word.papers}`, word.paperNote, table(entrySchema.shape as unknown as Fields),
    `## ${word.posts}`, word.postNote, table(postSchema.shape as unknown as Fields),
    `## ${word.other}`, ...[...block('news', newsSchema.shape.news), ...block('people', collaboratorsSchema.shape.people)].map((text) => text.replace('`[[news]]`', '`[[news]]` (news.toml)').replace('`[[people]]`', '`[[people]]` (collaborators.toml)')),
    `## ${word.words}`, word.wordsIntro, `${word.wordsHead}\n${[...texts(messages.en, messages.zh)].join('\n')}`,
  ].join('\n\n')}\n`;
}

/** The pages of the Wiki by file name. */
export const referencePages = (): Record<string, string> => ({ 'All-fields.md': reference('en'), '全部字段.md': reference('zh') });

if (process.argv[1] === import.meta.filename) {
  for (const [name, text] of Object.entries(referencePages())) fs.writeFileSync(path.join(import.meta.dirname, 'wiki', name), text);
}
