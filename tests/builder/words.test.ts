import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { optionName } from '../../engine/builder/ui/words.ts';
import { entryTypes } from '../../engine/schema/bibtex.ts';
import { aboutSchema, blogPageSchema, configSchema, fieldMeta, publicationPageSchema, unwrap } from '../../engine/schema/index.ts';

/** Fields with fixed choices, alone or in a list */
function* choicesIn(schema: z.ZodType, name = ''): Generator<[string, string]> {
  const inner = unwrap(schema);
  if (inner instanceof z.ZodObject) for (const [field, each] of Object.entries(inner.shape)) yield* choicesIn(each as z.ZodType, field);
  else if (inner instanceof z.ZodUnion) for (const each of inner.options) yield* choicesIn(each as z.ZodType, name);
  else if (inner instanceof z.ZodArray) yield* choicesIn(inner.element as z.ZodType, name);
  // Themes and fonts bring their own names, and widths have buttons
  else if (inner instanceof z.ZodEnum && !(name === 'width' && inner.options.includes('half')) && !['font', 'theme'].includes(fieldMeta(schema)?.control ?? '')) {
    for (const option of inner.options) yield [name, String(option)];
  }
}

test('every choice in a form has a name in both languages', () => {
  const choices = [aboutSchema, blogPageSchema, configSchema, publicationPageSchema].flatMap((schema) => [...choicesIn(schema)]);
  const missing = [...choices, ...entryTypes.map((type): [string, string] => ['', type])].filter(([field, value]) => optionName(value, 'en', field) === value || !/\p{Script=Han}/u.test(optionName(value, 'zh', field)));
  assert.deepEqual(missing, []);
  assert.ok(choices.length > 60);
  assert.deepEqual([optionName('square', 'zh', 'avatar_shape'), optionName('square', 'zh', 'previews')], ['直角', '裁剪为方图']);
});
