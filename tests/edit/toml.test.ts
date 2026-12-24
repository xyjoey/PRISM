import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parse, TomlDate } from 'smol-toml';
import type { Origins } from '../../engine/edit/origins.ts';
import { editToml, rewriteToml } from '../../engine/edit/toml.ts';
import { copy, plain } from './random.ts';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function edited(source: string, change: (data: any) => void, origins?: Origins): string {
  const next = copy(parse(source.replace(/^\uFEFF/, '')));
  change(next);
  const result = editToml(source, next, origins);
  assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
  assert.deepEqual(plain(parse(result.text.replace(/^\uFEFF/, ''))), plain(next));
  return result.text;
}

const NEWS = `# My news

[[news]]
date = "2025-11"
content = "First" # keep me

# == 2024 ==

# about Paris
[[news]]
date = '2024-05'
content = "Second"

[[news]]
date = "2024-01"
content = "Third"
`;

describe('list entries', () => {
  test('a new entry goes to the end of a list with comments', () => {
    const text = edited(NEWS, (data) => data.news.push({ date: '2023', content: 'Last' }));
    assert.equal(text, `${NEWS}\n[[news]]\ndate = "2023"\ncontent = "Last"\n`);
  });

  test('a new first entry goes below the comment at the top of the file', () => {
    const text = edited(NEWS, (data) => data.news.unshift({ date: '2026', content: 'New' }));
    assert.equal(text, NEWS.replace('[[news]]\n', '[[news]]\ndate = "2026"\ncontent = "New"\n\n[[news]]\n'));
  });

  test('a removed entry takes its own comment along, but no other', () => {
    const text = edited(NEWS, (data) => data.news.splice(1, 1));
    assert.equal(text, NEWS.replace('# about Paris\n[[news]]\ndate = \'2024-05\'\ncontent = "Second"\n\n', ''));
  });

  test('a moved entry keeps its comment and quotes', () => {
    const text = edited(NEWS, (data) => data.news.unshift(...data.news.splice(1, 1)));
    assert.equal(
      text,
      `# My news

# == 2024 ==

# about Paris
[[news]]
date = '2024-05'
content = "Second"

[[news]]
date = "2025-11"
content = "First" # keep me

[[news]]
date = "2024-01"
content = "Third"
`,
    );
  });

  test('a changed value leaves the rest of the entry alone', () => {
    const text = edited(NEWS, (data) => (data.news[0].content = 'Changed'));
    assert.equal(text, NEWS.replace('"First"', '"Changed"'));
  });

  test('an entry moves together with its tables', () => {
    const source = '[[items]]\ntitle = "A"\n\n[items.meta]\nx = 1 # one\n\n[[items.files]]\nurl = "/a"\n\n[[items]]\ntitle = "B"\n';
    const text = edited(source, (data) => data.items.reverse());
    assert.equal(text, '[[items]]\ntitle = "B"\n\n[[items]]\ntitle = "A"\n\n[items.meta]\nx = 1 # one\n\n[[items.files]]\nurl = "/a"\n');
  });

  test('entries of a list inside an entry can change too', () => {
    const source = '[[items]]\ntitle = "A"\n\n# the paper\n[[items.files]]\nurl = "/a"\n\n[[items]]\ntitle = "B"\n';
    const text = edited(source, (data) => data.items[0].files.push({ url: '/b' }));
    assert.equal(text, source.replace('url = "/a"\n', 'url = "/a"\n\n[[items.files]]\nurl = "/b"\n'));
  });

  test('origins tell entries apart that look alike', () => {
    const source = '# first\n[[a]]\nx = 1\n\n# second\n[[a]]\nx = 2\n';
    const swapped = edited(source, (data) => (data.a = [{ x: 3 }, { x: 4 }]), { a: [1, 0] });
    assert.equal(swapped, '# second\n[[a]]\nx = 3\n\n# first\n[[a]]\nx = 4\n');
    const replaced = edited(source, (data) => (data.a = [{ x: 3 }, { x: 2 }]), { a: [-1, 1] });
    assert.equal(replaced, '[[a]]\nx = 3\n\n# second\n[[a]]\nx = 2\n');
  });

  test('origins that do not fit the data are refused', () => {
    const result = editToml(NEWS, { news: [{ date: '1' }] }, { news: [0, 1] });
    assert.deepEqual(result, { ok: false, reason: 'not-found', detail: 'origins of news' });
  });

  test('the last entry gives way to an empty list, and back', () => {
    const source = 'type = "list"\n\n[[news]]\na = 1\n';
    const empty = edited(source, (data) => (data.news = []));
    assert.equal(empty, 'type = "list"\nnews = []\n');
    assert.equal(edited(empty, (data) => (data.news = [{ a: 1 }])), source);
  });

  test('a list without blank lines stays without them', () => {
    const text = edited('[[a]]\nx = 1\n[[a]]\nx = 2\n', (data) => data.a.push({ x: 3 }));
    assert.equal(text, '[[a]]\nx = 1\n[[a]]\nx = 2\n[[a]]\nx = 3\n');
  });

  test('entries that another table splits can change but not move', () => {
    const source = '[[a]]\nx = 1\n\n[other]\ny = 1\n\n[a.sub]\nz = 1\n\n[[a]]\nx = 2\n';
    const [first, second] = parse(source).a as Record<string, unknown>[];
    const result = editToml(source, { other: { y: 1 }, a: [second, first] });
    assert.deepEqual(result, { ok: false, reason: 'unusual-layout', detail: 'another table splits a' });
    assert.equal(edited(source, (data) => (data.a[0].sub.z = 5)), source.replace('z = 1', 'z = 5'));
  });
});

