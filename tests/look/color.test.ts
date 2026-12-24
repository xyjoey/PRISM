import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { contrast, leastContrast, parseColor, readable, toHex, type Rgb } from '../../engine/site/lib/theme/color.ts';

const channel = fc.integer({ min: 0, max: 255 }).map((value) => value / 255);
const color = fc.tuple(channel, channel, channel) as fc.Arbitrary<Rgb>;

describe('parseColor', () => {
  test('reads the ways in which people write colours', () => {
    const same = ['#1E90FF', 'DodgerBlue', 'rgb(30, 144, 255)', 'rgb(30 144 255)', ' #1e90ff '];
    for (const text of same) assert.equal(toHex(parseColor(text)!), '#1e90ff', text);

    assert.equal(toHex(parseColor('#15a')!), '#1155aa');
    assert.equal(toHex(parseColor('rgb(100%, 50%, 0%)')!), '#ff8000');
    assert.equal(toHex(parseColor('hsl(120, 100%, 25%)')!), '#008000');
    assert.equal(toHex(parseColor('hsl(210deg 100% 50%)')!), '#0080ff');
  });

  test('says no to everything else', () => {
    for (const text of ['', 'bleu', '#12', '#1234567', '1e90ff', 'rgb(1, 2)', 'red;}body{display:none', 7, undefined]) assert.equal(parseColor(text), null);
  });
});

describe('readable', () => {
  test('knows the contrast of WCAG', () => {
    assert.equal(contrast(parseColor('black')!, parseColor('white')!), 21);
    assert.equal(contrast(parseColor('#767676')!, parseColor('white')!).toFixed(2), '4.54');
  });

  test('reaches 4.5 on any background', () => {
    fc.assert(fc.property(color, color, (text, background) => contrast(readable(text, [background]), background) >= 4.5), { numRuns: 2000 });
  });

  test('keeps a colour that is readable already', () => {
    fc.assert(fc.property(color, color, (text, background) => {
      if (contrast(text, background) >= 4.5) assert.deepEqual(readable(text, [background]), text);
    }));
  });

  test('changes a colour no more than it has to, and not its hue', () => {
    const white = parseColor('white')!;
    const gold = readable(parseColor('#d4a562')!, [white]);
    assert.ok(leastContrast(gold, [white]) < 4.7);
    assert.ok(gold[0] > gold[1] && gold[1] > gold[2]);
  });
});
