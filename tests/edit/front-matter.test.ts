import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { editFrontMatter, readFrontMatter } from '../../engine/edit/front-matter.ts';

const POST = `---
# Shown on the blog
title: "Hello: world"   # keep short
date: 2024-05-01
tags: [a, "b, c"] # few
links:
  - label: PDF # paper
    url: /a.pdf

  # code
  - label: Code
    url: /b
summary: |
  two
  lines
draft:
---

# Body

---
`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function edited(source: string, change: (data: any) => void): string {
  const read = readFrontMatter(source);
  assert.ok(read.ok);
  const next = structuredClone(read.data);
  change(next);
  const result = editFrontMatter(source, next);
  assert.ok(result.ok, `refused: ${JSON.stringify(result)}`);
  assert.deepEqual(readFrontMatter(result.text), { ...read, data: next });
  return result.text;
}

describe('front matter', () => {
  test('is read together with the text below it', () => {
    assert.deepEqual(readFrontMatter(POST), {
      ok: true,
      data: { title: 'Hello: world', date: '2024-05-01', tags: ['a', 'b, c'], links: [{ label: 'PDF', url: '/a.pdf' }, { label: 'Code', url: '/b' }], summary: 'two\nlines\n', draft: null },
      body: '\n# Body\n\n---\n',
    });
    assert.deepEqual(readFrontMatter('Text\n'), { ok: true, data: {}, body: 'Text\n' });
    assert.deepEqual(readFrontMatter('---\n\n# Title\n\n---\n'), { ok: true, data: {}, body: '---\n\n# Title\n\n---\n' });
  });

  test('that cannot be read is refused with the reason', () => {
    const source = '---\ntitle: "open\n---\n';
    const read = readFrontMatter(source);
    assert.ok(!read.ok && read.reason === 'unreadable' && read.detail);
    const result = editFrontMatter(source, { title: 'x' });
    assert.ok(!result.ok && result.reason === 'unreadable');
  });

  test('single values keep their quotes and comments', () => {
    assert.equal(edited(POST, (data) => (data.title = 'Say "hi"')), POST.replace('"Hello: world"', '"Say \\"hi\\""'));
    assert.equal(edited(POST, (data) => (data.date = '2025-01-02')), POST.replace('2024-05-01', '2025-01-02'));
    assert.equal(edited(POST, (data) => (data.date = 'soon: maybe')), POST.replace('2024-05-01', '"soon: maybe"'));
    assert.equal(edited(POST, (data) => (data.draft = true)), POST.replace('draft:', 'draft: true'));
    assert.equal(edited(POST, (data) => (data.summary = 'one\n中文\n')), POST.replace('  two\n  lines', '  one\n  中文'));
  });

  test('lists keep the layout and comments of their items', () => {
    assert.equal(edited(POST, (data) => data.tags.push('d')), POST.replace('"b, c"]', '"b, c", d]'));
    assert.equal(edited(POST, (data) => data.tags.shift()), POST.replace('a, "b', '"b'));
    assert.equal(edited(POST, (data) => (data.links[1].url = '/c')), POST.replace('url: /b', 'url: /c'));
    assert.equal(edited(POST, (data) => data.links.push({ label: 'X' })), POST.replace('url: /b\n', 'url: /b\n\n  - label: X\n'));
    assert.equal(edited(POST, (data) => data.links.pop()), POST.replace('\n  # code\n  - label: Code\n    url: /b\n', ''));
    assert.equal(edited(POST, (data) => data.links.shift()), POST.replace('  - label: PDF # paper\n    url: /a.pdf\n\n', ''));
  });

  test('settings can be added and removed', () => {
    assert.equal(edited(POST, (data) => (data.cover = { src: 'a.png' })), POST.replace('draft:\n', 'draft:\ncover:\n  src: a.png\n'));
    assert.equal(edited(POST, (data) => delete data.links), POST.replace(/links:[^]*url: \/b\n/, ''));
    assert.equal(edited('---\na: 1\n---\nText\n', (data) => delete data.a), '---\n---\nText\n');
    assert.equal(edited('---\n---\nText\n', (data) => (data.a = 1)), '---\na: 1\n---\nText\n');
  });

  test('is added to a post without any', () => {
    assert.deepEqual(editFrontMatter('Text\n', { title: 'A', tags: ['x'] }), { ok: true, text: '---\ntitle: A\ntags:\n  - x\n---\n\nText\n' });
    assert.deepEqual(editFrontMatter('Text\n', {}), { ok: true, text: 'Text\n' });
  });

  test('Windows line endings and a byte order mark stay', () => {
    const source = '\uFEFF---\r\ntitle: A\r\n---\r\nText';
    assert.equal(edited(source, (data) => (data.text = 'a\nb')), '\uFEFF---\r\ntitle: A\r\ntext: |-\r\n  a\r\n  b\r\n---\r\nText');
  });

  test('values that YAML would not give back are refused', () => {
    assert.deepEqual(editFrontMatter(POST, { date: new Date() }), { ok: false, reason: 'unsupported-value', detail: 'date' });
  });

  test('a change to a value that is used twice is refused', () => {
    const source = '---\na: &x { n: 1 }\nb: *x\n---\n';
    assert.deepEqual(editFrontMatter(source, { a: { n: 2 }, b: { n: 1 } }), { ok: false, reason: 'check-failed' });
    assert.equal(edited(source, (data) => (data.b = 5)), source.replace('*x', '5'));
  });
});
