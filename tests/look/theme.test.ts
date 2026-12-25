import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import { contrast, mix, parseColor, toHex, type Rgb } from '../../engine/site/lib/theme/color.ts';
import { INK_TINT, resolveColors, themeCss } from '../../engine/site/lib/theme/css.ts';
import { themes, type Palette } from '../../engine/site/lib/theme/themes.ts';

const PANELS = ['background', 'surface', 'card', 'panel', 'chip', 'neutral-50', 'neutral-100'];
const TEXTS = ['foreground', 'primary', 'strong', 'body', 'muted', 'accent-text'];

const INKS = ['ink-violet', 'ink-green', 'ink-amber', 'ink-blue', 'ink-teal', 'ink-red'];

const hex = fc.integer({ min: 0, max: 0xffffff }).map((value) => `#${value.toString(16).padStart(6, '0')}`);
const modes = themes.flatMap((theme) => (['light', 'dark'] as const).map((mode) => ({ name: `${theme.name}, ${mode}`, palette: theme[mode] as Palette })));
/** White on gold or clay is a choice of the theme, on small buttons only. With another accent colour, it has to be easy to read. */
const least = (palette: Palette, accent = palette.accent) => (palette.onAccent && accent === palette.accent ? 1.8 : 4.5);

/** Pairs of colours that are too close to each other. Tints and darker panels are only promised on the backgrounds of the themes. */
function unreadable(colors: Record<string, string>, { ownBackground = false, onAccent = 4.5 } = {}): string[] {
  const rgb = (name: string) => parseColor(colors[name])!;
  const problems: string[] = [];
  const compare = (name: string, on: string, background: Rgb, least = 4.5) => {
    const value = contrast(rgb(name), background);
    if (value < least) problems.push(`${name} ${colors[name]} on ${on} ${toHex(background)}: ${value.toFixed(2)}`);
  };

  for (const panel of PANELS) {
    for (const name of TEXTS) compare(name, panel, rgb(panel));
    if (!ownBackground) for (const name of ['primary', 'accent-text']) compare(name, `tinted ${panel}`, mix(rgb(panel), rgb('accent'), 0.1));
  }
  if (!ownBackground) for (const name of ['primary', 'strong', 'body']) compare(name, 'neutral-200', rgb('neutral-200'));
  // Code, with lines that were added or taken away, and boxes for notes and warnings
  for (const name of ['strong', 'muted', ...INKS]) compare(name, 'code', rgb('code'));
  if (!ownBackground) for (const name of INKS) for (const ground of ['code', 'background']) compare(name, `tinted ${ground}`, mix(rgb(ground), rgb(name), INK_TINT));
  compare('on-accent', 'accent', rgb('accent'), onAccent);
  compare('on-accent', 'accent-hover', rgb('accent-hover'), onAccent);
  compare('on-bubble', 'bubble', rgb('bubble'));
  for (const button of ['bubble-button', 'bubble-button-hover']) compare('on-bubble-button', button, rgb(button), onAccent);
  return problems;
}

test('buttons and tags on cards have a shape in every theme', () => {
  for (const { name, palette } of modes) {
    const { chip, card, surface } = resolveColors(palette);
    assert.ok(chip !== card && chip !== surface, `${name}: ${chip}`);
  }
});

test('what opens above an icon is dark in both modes, with a button that can be seen', () => {
  for (const { name, palette } of modes) {
    const [bubble, button, page] = ['bubble', 'bubble-button', 'background'].map((color) => parseColor(resolveColors(palette)[color])!);
    assert.ok(contrast(bubble, [255, 255, 255]) > 9, `${name}: ${toHex(bubble)}`);
    assert.ok(contrast(bubble, button) > 1.4 && toHex(bubble) !== toHex(page), `${name}: ${toHex(button)} on ${toHex(bubble)}`);
  }
});

describe('text is readable', () => {
  test('in every theme', () => {
    for (const { name, palette } of modes) assert.deepEqual(unreadable(resolveColors(palette), { onAccent: least(palette) }), [], name);
  });

  test('in every theme with any accent colour', () => {
    for (const { palette } of modes) {
      fc.assert(fc.property(hex, (accent) => assert.deepEqual(unreadable(resolveColors(palette, { accent }), { onAccent: least(palette, accent) }), [])), { numRuns: 500 });
    }
  });

  test('with any background, text and accent colour', () => {
    for (const { palette } of modes) {
      fc.assert(
        fc.property(fc.record({ background: hex, text: hex, accent: hex }, { requiredKeys: [] }), (own) =>
          assert.deepEqual(unreadable(resolveColors(palette, own), { ownBackground: true, onAccent: least(palette, own.accent) }), [])),
        { numRuns: 500 },
      );
    }
  });
});

