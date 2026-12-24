import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Path } from '../../engine/schema/index.ts';
import { readToml, type TomlFile } from '../../engine/schema/toml.ts';

function read(text: string): TomlFile {
  const result = readToml(text);
  if ('problem' in result) throw new Error(result.problem.code);
  return result;
}

function* numbersIn(value: unknown, path: Path = []): Generator<{ path: Path; value: number }> {
  if (typeof value === 'number') yield { path, value };
  else if (Array.isArray(value)) for (const [index, item] of value.entries()) yield* numbersIn(item, [...path, index]);
  else if (typeof value === 'object' && value !== null) for (const [key, item] of Object.entries(value)) yield* numbersIn(item, [...path, key]);
}

// Every number in this file is the line that it stands in
const numbered = `first = 1
# comment = 2
text = """
fake = 4
[fake]
""" # comment
"quoted key" = 7
'a.b' = 8
dotted.key.name = 9
list = [ 10,
  11, # comment ]
  12
]
inline = { a = 14, b = { c = 14 }, d = [14, 14] }

[table]
inside = 17
  indented=18

[table.deeper]
key = 21

[[items]]
number = 24
literal = '''
[[items]]
number = 27 is not a field'''

[[items]]
number = 30
[items.more]
number = 32
[[items.parts]]
number = 34
[[items.parts]]
number = 36

[[ items ]]
"number" = 39
text = "[[items]] # \\" 40"
last = 41
`;

test('every field is found in its line', () => {
  for (const text of [numbered, numbered.replaceAll('\n', '\r\n')]) {
    const { data, lineOf } = read(text);
    const numbers = [...numbersIn(data)];
    assert.equal(numbers.length, 21);
    for (const { path, value } of numbers) assert.equal(lineOf(path), value, JSON.stringify(path));
  }
});

test('blocks are found at their header, and missing fields at the block around them', () => {
  const { lineOf } = read(numbered);

  assert.equal(lineOf(['table']), 16);
  assert.equal(lineOf(['items']), 23);
  assert.equal(lineOf(['items', 1]), 29);
  assert.equal(lineOf(['items', 1, 'parts', 1, 'title']), 35);
  assert.equal(lineOf(['items', 2, 'title']), 38);
  assert.equal(lineOf(['nothing']), undefined);
});

test('an open list with a comment at the end of the file is an error like others', () => {
  const result = readToml('tags = [2024 # the year');
  assert.ok('problem' in result);
  assert.deepEqual([result.problem.code, result.problem.line], ['toml-syntax', 1]);
});

test('a text that only the parser of the site accepts has data but no lines', () => {
  const { data, lineOf } = read('title = 1\ndate = 2024-\n5-01\n');
  assert.equal(data.title, 1);
  assert.equal(lineOf(['title']), undefined);
});

test('a byte order mark, as Notepad writes it, changes nothing', () => {
  const { data, lineOf } = read('\uFEFFtitle = 1\n');
  assert.deepEqual({ ...data }, { title: 1 });
  assert.equal(lineOf(['title']), 1);
});

test('syntax errors name the line of the mistake, with any line ends', () => {
  for (const [text, line] of [['a = 1\nb = "x\nc = 3\n', 2], ['a = 1\n\nb == 2\n', 3], ['a = "x"\nb = [1\nc = 2\n', 3], ['a = [\n  "x",\n  "y,\n]\n', 3], ['a = 1\nb = """x\nc = 3\n', 2]] as const) {
    for (const version of [text, text.replaceAll('\n', '\r\n')]) {
      const result = readToml(version);
      assert.ok('problem' in result);
      assert.equal(result.problem.line, line);
    }
  }
});
