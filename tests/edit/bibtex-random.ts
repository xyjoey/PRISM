import fc from 'fast-check';

/** Random BibTeX files as reference managers and people write them, with the text of each entry. */
export interface BibCase {
  text: string;
  entries: { key: string; text: string }[];
  /** Everything that is not an entry, one text each. */
  others: string[];
}

const words = fc.constantFrom('Deep Learning', 'A {GPU} study', 'M{\\"u}ller, J. and others', '中文标题', '$a_{i}$ and \\{x\\}', '50\\% faster', '50% off', 'a@b.org', 'x = {y}, z', 'two\n   lines', "O'Connor#, {et al.}", '{Whole Title}', '', 'https://a.b/c?d=%20&e', '@article{fake, a = {b}}');

const rawValue = fc.oneof(
  { weight: 5, arbitrary: words.map((text) => `{${text}}`) },
  { weight: 2, arbitrary: words.filter((text) => !/^[^{]*"/.test(text)).map((text) => `"${text}"`) },
  { weight: 2, arbitrary: fc.constantFrom('2020', 'mar', 'acm', 'acm # " Press"', '"a" # { b }', 'jan # {~1}') },
);

const NAMES = ['title', 'author', 'year', 'journal', 'doi', 'Abstract', 'keywords', 'x-note', 'file'];

const layout = fc.record({
  style: fc.constantFrom('lines', 'lines', 'lines', 'aligned', 'tight', 'one line', 'leading commas'),
  indent: fc.constantFrom('  ', '\t', '', '    '),
  trailing: fc.boolean(),
  paren: fc.nat(7).map((n) => n === 0),
  type: fc.constantFrom('article', 'inproceedings', 'Misc', 'BOOK', 'online'),
  comment: fc.nat(9),
});

const entry = fc.record({ names: fc.uniqueArray(fc.constantFrom(...NAMES), { maxLength: 5 }), values: fc.array(rawValue, { minLength: 5, maxLength: 5 }), layout }).map(({ names, values, layout: look }) => {
  const [open, close] = look.paren ? ['(', ')'] : ['{', '}'];
  const equals = (name: string) => (look.style === 'aligned' ? `${name.padEnd(12)} = ` : look.style === 'tight' ? `${name}=` : `${name} = `);
  const fields = names.map((name, i) => equals(name) + values[i]);
  return (key: string) => {
    const head = `@${look.type}${open}${key}`;
    if (fields.length === 0) return `${head}${look.trailing ? ',' : ''}${look.style === 'one line' ? '' : '\n'}${close}`;
    if (look.style === 'one line') return `${head}, ${fields.join(', ')}${look.trailing ? ', ' : ''}${close}`;
    if (look.style === 'leading commas') return `${head}\n${fields.map((field) => `${look.indent}, ${field}\n`).join('')}${close}`;
    const lines = fields.map((field, i) => {
      const comma = i < fields.length - 1 || look.trailing ? ',' : '';
      const behind = look.comment === i ? ' % behind, x = {1}' : '';
      const below = look.comment === i + 5 ? `\n${look.indent}% old = {gone},` : '';
      return `${look.indent}${field}${comma}${behind}${below}`;
    });
    return `${head},\n${lines.join('\n')}\n${close}`;
  };
});

const other = fc.constantFrom('@string{ieee = "IEEE"}', '@preamble{"\\newcommand{\\x}{y}"}', '@comment{jabref-meta: grouping:0 x:\\;0;;}', '% == section ==', '% @article{old,\n%   title = {Gone}\n% }', 'Written by hand, mail a@b.org', '@article{broken,\n  title = {Never closed,\n  year = {2020}\n}');

export const bibCase: fc.Arbitrary<BibCase> = fc
  .record({
    top: fc.constantFrom('', '% Exported\n\n', '@string{acm = "ACM"}\n\n', '\n'),
    items: fc.array(fc.tuple(entry, fc.option(other, { freq: 3, nil: null }), fc.constantFrom('\n', '\n', '', '\n\n'), fc.nat(5)), { maxLength: 6 }),
    sameKeys: fc.nat(6),
    newline: fc.constantFrom('\n', '\n', '\r\n'),
    bom: fc.constantFrom('', '', '\uFEFF'),
    unfinished: fc.boolean(),
  })
  .map(({ top, items, sameKeys, newline, bom, unfinished }) => {
    const encode = (text: string) => text.replaceAll('\n', newline);
    const entries: BibCase['entries'] = [];
    const others = top.trim() ? [top.trim()] : [];
    let text: string = top;
    items.forEach(([format, extra, gap, above], i) => {
      if (extra) {
        others.push(encode(extra));
        text += `${extra}\n\n`;
      }
      const key = sameKeys === 0 && i > 0 ? 'key0' : `key${i}`;
      const block = format(key);
      const comment = above === 0 ? '% about this entry\n' : '';
      entries.push({ key, text: encode(comment + block) });
      text += `${comment}${block}\n${gap}`;
    });
    text = encode(text);
    return { text: bom + (unfinished ? text.replace(/(\r?\n)+$/, '') : text), entries, others };
  });