describe('single values', () => {
  const [before, behind] = ['# top\nkey = ', ' # behind\nlast = 1\n'];
  const change = (old: string, value: unknown) => {
    const text = edited(before + old + behind, (data) => (data.key = value));
    assert.ok(text.startsWith(before) && text.endsWith(behind));
    return text.slice(before.length, -behind.length);
  };

  test('keep the kind of quotes where they fit', () => {
    assert.equal(change(`'old'`, 'new'), `'new'`);
    assert.equal(change(`'old'`, `it's`), `"it's"`);
    assert.equal(change(`"old"`, `say "hi" C:\\x`), String.raw`"say \"hi\" C:\\x"`);
    assert.equal(change(`"""\nold\n"""`, 'a\nb\n'), `"""\na\nb\n"""`);
    assert.equal(change(`'''old'''`, 'a\nb'), `'''a\nb'''`);
    assert.equal(change(`"one\\ntwo"`, 'a\nb'), `"a\\nb"`);
    assert.equal(change(`"""\nold"""`, `three """ and ""`), `"""\nthree \\"\\"\\" and \\"\\""""`);
    assert.equal(change(`"old"`, '中文 🎉'), `"中文 🎉"`);
  });

  test('keep the kind of number and date', () => {
    assert.equal(change('1.5', 2), '2.0');
    assert.equal(change('1', 2), '2');
    assert.equal(change('2024-05-01', new TomlDate('2024-06-01T10:00:00')), '2024-06-01T10:00:00.000');
  });

  test('a date and a text that looks the same differ', () => {
    assert.equal(change('2024-05-01', '2024-05-01'), '"2024-05-01"');
  });

  test('a plain copy of a date is not a change', () => {
    const source = 'day = 2024-05-01\nat = 10:20:30\nx = 1\n';
    const result = editToml(source, { ...structuredClone(parse(source)), x: 2 });
    assert.deepEqual(result, { ok: true, text: source.replace('x = 1', 'x = 2') });
    assert.deepEqual(editToml('day = 2024-05-01\n', { day: new Date('2024-06-01') }), { ok: true, text: 'day = 2024-06-01\n' });
  });

  test('lists keep their layout and the comments of other items', () => {
    const source = 'tags = [\n  "a", # first\n  # about b\n  "b"\n]\n';
    assert.equal(edited(source, (data) => data.tags.push('c')), 'tags = [\n  "a", # first\n  # about b\n  "b",\n  "c"\n]\n');
    assert.equal(edited(source, (data) => data.tags.shift()), 'tags = [\n  # about b\n  "b"\n]\n');
    assert.equal(edited(source, (data) => data.tags.reverse()), 'tags = [\n  # about b\n  "b",\n  "a" # first\n]\n');
    assert.equal(edited(source, (data) => (data.tags[1] = 'x')), source.replace('"b"', '"x"'));
    assert.equal(edited('tags = ["a","b"]\n', (data) => data.tags.push('c')), 'tags = ["a","b","c"]\n');
    assert.equal(edited('tags = ["C#", "b"]\n', (data) => data.tags.push('c')), 'tags = ["C#", "b", "c"]\n');
  });

  test('inline tables keep their layout', () => {
    const source = `links = [\n  { label = 'PDF', url = "/a" }, # paper\n  {label="Code",url="/b"},\n]\n`;
    assert.equal(edited(source, (data) => (data.links[0].url = '/c')), source.replace('"/a"', '"/c"'));
    assert.equal(edited(source, (data) => (data.links[1].new = true)), source.replace('url="/b"', 'url="/b",new = true'));
    assert.equal(edited(source, (data) => delete data.links[0].label), source.replace(`label = 'PDF', `, ''));
    assert.equal(edited(source, (data) => data.links.push({ label: 'X' })), source.replace('"/b"},\n', '"/b"},\n  { label = "X" },\n'));
  });
});

