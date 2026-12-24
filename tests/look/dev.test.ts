import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startDevServer } from '../../engine/node/dev.ts';
import { makeProject, write } from '../node/project.ts';

test('the preview shows the own CSS and follows its changes', async () => {
  const root = makeProject();
  write(root, 'public/custom.css', 'main { color: red; }');
  const { url, close } = await startDevServer({ root, port: 0 });
  try {
    for (const css of ['main { color: teal; }', 'main { color: navy; }']) {
      write(root, 'content/custom.css', css);
      const page = await (await fetch(url)).text();
      const response = await fetch(new URL(page.match(/href="(\.\/custom\.css[^"]*)"/)![1], url));
      assert.equal(response.headers.get('content-type'), 'text/css; charset=utf-8');
      assert.equal(await response.text(), css);
    }
  } finally {
    await close();
  }
});
