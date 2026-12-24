import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromFrame } from '../../engine/builder/frame/messages.ts';

test('only messages in the expected form are taken from the preview, because code in the content can send some, too', () => {
  const accepted = [
    { type: 'ready' },
    { type: 'pick', origin: ['news.toml', 'news', 0, 'date'], at: { word: 'June', before: 0 } },
    { type: 'pick', origin: ['bio.md'], at: { line: 3, word: undefined } },
    { type: 'go', path: '/zh/cv/' },
  ];
  for (const message of accepted) assert.deepEqual(fromFrame.parse(message), message);

  const refused = [
    null, 'ready', { type: 'other' },
    { type: 'pick', place: { file: 'content/bio.md', path: { a: 1 } } },
    { type: 'pick', origin: 'bio.md', at: {} },
    { type: 'pick', origin: [], at: {} },
    { type: 'pick', origin: ['about.toml', { a: 1 }], at: {} },
    { type: 'pick', origin: ['bio.md'], at: { line: {} } },
    { type: 'go', path: 7 }, { type: 'theme', theme: 'red' },
  ];
  for (const message of refused) assert.equal(fromFrame.safeParse(message).success, false, JSON.stringify(message));
});
