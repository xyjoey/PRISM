import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { editMarkdown, moveMarkdownBlock, splitMarkdown } from '../../engine/edit/markdown.ts';
import { fuzz, step } from './random.ts';

const BLOCKS = [
  '# Heading', 'Setext\n===', '## Closed ##  ', 'A paragraph', 'Two\nlines  \nwith a break', '中文**加粗**段落', '- a\n- b', '- a\n\n  second\n\n- b', '1. one\n2. two', '- [ ] open\n- [x] done', '* star',
  '    indented code\n\n    more', '```js title="a.js"\ncode\n\n# not a heading\n```', '~~~\n```\n~~~', '> quote\nlazy', '> - a\n>\n> b', '---', '***', '| a | b |\n| - | - |\n| 1 | 2 |', '<div>\n  *html*\n</div>', '<!-- one\n\ntwo -->',
  '[ref]: https://a.b "t"', '[ref2]: <x y>', '[^1]: note\n    more\n\n    end', 'Text with [ref] and a note[^1]', '   three spaces', '<details>\n<summary>x</summary>\n\ninside\n\n</details>', '$$\na + b\n$$', '![](a.png)', '\\# escaped', '\ttabbed code',
];
const NEW_BLOCKS = [...BLOCKS, 'two\n\nblocks', '  \n\npadded\n\n', '```\nnever closed', '<!-- never closed', '    deep code', '= =', '-', '---\ntitle: x\n---', ''];

/** Pages made of blocks with blank lines, some without, as in files that people write. */
const page = fc
  .record({
    top: fc.constantFrom('', '', '\n', '\uFEFF', '---\ntitle: x\ntags: [a]\n---\n', '---\ntitle: x\n---\n\n'),
    parts: fc.array(fc.tuple(fc.constantFrom(...BLOCKS), fc.constantFrom('\n\n', '\n\n', '\n\n', '\n', '\n\n\n', '\n  \n')), { maxLength: 7 }),
    newline: fc.constantFrom('\n', '\n', '\r\n'),
    unfinished: fc.boolean(),
  })
  .map(({ top, parts, newline, unfinished }) => {
    const text = (top + parts.map(([block, gap]) => block + gap).join('')).replaceAll('\n', newline);
    return unfinished && parts.length > 0 ? text.replace(/\s+$/, '') : text;
  })
  // Two rules at the top with nothing in between are read as empty front matter.
  .filter((text) => !/^\uFEFF?---\s+---/.test(text));

const contents = (source: string) => splitMarkdown(source).map((block) => block.text);
const joined = (blocks: string[]) => blocks.join('\n').replace(/\s+/g, '\n');

describe('random pages', () => {
  test('are split into blocks with only blank lines in between', () => {
    fc.assert(fc.property(page, (source) => {
      const front = /^\uFEFF?---\r?\ntitle[^]*?\r?\n---(\r?\n|$)/.exec(source)?.[0] ?? '';
      let at = front.length;
      for (const block of splitMarkdown(source)) {
        assert.equal(source.slice(at, block.start).replace('\uFEFF', '').trim(), '');
        assert.equal(source.slice(block.start, block.end), block.text);
        assert.ok(block.start >= at && block.end > block.start);
        at = block.end;
      }
      assert.equal(source.slice(at).trim(), '');
    }), fuzz(200));
  });

  test('change only in the edited block', () => {
    fc.assert(fc.property(page, step, fc.constantFrom(...NEW_BLOCKS), (source, { kind, at }, added) => {
      const blocks = splitMarkdown(source);
      const from = at % (blocks.length + 1);
      const until = Math.min(from + (kind % 3), blocks.length);
      const result = editMarkdown(source, { from, to: until }, added);
      if (!result.ok) {
        assert.equal(result.reason, 'blocks-merge');
        return;
      }
      if (from === until && added.trim() === '') assert.equal(result.text, source);

      // Everything before and after the place stays, apart from blank lines right next to it.
      const before = source.slice(0, blocks[from - 1]?.end ?? 0);
      const after = source.slice(blocks[until]?.start ?? source.length);
      assert.ok(result.text.startsWith(before));
      assert.ok(result.text.endsWith(after));
      const middle = result.text.slice(before.length, result.text.length - after.length);
      const front = from === 0 ? source.slice(0, blocks[0]?.start ?? source.length) : '';
      assert.equal(joined([middle.replaceAll('\r\n', '\n')]).trim(), joined([(front + '\n' + added).replaceAll('\r\n', '\n')]).trim());
      if (source.includes('\r\n')) assert.doesNotMatch(result.text, /[^\r]\n/);
    }), fuzz(300));
  });

  test('keep all blocks when one moves', () => {
    fc.assert(fc.property(page, step, (source, { at, to }) => {
      const blocks = contents(source);
      if (blocks.length === 0) return;
      const from = at % blocks.length;
      const target = to % blocks.length;
      const result = moveMarkdownBlock(source, from, target);
      if (!result.ok) {
        assert.equal(result.reason, 'blocks-merge');
        return;
      }
      const wanted = blocks.toSpliced(from, 1).toSpliced(target, 0, blocks[from]);
      assert.equal(joined(contents(result.text)), joined(wanted));
      if (from === target) assert.equal(result.text, source);
    }), fuzz(200));
  });
});
