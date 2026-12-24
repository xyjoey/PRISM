import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { editMarkdown, moveMarkdownBlock, splitMarkdown } from '../../engine/edit/markdown.ts';

const PAGE = `---
title: Post
---

# Title
Text with [a link][ref] and a note[^1].

- one

  still one

- two


\`\`\`js
# not a heading

\`\`\`

<div>
<b>raw</b>
</div>

[ref]: https://a.b
[^1]: The note

    goes on
`;

function edited(source: string, ...args: [at: number | { from: number; to: number }, text: string]): string {
  const result = editMarkdown(source, ...args);
  assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
  return result.text;
}

const refused = { ok: false, reason: 'blocks-merge' };

describe('splitting a page', () => {
  test('gives whole blocks without the front matter', () => {
    const blocks = splitMarkdown(PAGE);
    assert.deepEqual(blocks.map((block) => block.type), ['heading', 'paragraph', 'list', 'code', 'html', 'definition', 'footnoteDefinition']);
    assert.equal(blocks[2].text, '- one\n\n  still one\n\n- two');
    assert.equal(blocks[6].text, '[^1]: The note\n\n    goes on');
    for (const { start, end, text } of blocks) assert.equal(PAGE.slice(start, end), text);
  });

  test('counts from the start of the file, byte order mark and indentation included', () => {
    assert.deepEqual(splitMarkdown('\uFEFF\r\n  one\r\n\r\n    code'), [
      { type: 'paragraph', start: 3, end: 8, text: '  one' },
      { type: 'code', start: 12, end: 20, text: '    code' },
    ]);
  });

  test('keeps link definitions apart from an underlined heading below them', () => {
    assert.deepEqual(splitMarkdown('[a]: x\nTitle\n===\n').map((block) => block.text), ['[a]: x', 'Title\n===']);
  });

  test('does not take two rules for front matter', () => {
    assert.deepEqual(splitMarkdown('---\n\n# Title\n\n---\n').map((block) => block.type), ['thematicBreak', 'heading', 'thematicBreak']);
  });
});

describe('editing a page', () => {
  test('replaces one block and nothing else', () => {
    assert.equal(edited(PAGE, 2, '* new\n'), PAGE.replace('- one\n\n  still one\n\n- two', '* new'));
    assert.equal(edited(PAGE, 5, '[ref]: /x'), PAGE.replace('https://a.b', '/x'));
  });

  test('adds a blank line only where the blocks would run together', () => {
    assert.equal(edited('# A\ntext\n', 1, 'new'), '# A\nnew\n');
    assert.equal(edited('# A\ntext\n', 0, 'new'), 'new\n\ntext\n');
    assert.equal(edited('# A\ntext\n', { from: 1, to: 1 }, 'new'), '# A\n\nnew\n\ntext\n');
  });

  test('inserts at the start, the end and into an empty page', () => {
    assert.equal(edited(PAGE, { from: 0, to: 0 }, 'Hi'), PAGE.replace('# Title', 'Hi\n\n# Title'));
    assert.equal(edited('a', { from: 1, to: 1 }, 'b'), 'a\n\nb');
    assert.equal(edited('', { from: 0, to: 0 }, 'Hi'), 'Hi\n');
    assert.equal(edited('---\ntitle: x\n---\n', { from: 0, to: 0 }, 'Hi'), '---\ntitle: x\n---\n\nHi\n');
  });

  test('deletes a block with the space around it', () => {
    assert.equal(edited('a\n\nb\n\n\nc\n', 1, ''), 'a\n\n\nc\n');
    assert.equal(edited('a\n\nb\n', 1, ''), 'a\n');
    assert.equal(edited('a\n\nb\n', { from: 0, to: 2 }, ''), '');
  });

  test('writes the line endings of the page', () => {
    assert.equal(edited('a\r\n\r\nb\r\n', 0, 'x\ny\n\nz'), 'x\r\ny\r\n\r\nz\r\n\r\nb\r\n');
  });

  test('moves a block', () => {
    assert.deepEqual(moveMarkdownBlock('# A\ntext\n\nend\n', 0, 2), { ok: true, text: 'text\n\nend\n\n# A\n' });
    assert.deepEqual(moveMarkdownBlock('a\n\nb\n', 0, 0), { ok: true, text: 'a\n\nb\n' });
  });

  test('refuses text that would swallow what follows', () => {
    assert.deepEqual(editMarkdown('a\n\nb\n', 0, '```\nnever closed'), refused);
    assert.deepEqual(editMarkdown('a\n\nb\n', 0, '<!-- never closed'), refused);
  });

  test('refuses a rule that would turn the page into front matter', () => {
    assert.deepEqual(editMarkdown('a\n\nb: c\n\n---\n', 0, '---'), refused);
    assert.equal(edited('a\n\nb: c\n\n---\n', 0, '***'), '***\n\nb: c\n\n---\n');
  });

  test('refuses to turn a code block into a part of the list above it', () => {
    assert.deepEqual(editMarkdown('- a\n\ntext\n\n    code\n', 1, ''), refused);
  });

  test('lets two lists become one, as Markdown does', () => {
    assert.equal(edited('- a\n\ntext\n\n- b\n', 1, ''), '- a\n\n- b\n');
  });

  test('refuses a block that does not exist', () => {
    assert.deepEqual(editMarkdown('a\n', 1, 'x'), { ok: false, reason: 'not-found', detail: 'block 1' });
    assert.deepEqual(moveMarkdownBlock('a\n', 0, 1), { ok: false, reason: 'not-found', detail: 'block 1' });
  });

  test('blocks count the same with and without a last line ending', () => {
    const list = '- a\n- b\n<br>';
    assert.equal(splitMarkdown(list).length, splitMarkdown(`${list}\n`).length);
    assert.deepEqual(editMarkdown(list, { from: 1, to: 1 }, 'New'), { ok: true, text: `${list}\n\nNew` });
    assert.equal(splitMarkdown('```\nopen')[0].text, '```\nopen');
  });
});
