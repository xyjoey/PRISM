import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { build } from 'vite';
import { clientBuild } from '../../engine/node/vite-config.ts';
import { drawPaper, publicationsPage, temporaryFolder } from './site.ts';

function drawIcon(icon: string) {
  const { paper, list, warnings } = drawPaper('poster = {a.pdf}', { 'content/publications.toml': `${publicationsPage}[[buttons]]\nfield = "poster"\nicon = "${icon}"\n` });
  return { icon: paper.links[0].icon, button: list.match(/<a .*?<\/a>/)![0], warnings };
}

test('a Lucide name becomes shapes in the colour of the text', () => {
  for (const name of ['presentation', 'Presentation', ' presentation ']) assert.equal(drawIcon(name).icon?.type, 'svg');
  assert.deepEqual(drawIcon('square-pen').icon, drawIcon('Square Pen').icon);

  const { button } = drawIcon('presentation');
  assert.match(button, /<svg [^>]*stroke="currentColor"[^>]*aria-hidden="true" class="h-3 w-3 mr-1\.5 shrink-0"><path d="M2 3h20"><\/path>/);
});

test('names that Lucide has given up still work', () => {
  const same = [['home', 'house'], ['Edit', 'square-pen'], ['help-circle', 'circle-question-mark'], ['filter', 'funnel']];
  for (const [old, current] of same) assert.deepEqual(drawIcon(old), drawIcon(current));
});

test('an emoji stays text', () => {
  for (const emoji of ['📄', '🇨🇳', '1️⃣', '👩‍🔬', '✏️']) assert.deepEqual(drawIcon(emoji).icon, { type: 'emoji', text: emoji });
  assert.match(drawIcon('📄').button, /<svg [^>]*aria-hidden="true"[^>]*><text [^>]*>📄<\/text><\/svg>Poster/);
});

test('an image is taken from public/', () => {
  assert.deepEqual(drawIcon('/icons/a b.svg').icon, { type: 'image', src: '/icons/a%20b.svg' });
  assert.deepEqual(drawIcon('icons/a.PNG').icon, { type: 'image', src: '/icons/a.PNG' });
  assert.deepEqual(drawIcon('public/icons/a.png').icon, { type: 'image', src: '/icons/a.png' });
  assert.match(drawIcon('/icons/a.webp').button, /<img (?=[^>]*alt="")(?=[^>]*aria-hidden="true")[^>]*src="\.\.\/icons\/a\.webp"/);
});

test('an unknown name gives a button without icon and a warning with the closest name', () => {
  const { icon, button, warnings } = drawIcon('presentaton');
  assert.equal(icon, undefined);
  assert.match(button, />Poster<\/a>$/);
  assert.match(warnings.join(), /"presentaton".*"presentation"/);
  for (const name of ['constructor', '123', '海报']) assert.equal(drawIcon(name).icon, undefined, name);
});

test('the warning only names an icon that could be meant, and explains images', () => {
  for (const name of ['homes', '/icons/a.gif', '../icons/a.svg']) {
    const { icon, warnings } = drawIcon(name);
    assert.equal(icon, undefined);
    assert.doesNotMatch(warnings.join(), /closest/);
    assert.match(warnings.join(), /\.svg, \.png, \.jpg or \.webp/);
  }
});

test('visitors do not download the icon collection', async () => {
  const outDir = path.join(temporaryFolder, 'client');
  await build({ ...clientBuild(outDir), logLevel: 'error' });

  const scripts = fs.readdirSync(path.join(outDir, 'prism')).filter((file) => file.endsWith('.js'));
  assert.ok(scripts.length > 0);
  for (const script of scripts) assert.doesNotMatch(fs.readFileSync(path.join(outDir, 'prism', script), 'utf8'), /a-arrow-down/);
});