test('paper is white with dark text, also from dark mode', () => {
  const css = fs.readFileSync(new URL('../../engine/site/styles/globals.css', import.meta.url), 'utf8');
  const [, block] = css.match(/@media print \{\s*:root,\s*:root\.dark \{([^}]*)/)!;
  const printed = Object.fromEntries([...block.matchAll(/--([\w-]+): (#\w+);/g)].map(([, name, color]) => [name, color]));
  for (const { name, palette } of modes) {
    const colors = { ...resolveColors(palette), ...printed };
    assert.deepEqual(unreadable(colors, { onAccent: least(palette) }), [], name);
    for (const panel of [...PANELS, 'code']) assert.equal(colors[panel], '#fff', panel);
  }
});

test('the stylesheets give text no other colours than these', () => {
  const styles = new URL('../../engine/site/styles/', import.meta.url);
  const names = [...TEXTS, ...INKS, 'on-accent', 'ink', 'link'].map((name) => `var(--${name})`);
  for (const file of fs.readdirSync(styles).filter((name) => name.endsWith('.css'))) {
    const colors = [...fs.readFileSync(new URL(file, styles), 'utf8').matchAll(/\s(?:color|--text-color-[\w-]+): ([^;]+);/g)].map(([, color]) => color);
    // A grey such as --neutral-600 is a text in light mode, but a line in dark mode
    assert.deepEqual(colors.filter((color) => ![...names, 'inherit'].includes(color)), [], file);
  }
});

describe('themeCss', () => {
  const valueIn = (css: string, name: string, dark = false) => css.split(':root.dark{')[dark ? 1 : 0].match(new RegExp(`--${name}:([^;]*);`))?.[1];

  test('is the classic theme without settings, with a name nobody knows and with nonsense in it', () => {
    const css = themeCss();
    assert.equal(valueIn(css, 'background'), '#fefffe');
    assert.equal(valueIn(css, 'neutral-200'), '#e2e8f0');
    assert.equal(valueIn(css, 'accent', true), '#e4b976');
    const wrong = { name: 'fancy', accent: 'bleu', radius: 'huge', width: 'toString', font: 'comic' } as unknown as Parameters<typeof themeCss>[0];
    assert.equal(themeCss(wrong), css);
  });

  test('uses the accent colour in both modes, unless dark mode has its own', () => {
    const css = themeCss({ accent: 'steelblue' });
    assert.equal(valueIn(css, 'accent'), '#4682b4');
    assert.equal(valueIn(css, 'accent', true), '#4682b4');
    assert.equal(valueIn(themeCss({ accent: 'steelblue', dark: { accent: 'gold' } }), 'accent', true), '#ffd700');
  });

  test('uses background and text colour only in light mode', () => {
    const css = themeCss({ background: '#ffffff', text: '#222222' });
    assert.equal(valueIn(css, 'background'), '#ffffff');
    assert.equal(valueIn(css, 'foreground'), '#222222');
    assert.equal(valueIn(css, 'background', true), '#0f172a');
  });

  test('tells the browser that a dark background is dark', () => {
    assert.match(themeCss({ background: '#101418' }), /color-scheme:dark;.*:root\.dark\{color-scheme:dark;/);
  });

  test('sets fonts and shape one by one', () => {
    const css = themeCss({ name: 'silver', font: 'stix', radius: 'none', width: 'narrow', density: 'compact' });
    assert.match(valueIn(css, 'font-heading')!, /^'STIX Two Text'/);
    assert.deepEqual(['round', 'page-width', 'density'].map((name) => valueIn(css, name)), ['0', '0.86', '0.88']);
  });

  test('takes cards and the menu from the theme until they are set', () => {
    const shapeOf = (css: string) => ['card-box', 'card-line', 'menu-box'].map((name) => valueIn(css, name));
    assert.deepEqual(shapeOf(themeCss({ name: 'paper' })), shapeOf(themeCss({ cards: 'plain', menu: 'underline' })));
    assert.deepEqual(shapeOf(themeCss({ name: 'paper', cards: 'raised', menu: 'tint' })), shapeOf(themeCss()));
  });
});
