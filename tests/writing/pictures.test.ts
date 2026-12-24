import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readPictures } from '../../engine/node/pictures.ts';
import { readPicture, setPictures, sizeOf } from '../../engine/site/lib/pictures.ts';

const bytes = (...parts: (string | number[])[]) => new Uint8Array(Buffer.concat(parts.map((part) => (typeof part === 'string' ? Buffer.from(part, 'latin1') : Buffer.from(part)))));
const read = (...parts: (string | number[])[]) => readPicture(bytes(...parts));

const png = (kind: number, ...more: (string | number[])[]) => bytes([0x89], 'PNG\r\n\x1a\n', [0, 0, 0, 13], 'IHDR', [0, 0, 4, 176, 0, 0, 3, 32, 8, kind, 0, 0, 0], [0, 0, 0, 0], ...more);
const frame = [0xff, 0xc2, 0, 17, 8, 3, 32, 4, 176, 3, 1, 34, 0, 2, 17, 1, 3, 17, 1];
const exif = (turn: number) => bytes([0xff, 0xe1, 0, 34], 'Exif\0\0', 'MM', [0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0]);
const svg = (attributes: string) => read(`<?xml version="1.0"?>\n<!-- <svg width="1" height="1"> --><svg xmlns="http://www.w3.org/2000/svg" ${attributes}></svg>`);

test('the size of a picture stands at the start of its file', () => {
  const size = { width: 1200, height: 800 };
  assert.deepEqual(readPicture(png(2)), size);
  assert.deepEqual(readPicture(png(6)), { ...size, transparent: true });
  assert.deepEqual(readPicture(png(3, [0, 0, 0, 0], 'tRNS', [0, 0, 0, 0])), { ...size, transparent: true });
  assert.deepEqual(read([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1], frame), size);
  assert.deepEqual(read('GIF89a', [176, 4, 32, 3, 0, 0, 0]), size);
  assert.deepEqual(read('RIFF....WEBPVP8 ....', [0, 0, 0, 0x9d, 1, 0x2a, 176, 4, 32, 3]), size);
  assert.deepEqual(read('RIFF....WEBPVP8X....', [0x10, 0, 0, 0, 175, 4, 0, 31, 3, 0]), { ...size, transparent: true });
  assert.deepEqual(read([0, 0, 0, 24], 'ftypavif........', [0, 0, 0, 20], 'ispe', [0, 0, 0, 0, 0, 0, 4, 176, 0, 0, 3, 32]), size);
});

test('a photo that was taken upright is shown upright', () => {
  assert.deepEqual(read([0xff, 0xd8], [...exif(6)], frame), { width: 800, height: 1200 });
  assert.deepEqual(read([0xff, 0xd8], [...exif(1)], frame), { width: 1200, height: 800 });
});

test('a drawing has the size or the shape that it names', () => {
  assert.deepEqual(svg('width="460.8pt" height="345.6pt" viewBox="0 0 1 1"'), { width: 614, height: 461, transparent: true });
  assert.deepEqual(svg('width="200" viewBox="0 0 24 12"'), { width: 200, height: 100, transparent: true });
  assert.deepEqual(svg('width="100%" height="100%" viewBox="0 0 24 12"'), { width: 1600, height: 800, transparent: true });
  assert.deepEqual(svg('width="1.5em" height="1em"'), { width: 24, height: 16, transparent: true });
  // Only the browser knows these
  for (const attributes of ['', 'width="17.471ex" height="5.843ex" viewBox="0 0 24 12"', 'style="width: 200px" viewBox="0 0 24 12"']) assert.equal(svg(attributes), undefined);
});

test('files that end early or hold something else have no size', () => {
  for (const file of [bytes(), bytes('x'), png(2).subarray(0, 20), bytes([0xff, 0xd8, 0xff]), bytes('RIFF....WEBPVP8 '), bytes('GIF'), bytes('GIF89a', [0, 0, 0, 0]), bytes('<html><body>'), bytes([0xff, 0xd8, 0xff, 0xe1, 0, 34], 'Exif\0\0MM')]) assert.equal(readPicture(file), undefined);
});

test('pictures in public/ are found by their address', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-pictures-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'public/blog'), { recursive: true });
  fs.writeFileSync(path.join(root, 'public/blog/图 1.png'), png(2));
  fs.writeFileSync(path.join(root, 'public/broken.png'), 'x');
  fs.writeFileSync(path.join(root, 'public/note.txt'), 'x');
  // A camera can put more in front of the size than what is read at first
  fs.writeFileSync(path.join(root, 'public/late.jpg'), bytes([0xff, 0xd8], ...Array.from({ length: 2 }, () => [0xff, 0xe2, 0xff, 0xff, ...new Array(0xfffd).fill(0)]), frame));

  const found = readPictures(root);
  assert.deepEqual(found, { 'blog/图 1.png': { width: 1200, height: 800 }, 'late.jpg': { width: 1200, height: 800 } });
  setPictures(found);
  t.after(() => setPictures());
  assert.deepEqual(sizeOf('/blog/%E5%9B%BE%201.png?v=2'), { width: 1200, height: 800 });
  assert.equal(sizeOf('/blog/%.png'), undefined);
  assert.equal(sizeOf('/constructor'), undefined);
});