describe('keys and tables', () => {
  test('a new key follows the key before it in the wanted data', () => {
    const source = '[site]\ntitle = "A"\nurl = "/"\n\n[other]\nx = 1\n';
    const next = { site: { title: 'A', subtitle: 'B', url: '/', last: 1 }, other: { x: 1 } };
    assert.deepEqual(editToml(source, next), { ok: true, text: '[site]\ntitle = "A"\nsubtitle = "B"\nurl = "/"\nlast = 1\n\n[other]\nx = 1\n' });
  });

  test('a removed key leaves the comment above it, which may explain the whole group', () => {
    const source = '[social]\n# Contact\nemail = "x" # work\nphone = "1"\n';
    assert.equal(edited(source, (data) => delete data.social.email), '[social]\n# Contact\nphone = "1"\n');
  });

  test('a key goes into the table that it belongs to', () => {
    assert.equal(edited('[a.b]\nx = 1\n', (data) => (data.a.y = 2)), '[a]\ny = 2\n\n[a.b]\nx = 1\n');
    assert.equal(edited('a.b = 1\nc = 2\n', (data) => (data.a.d = 3)), 'a.b = 1\na.d = 3\nc = 2\n');
    assert.equal(edited('[a]\n# x = 1\n', (data) => (data.a.y = 2)), '[a]\ny = 2\n# x = 1\n');
    assert.equal(edited('# Mine\n\n[a]\nx = 1\n', (data) => (data.y = 2)), '# Mine\n\ny = 2\n\n[a]\nx = 1\n');
    assert.equal(edited('[a]\n  x=1\n', (data) => (data.a.y = 2)), '[a]\n  x=1\n  y=2\n');
    assert.equal(edited('[[a]]\nx = 1\n', (data) => (data.a[0].meta = { y: 2 })), '[[a]]\nx = 1\nmeta = { y = 2 }\n');
  });

  test('new tables and lists get a header of their own', () => {
    const text = edited('[site]\nx = 1\n\n[last]\ny = 1\n', (data) => {
      data.site.labels = { zh: '中文', 'two words': 'x' };
      data.news = [{ a: 1 }, { a: 2 }];
    });
    assert.equal(text, '[site]\nx = 1\n\n[site.labels]\nzh = "中文"\n"two words" = "x"\n\n[last]\ny = 1\n\n[[news]]\na = 1\n\n[[news]]\na = 2\n');
  });

  test('a removed table leaves its neighbours alone', () => {
    const source = '[a]\nx = 1\n\n# about b\n[b]\ny = 1\n\n[b.c]\nz = 1\n\n# about d\n[d]\n';
    assert.equal(edited(source, (data) => delete data.b), '[a]\nx = 1\n\n# about d\n[d]\n');
  });
});

