import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readContent } from '../../engine/node/content.ts';

test('reads files that older editors stored in their own encoding', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-test-'));
  fs.mkdirSync(path.join(root, 'content_zh'));
  fs.writeFileSync(path.join(root, 'content_zh/bio.md'), Buffer.from('c4e3bac3', 'hex')); // GBK, from Windows
  fs.writeFileSync(path.join(root, 'content_zh/cv.md'), 'Zoë 你好');
  fs.writeFileSync(path.join(root, 'content_zh/photo.png'), 'not a text');

  assert.deepEqual(readContent(root), { 'content_zh/bio.md': '你好', 'content_zh/cv.md': 'Zoë 你好' });
  fs.rmSync(root, { recursive: true });
});
