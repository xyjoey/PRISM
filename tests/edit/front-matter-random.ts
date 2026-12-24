import fc from 'fast-check';

/** Random posts with YAML settings as people write them. `lines` are the lines of single-line settings, by name. */
export interface PostFile {
  text: string;
  body: string;
  lines: Record<string, string>;
  notes: string[];
}

const scalar = fc.constantFrom('Hello', '"Hello: world"', "'it''s'", '中文标题', '2024-05-01', 'true', '3', '1.5', '""', '~', 'a, b', 'https://a.b/c#d', '"a # b"', '"tab\\t\\u4e2d"', 'null');
const flowItem = fc.constantFrom('a', '"b, c"', "'d'", '中文', '1', 'x y');
const flowSeq = fc.tuple(fc.array(flowItem, { maxLength: 4 }), fc.nat(3)).map(([items, style]) => (style === 0 ? `[ ${items.join(' , ')} ]` : style === 1 && items.length > 0 ? `[\n    ${items.join(',\n    ')}\n  ]` : `[${items.join(', ')}]`));
const flowMap = fc.array(flowItem, { minLength: 2, maxLength: 2 }).map(([a, b]) => `{ label: ${a}, url: ${b} }`);

const blockSeq = fc.tuple(fc.array(fc.oneof({ weight: 3, arbitrary: scalar }, { weight: 1, arbitrary: flowMap }, { weight: 1, arbitrary: fc.constant('label: PDF\n#url: /a.pdf # link') }), { minLength: 1, maxLength: 4 }), fc.constantFrom('', '  ', '    '), fc.nat(5)).map(([items, indent, extra]) =>
  items.map((item, i) => `\n${extra === i ? `${indent}# item note\n` : ''}${indent}- ${item.replaceAll('#url', `${indent}  url`)}`).join(''),
);
const blockMap = fc.tuple(fc.array(scalar, { minLength: 2, maxLength: 2 }), fc.constantFrom('  ', '    ')).map(([[a, b], indent]) => `\n${indent}src: ${a} # small\n${indent}alt: ${b}`);
const blockText = fc.constantFrom(' |\n  two\n  lines', ' |-\n  # not a comment\n\n  text', ' >\n  folded\n  text');

const value = fc.oneof(
  { weight: 5, arbitrary: scalar.map((text) => ` ${text}`) },
  { weight: 2, arbitrary: flowSeq.map((text) => ` ${text}`) },
  { weight: 1, arbitrary: flowMap.map((text) => ` ${text}`) },
  { weight: 2, arbitrary: blockSeq },
  { weight: 1, arbitrary: blockMap },
  { weight: 1, arbitrary: blockText },
  { weight: 1, arbitrary: fc.constant('') },
);

const NAMES = ['title', 'date', 'tags', 'draft', 'cover', '"odd key"', '摘要'];

export const postFile: fc.Arbitrary<PostFile> = fc
  .record({
    names: fc.uniqueArray(fc.constantFrom(...NAMES), { maxLength: 6 }),
    values: fc.array(fc.tuple(value, fc.nat(9)), { minLength: 6, maxLength: 6 }),
    without: fc.nat(7),
    body: fc.constantFrom('', 'Text\n', '\n# Title\n\ntext\n\n---\n\nend\n', '\n---\na: b\n---\n'),
    newline: fc.constantFrom('\n', '\n', '\r\n'),
    bom: fc.constantFrom('', '', '\uFEFF'),
    unfinished: fc.boolean(),
  })
  .map(({ names, values, without, body, newline, bom, unfinished }) => {
    const encode = (text: string) => text.replaceAll('\n', newline);
    const lines: PostFile['lines'] = {};
    const notes: string[] = [];
    const settings = names.map((name, i) => {
      const [text, extra] = values[i];
      const above = extra < 2 ? `# note ${i}\n` : extra === 2 ? `\n# note ${i}\n\n` : extra === 3 ? '\n' : '';
      if (extra < 3) notes.push(`# note ${i}`);
      const line = `${name}:${text}${extra === 4 && !text.includes('\n') ? ' # behind' : ''}`;
      if (!text.includes('\n')) lines[name.replaceAll('"', '')] = line;
      return `${above}${line}\n`;
    });
    const hasSettings = without > 0;
    const page = encode(hasSettings ? body : body.replace(/^\n---[^]*/, 'Text\n'));
    const text = (hasSettings ? encode(`---\n${settings.join('')}---\n`) : '') + page;
    const cut = (part: string) => (unfinished ? part.replace(/\r?\n$/, '') : part);
    return { text: bom + cut(text), body: cut(page), lines: hasSettings ? lines : {}, notes: hasSettings ? notes : [] };
  });

/** A list of links with comments in many places. Each comment ends in the number of its item. */
export const linkList = fc
  .record({
    items: fc.array(fc.record({ above: fc.boolean(), behind: fc.boolean(), below: fc.boolean(), blank: fc.nat(4), isText: fc.nat(3) }), { minLength: 1, maxLength: 5 }),
    indent: fc.constantFrom('', '  '),
    newline: fc.constantFrom('\n', '\r\n'),
  })
  .map(({ items, indent, newline }) => {
    const lines = items.flatMap(({ above, behind, below, blank, isText }, i) => [
      ...(blank === 0 && i > 0 ? [''] : []),
      ...(above ? [`${indent}# above ${i}`] : []),
      ...(isText === 0 ? [`${indent}- |`, `${indent}  text ${i}`, `${indent}  # not a comment`] : [`${indent}- label: Link ${i}${behind ? ` # behind ${i}` : ''}`, `${indent}  url: /${i}`]),
      ...(below && isText > 0 ? [`${indent}    # below ${i}`] : []),
    ]);
    return ['---', 'links:', ...lines, '# next', 'title: A', '---', ''].join(newline);
  });
