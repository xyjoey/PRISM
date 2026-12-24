import fc from 'fast-check';
import { plainText } from './random.ts';

/** Random TOML files as people write them. `blocks` are the texts of [[entry]] blocks, `notes` the comments between blocks. */
export interface TomlFile {
  text: string;
  blocks: Record<string, string[]>;
  notes: string[];
}

const basic = (text: string) => JSON.stringify(text).replaceAll('\u007f', '\\u007f');
const isRaw = (text: string) => !/[\u0000-\u001f\u007f]/.test(text.replaceAll('\t', ''));

const rawString = fc.tuple(plainText, fc.nat(5)).map(([text, style]) => {
  if (style === 0 && isRaw(text) && !text.includes("'")) return `'${text}'`;
  if (style === 1 && isRaw(text) && !text.includes("'")) return `'''\n${text}\n  second line'''`;
  if (style === 2 && isRaw(text) && !/["\\]/.test(text)) return `"""\n${text}\n\n# not a comment\n[[news]]\n"""`;
  if (style === 3 && isRaw(text) && !/["\\]/.test(text)) return `"""${text} \\\n    joined"""`;
  return basic(text);
});

const rawScalar = fc.oneof(
  { weight: 5, arbitrary: rawString },
  { weight: 3, arbitrary: fc.constantFrom('true', 'false', '0', '42', '-7', '+3', '1_000', '0xff', '1.0', '6.5e-3', '2024-05-01', '2024-05-01T10:20:30Z', '2024-05-01 10:20:30+08:00', '2024-05-01T10:20:30.5', '10:20:30', 'inf') },
);

const inlineTable = fc
  .tuple(fc.uniqueArray(fc.constantFrom('label', 'url', '"odd key"', 'n'), { minLength: 0, maxLength: 3 }), fc.array(rawScalar.filter((raw) => !raw.includes('\n')), { minLength: 4, maxLength: 4 }), fc.boolean())
  .map(([keys, values, tight]) => (keys.length === 0 ? '{}' : tight ? `{${keys.map((key, i) => `${key}=${values[i]}`).join(',')}}` : `{ ${keys.map((key, i) => `${key} = ${values[i]}`).join(', ')} }`));

const rawArray = fc
  .tuple(fc.oneof(fc.array(rawScalar.filter((raw) => !raw.includes('\n')), { maxLength: 4 }), fc.array(inlineTable, { minLength: 1, maxLength: 3 })), fc.nat(5), fc.boolean())
  .map(([items, style, trailing]) => {
    const end = trailing && items.length > 0 ? ',' : '';
    if (items.length === 0) return style === 0 ? '[ ]' : style === 1 ? '[\n  # none yet\n]' : '[]';
    if (style === 0) return `[ ${items.join(' , ')}${end} ]`;
    if (style === 1) return `[\n${items.map((item, i) => `  # about ${i}\n  ${item}${i < items.length - 1 ? ',' : end} # behind, ${i}\n`).join('\n')}  # last\n]`;
    if (style === 2) return `[\n    ${items.join(',\n    ')}${end}\n  ]`;
    if (style === 3) return `[${items.join(',\n  ')}${end}]`;
    return `[${items.join(', ')}${end}]`;
  });

const rawValue = fc.oneof({ weight: 6, arbitrary: rawScalar }, { weight: 2, arbitrary: rawArray }, { weight: 1, arbitrary: inlineTable });

const KEYS = ['title', 'type', 'date', 'content', 'tags', 'limit', '"two words"', "'标题'", 'enabled'];

interface Shape {
  indent: string;
  equals: string;
  gap: string;
}

const shape: fc.Arbitrary<Shape> = fc.record({
  indent: fc.constantFrom('', '', '', '  ', '\t'),
  equals: fc.constantFrom(' = ', ' = ', '=', '   = '),
  gap: fc.constantFrom('\n', '\n', '', '\n\n', '  \n'),
});

const body = (minLength: number, prefix = '') =>
  fc
    .tuple(fc.uniqueArray(fc.constantFrom(...KEYS), { minLength, maxLength: 5 }), fc.array(fc.tuple(rawValue, fc.nat(7)), { minLength: 5, maxLength: 5 }), shape)
    .map(([keys, values, { indent, equals }]) =>
      keys
        .map((key, i) => {
          const [value, extra] = values[i];
          const above = extra === 0 ? `${indent}# about this key\n` : extra === 1 ? `\n${indent}# aside\n\n` : extra === 2 ? '\n' : '';
          return `${above}${indent}${prefix}${key}${equals}${value}${extra === 3 ? ' # behind "it", x = 1' : ''}\n`;
        })
        .join(''),
    );

const dottedPairs = fc.constantFrom('look.', 'look.dark.').chain((prefix) => body(1, prefix));

const subTable = (path: string) =>
  fc.option(
    fc.oneof(
      body(0).map((pairs) => `[${path}.meta]\n${pairs}`),
      fc.array(body(1), { minLength: 1, maxLength: 3 }).map((entries) => entries.map((pairs) => `[[${path}.files]]\n${pairs}`).join('\n')),
      body(1).map((pairs) => `[${path}.deep.er]\n${pairs}`),
    ),
    { freq: 3, nil: '' },
  );

const entry = (list: string) =>
  fc.tuple(body(0), subTable(list), fc.nat(4)).map(([pairs, sub, extra]) => {
    const above = extra === 0 ? '# above this entry\n' : extra === 1 ? '# two lines\n# above\n' : '';
    return `${above}[[${list}]]${extra === 2 ? ' # behind' : ''}\n${pairs}${sub && `\n${sub}`}`;
  });

const list = fc.constantFrom('news', 'items', '"my list"').chain((name) =>
  fc.record({ name: fc.constant(name), entries: fc.array(entry(name), { minLength: 1, maxLength: 5 }), gaps: fc.array(fc.tuple(shape, fc.nat(5)), { minLength: 5, maxLength: 5 }) }),
);

const table = fc.tuple(fc.constantFrom('site', 'author', 'i18n', 'social'), body(0), fc.option(body(0), { freq: 3, nil: undefined })).map(([name, pairs, labels]) => ({
  name,
  text: `[${name}]\n${pairs}${labels === undefined ? '' : `\n[${name}.labels]\n${labels}`}`,
}));

const byName = { selector: (part: { name: string }) => part.name };

export const tomlFile: fc.Arbitrary<TomlFile> = fc
  .record({
    top: fc.option(fc.constantFrom('# My site\n', '#:schema ./x.json\n', '# My site\n\n', '\n\n'), { nil: '' }),
    root: fc.option(body(0), { nil: '' }),
    dotted: fc.option(dottedPairs, { freq: 4, nil: '' }),
    tables: fc.uniqueArray(table, { ...byName, maxLength: 2 }),
    lists: fc.uniqueArray(list, { ...byName, maxLength: 2 }),
    listsFirst: fc.boolean(),
    newline: fc.constantFrom('\n', '\n', '\r\n'),
    bom: fc.constantFrom('', '', '\uFEFF'),
    unfinished: fc.boolean(),
  })
  .map((parts) => {
    const notes: string[] = [];
    const blocks: Record<string, string[]> = {};
    const encode = (text: string) => text.replaceAll('\n', parts.newline);

    const lists = parts.lists.map(({ name, entries, gaps }) => {
      blocks[name.replaceAll('"', '')] = entries.map(encode);
      return entries
        .map((text, i) => {
          if (i === 0) return text;
          const [{ gap }, extra] = gaps[i];
          if (extra > 0) return gap + text;
          notes.push(`# == ${name} part ${i} ==`);
          return `\n${notes[notes.length - 1]}\n\n${text}`;
        })
        .join('');
    });
    const tables = parts.tables.map(({ text }) => text);
    const sections = parts.listsFirst ? [...lists, ...tables] : [...tables, ...lists];
    const text = encode(parts.top + [parts.root + parts.dotted, ...sections].filter(Boolean).join('\n'));
    return { text: parts.bom + (parts.unfinished ? text.replace(/(\r?\n)+$/, '') : text), blocks, notes };
  });
