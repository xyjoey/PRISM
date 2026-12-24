// Words with marks look the same on the website as where they were copied.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import type { Nodes } from 'mdast';
import { MARKS, writeRuns, type Mark, type Run } from '../../engine/builder/model/marks.ts';
import { readLine } from '../../engine/site/lib/markdownReader.ts';

const NAMES: Record<string, Mark> = { strong: 'b', emphasis: 'i', delete: 'del', em: 'i' };

/** Each letter with its marks, as visitors see it. Nobody sees the marks of a space. */
function lettersOf(nodes: Nodes[], marks: string[] = []): string[] {
  return nodes.flatMap((node) => {
    if (!('children' in node)) return [...('value' in node ? node.value : node.type)].filter((letter) => letter.trim()).map((letter) => [letter, ...new Set(marks)].join(' '));
    const name = (node.data as { hName?: string } | undefined)?.hName ?? node.type;
    return lettersOf(node.children, [...marks, node.type === 'link' ? node.url : NAMES[name] ?? name].sort());
  });
}
const shown = (text: string) => lettersOf(readLine(text));
const wanted = (runs: Run[]) => runs.flatMap(({ words, marks, address }) => [...words].filter((letter) => letter.trim()).map((letter) => [letter, ...[...marks, ...(address ? [address] : [])].sort()].join(' ')));

const check = (runs: Array<[words: string, marks?: string, address?: string]>, expected: string) => {
  const given = runs.map(([words, marks = '', address]): Run => ({ words, marks: MARKS.filter((mark) => marks.split(' ').includes(mark)), address }));
  assert.equal(writeRuns(given), expected);
  assert.deepEqual(shown(expected), wanted(given));
};

test('neighbours with the same marks have them together', () => {
  check([['获得'], ['2024', 'b'], ['年度最佳论文奖', 'b'], ['。']], '获得**2024年度最佳论文奖**。');
  check([['方案', 'i'], ['A', 'i'], [' 和 '], ['p', 'i'], ['-value', 'i']], '*方案A* 和 *p-value*');
  check([['Best ', 'b'], ['Paper', 'b i'], [' Award', 'b']], '**Best *Paper* Award**');
  check([['one ', 'b'], ['two', 'b i'], [' three', 'i']], '**one *two*** *three*');
  check([['x', 'i'], ['2', 'i sup']], '*x<sup>2</sup>*');
});

test('signs that would show up become HTML', () => {
  check([['Note:', 'b'], ['the'], ['(old)', 'del'], ['way']], '<b>Note:</b>the<del>(old)</del>way');
  check([['摘要：', 'b'], ['本文获得'], ['“最佳论文”', 'b'], ['奖']], '**摘要：**本文获得**“最佳论文”**奖');
});

test('a link has the marks around it, and is one link', () => {
  const address = 'https://a.org/x_y';
  check([['see ', 'b'], ['he', 'b', address], ['re', 'b i', address], ['.']], `**see [he*re*](${address})**.`);
  check([['See '], [' my', '', address], [' page ', 'i', address], ['now']], `See  [my *page*](${address}) now`);
  check([[address, '', address], [' now']], `${address} now`);
  check([['见'], [address, 'b', address], ['的说明']], `见**<${address}>**的说明`);
});

test('an address among the words stays as it is', () => {
  const plain = (words: string) => writeRuns([{ words, marks: [] }]);
  assert.equal(plain('https://en.wikipedia.org/wiki/Ada_(programming_language), 5*3'), String.raw`https://en.wikipedia.org/wiki/Ada_(programming_language), 5\*3`);
  assert.equal(plain('见 https://a.org/x*y，重*要'), String.raw`见 https://a.org/x*y，重\*要`);
});

test('all words look as they did, whatever they are next to', () => {
  const words = fc.array(fc.constantFrom('a', 'B2', '2024', ' ', '年', '方案', 'か', '한', '“', '”', '（', '）', '。', '：', '、', '(', ')', ',', '%', '-', '*', '**', '_', '~', '~~', '`', '\\', '<b>', '<', '&lt;', '[1]', '€', 'é'), { minLength: 1, maxLength: 3 }).map((parts) => parts.join(''));
  const marks = fc.subarray(['b', 'b', 'i', 'i', 'del', 'sup', 'mark']).map((some) => MARKS.filter((mark) => some.includes(mark)));
  const run = fc.record({ words, marks: fc.oneof(fc.constant<Mark[]>([]), marks), address: fc.constantFrom(undefined, undefined, undefined, 'https://a.org/b') });
  fc.assert(fc.property(fc.array(run, { minLength: 1, maxLength: 5 }), (runs) => assert.deepEqual(shown(writeRuns(runs)), wanted(runs), writeRuns(runs))), { numRuns: 20000 });
});