describe('whole files', () => {
  test('an empty file, only comments, and everything removed', () => {
    assert.equal(edited('', (data) => Object.assign(data, { a: 1, b: { c: 2 } })), 'a = 1\n\n[b]\nc = 2\n');
    assert.equal(edited('# note\n', (data) => (data.a = 1)), '# note\na = 1\n');
    assert.deepEqual(editToml('a = 1\n\n[b]\nc = 2\n', {}), { ok: true, text: '' });
  });

  test('Windows line endings, byte order mark and a missing last newline stay', () => {
    const source = '\uFEFFtitle = "a"\r\ntext = """\r\none\r\ntwo"""\r\n\r\n[[news]]\r\nx = 1';
    const text = edited(source, (data) => {
      data.text = 'one\nchanged\n';
      data.news.push({ x: 2, y: 'a\nb' });
    });
    assert.equal(text, '\uFEFFtitle = "a"\r\ntext = """\r\none\r\nchanged\r\n"""\r\n\r\n[[news]]\r\nx = 1\r\n\r\n[[news]]\r\nx = 2\r\ny = """\r\na\r\nb"""');
  });

  test('a text with Windows line endings equals its copy from a form field', () => {
    const source = 'text = """\r\none\r\ntwo"""\r\n';
    assert.deepEqual(editToml(source, { text: 'one\ntwo' }), { ok: true, text: source });
  });

  test('mixed line endings stay mixed', () => {
    const source = 'a = 1\r\nb = 2\nc = 3\r\n';
    assert.equal(edited(source, (data) => (data.b = 5)), 'a = 1\r\nb = 5\nc = 3\r\n');
  });

  test('a file that is not valid is refused with the reason', () => {
    const result = editToml('a = \n', { a: 1 });
    assert.ok(!result.ok && result.reason === 'unreadable' && result.detail);
  });

  test('values that TOML cannot hold are refused by name', () => {
    assert.deepEqual(editToml('', { items: [{ title: null }] }), { ok: false, reason: 'unsupported-value', detail: 'items[0].title' });
    assert.deepEqual(rewriteToml({ a: '\ud800' }), { ok: false, reason: 'unsupported-value', detail: 'a' });
    assert.deepEqual(editToml('a = 1\n', { a: 1, b: undefined }), { ok: true, text: 'a = 1\n' });
  });

  test('an entry that is switched off with # stays where it is', () => {
    const off = '# [[news]]\n# date = "1"\n';
    const [first, second] = ['[[news]]\ndate = "2"\n', '[[news]]\ndate = "3"\n'];
    assert.equal(edited(first + off + second + off, (data) => data.news.pop()), first + off + off);
    assert.equal(edited(first + off + second + off, (data) => data.news.shift()), off + second + off);
  });

  test('a note that leads into a switched off entry stays with it', () => {
    const off = '# Hidden until the paper is out:\n# [[news]]\n# date = "1"\n';
    const [first, second] = ['[[news]]\ndate = "2"\n', '[[news]]\ndate = "3"\n'];
    assert.equal(edited(first + off + second, (data) => data.news.shift()), off + second);
    assert.equal(edited(first + off + second, (data) => data.news.reverse()), `${off}${second}\n${first}`);
  });

  test('a note in brackets goes with the entry below it', () => {
    const [first, second, third] = ['2', '3', '4'].map((date) => `[[news]]\ndate = "${date}"\n`);
    for (const note of ['# [ ] ask Anna\n', '# [TODO] amount is 500 EUR\n', '# [2025-02] the big one = my favourite\n', '# [TODO]\n# ask Anna\n']) {
      assert.equal(edited(first + note + second + third, (data) => data.news.splice(1, 1)), first + third, note);
      assert.equal(edited(first + note + second + third, (data) => data.news.push(...data.news.splice(1, 1))), first + third + note + second, note);
    }
  });

  test('comments in a list never swallow what follows them', () => {
    const source = 'tags = ["a", # first\n  "b",\n# last\n  "c"]\n';
    assert.equal(edited(source, (data) => data.tags.pop()), 'tags = ["a", # first\n  "b"\n# last\n]\n');
    assert.equal(edited('tags = ["a",\n# old\n"b", "c"]\n', (data) => data.tags.splice(1, 1)), 'tags = ["a",\n# old\n "c"]\n');
  });

  test('a list can have the name of an object method', () => {
    assert.equal(edited('[[constructor]]\nx = 1\n', (data) => (data.constructor[0].x = 2)), '[[constructor]]\nx = 2\n');
  });

  test('a new file is easy to read', () => {
    const result = rewriteToml({
      type: 'card',
      items: [{ title: 'A', links: [{ label: 'PDF', url: '/a' }], tags: ['x', 'y'] }],
      profile: { interests: ['A long line about the first interest', 'And another long line about the second'], empty: {} },
      text: 'one\ntwo',
    });
    assert.deepEqual(result, {
      ok: true,
      text: `type = "card"
text = """
one
two"""

[[items]]
title = "A"
links = [
  { label = "PDF", url = "/a" },
]
tags = ["x", "y"]

[profile]
interests = ["A long line about the first interest", "And another long line about the second"]

[profile.empty]
`,
    });
  });
});
