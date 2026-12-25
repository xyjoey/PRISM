// Colours, fonts, the photo and light or dark, which people of 1.x changed in the code.
import { parseColor } from '../site/lib/theme/color.ts';
import { themes } from '../site/lib/theme/themes.ts';
import { isOwnLine } from './baseline.ts';
import { shownIn } from './code.ts';
import { blocksOf, declarationsOf, withoutComments, type CssBlock, type Declaration } from './css.ts';
import { CONFIG, tableIn, type Migration, type TomlData } from './migration.ts';

export const STYLES = 'src/app/globals.css';
const PROFILE = 'src/components/home/Profile.tsx';
const STORE = 'src/lib/stores/themeStore.ts';
const LAYOUT = 'src/app/layout.tsx';
const MENU = 'src/components/layout/Navigation.tsx';
const CUSTOM = 'content/custom.css';

const [classic] = themes;
const COLORS: Record<string, 'accent' | 'background' | 'text'> = { '--accent': 'accent', '--background': 'background', '--foreground': 'text' };
/** Names that PRISM 2 has for the other colours of 1.x */
const GREYS: Record<string, string> = {
  '--neutral-50': '--neutral-50', '--neutral-100': '--neutral-100', '--neutral-200': '--neutral-200', '--neutral-300': '--neutral-300', '--neutral-400': '--neutral-400',
  '--neutral-500': '--muted', '--neutral-600': '--body', '--neutral-700': '--strong', '--primary': '--primary',
};

const isLight = (head: string) => /(^|,\s*)(:root|\.light|html)\s*(,|$)/.test(head) && !/dark/.test(head);
const isDark = (head: string) => /^(:root|html)?\.dark$|^\[data-theme=["']?dark["']?\]$/.test(head);

/** Selectors that also mean something in PRISM 2: elements, the page itself and the classes that it kept. */
function fitsPrism2(head: string): boolean {
  if (/^@font-face/.test(head)) return true;
  if (/^@/.test(head)) return false;
  const classes = [...head.matchAll(/\.([\w-]+)/g)].map(([, name]) => name);
  return classes.every((name) => ['dark', 'light', 'font-serif', 'font-sans', 'font-mono'].includes(name)) && !/#[a-z]|\[data-(?!locale|theme)/i.test(head);
}

/** Adds rules to the owner's own stylesheet, which PRISM 2 loads after its own. */
export function addCss(site: Migration, css: string) {
  site.files[CUSTOM] = site.files[CUSTOM] ? `${site.files[CUSTOM].trimEnd()}\n\n${css}\n` : `/* Taken over from the old website. PRISM loads this file after its own styles. */\n\n${css}\n`;
}

function moveColors(site: Migration, light: Declaration[], dark: Declaration[]) {
  const isOwn = ({ name, value }: Declaration) => isOwnLine(STYLES, `${name}: ${value};`);
  const resolve = (value: string, all: Declaration[]): string => {
    const [, name] = value.match(/^var\((--[\w-]+)\)$/) ?? [];
    const other = name && [...all, ...light].find((declaration) => declaration.name === name);
    return other ? resolve(other.value, all.filter((declaration) => declaration !== other)) : value;
  };

  const settings: Record<'light' | 'dark', TomlData> = { light: {}, dark: {} };
  const css: Record<'light' | 'dark', string[]> = { light: [], dark: [] };
  for (const [mode, all] of [['light', light], ['dark', dark]] as const) {
    for (const declaration of all.filter(isOwn)) {
      const { name } = declaration;
      const value = resolve(declaration.value, all);
      site.explain(STYLES, ({ number }) => number === declaration.line);
      if (COLORS[name] && parseColor(value)) settings[mode][COLORS[name]] = value;
      else if (COLORS[name] || GREYS[name]) css[mode].push(`  ${COLORS[name] ? name : GREYS[name]}: ${value};`);
    }
  }
  // An accent colour counts for light and dark in PRISM 2, unless dark has one of its own
  if (settings.light.accent && !settings.dark.accent) settings.dark.accent = classic.dark.accent;

  const names = Object.entries(settings).flatMap(([mode, own]) => Object.entries(own).map(([name, value]) => (mode === 'dark' ? `dark.${name}` : name) + ` = "${value}"`));
  if (names.length > 0) {
    site.change(CONFIG, (data) => {
      const theme = tableIn(data, 'theme');
      Object.assign(theme, settings.light);
      if (Object.keys(settings.dark).length > 0) Object.assign(tableIn(theme, 'dark'), settings.dark);
    });
    site.note('colors', { file: STYLES, line: light.concat(dark).find(isOwn)?.line }, { values: names.join(', ') });
  }
  if (css.light.length > 0) addCss(site, `:root:not(.dark) {\n${css.light.join('\n')}\n}`);
  if (css.dark.length > 0) addCss(site, `:root.dark {\n${css.dark.join('\n')}\n}`);
  if (css.light.length + css.dark.length > 0) site.note('more-colors', { file: STYLES }, { count: css.light.length + css.dark.length });
}

const family = (stack: string) => stack.split(',')[0].trim().replace(/^["']|["']$/g, '');
/** Chinese characters keep a font of their own in every stack. */
const withChinese = (stack: string, kind: 'serif' | 'sans') => {
  const own = stack.replace(/,\s*(sans-serif|serif|system-ui|ui-sans-serif|ui-serif)\s*$/, '').trim();
  return `${own}, var(--han-${kind})`;
};

/** Sets the fonts, by a name of PRISM 2 if there is one. */
export function setFonts(site: Migration, { heading, body }: { heading?: string; body?: string }, place: { file: string; line?: number }) {
  const known = [
    { font: 'palatino', heading: /^(palatino|book antiqua)/i, body: undefined },
    { font: 'stix', heading: /^stix/i, body: /^stix/i },
    { font: 'helvetica', heading: /^(helvetica|arial)/i, body: /^(helvetica|arial)/i },
    { font: 'atkinson', heading: /^atkinson/i, body: /^atkinson/i },
  ].find((font) => heading && font.heading.test(family(heading)) && (font.body ? body && font.body.test(family(body)) : !body));

  if (known) {
    site.change(CONFIG, (data) => Object.assign(tableIn(data, 'theme'), { font: known.font }));
    site.note('font', place, { font: known.font });
    return;
  }
  const lines = [
    ...(heading ? [`  --font-heading: ${withChinese(heading, /sans|helvetica|arial|inter\b/i.test(family(heading)) ? 'sans' : 'serif')};`] : []),
    ...(body ? [`  --font-body: ${withChinese(body, /serif|times|georgia|garamond/i.test(family(body)) && !/sans/i.test(family(body)) ? 'serif' : 'sans')};`] : []),
  ];
  if (lines.length === 0) return;
  addCss(site, `:root {\n${lines.join('\n')}\n}`);
  site.note('font-css', place, { fonts: [heading, body].filter((stack) => stack !== undefined).map(family).join(', ') });
}

function moveFonts(site: Migration, blocks: CssBlock[], css: string) {
  const stacks: Record<string, Declaration> = {};
  for (const block of blocks.filter(({ head }) => /^@theme|^:root$|^body$/.test(head) || isLight(head))) {
    for (const declaration of declarationsOf(block, css)) {
      const name = declaration.name === 'font-family' && block.head === 'body' ? '--font-sans' : declaration.name;
      if (!/^--font-(sans|serif)$/.test(name) || /var\(/.test(declaration.value)) continue;
      if (isOwnLine(STYLES, `${declaration.name}: ${declaration.value};`)) stacks[name] = declaration;
    }
  }
  const { '--font-serif': serif, '--font-sans': sans } = stacks;
  site.explain(STYLES, ({ number, text }) => [serif?.line, sans?.line].includes(number) || /^--font-(sans|serif|mono)\s*:/.test(text));
  // PRISM's own fonts with other ones behind them look the same
  const heading = serif && !/^(georgia( cdn)?|gelasio)$/i.test(family(serif.value)) ? serif.value : undefined;
  const body = sans && !/^inter$/i.test(family(sans.value)) ? sans.value : undefined;
  if (heading || body) setFonts(site, { heading, body }, { file: STYLES, line: (serif ?? sans).line });
}

function moveRules(site: Migration, blocks: CssBlock[], css: string) {
  const lines = css.split('\n');
  const lost: CssBlock[] = [];

  for (const block of blocks) {
    if (/^@(theme|variant|custom-variant|source|plugin|utility|config)/.test(block.head)) continue;
    const own = site.unexplained(STYLES).filter(({ number }) => number >= block.line && number < block.end);
    if (own.length === 0) continue;
    const isRoot = isLight(block.head) || isDark(block.head);
    if (/@apply/.test(block.body) || (!isRoot && !fitsPrism2(block.head))) {
      lost.push(block);
      site.explain(STYLES, ({ number }) => number >= block.line && number < block.end);
      continue;
    }
    const isNew = !isRoot && own.some(({ number }) => number === block.line);
    const inside = isNew ? [] : declarationsOf(block, css).filter(({ name, value }) => isOwnLine(STYLES, `${name}: ${value};`) && !/^(--.*|font-family)$/.test(name));
    if (isNew) addCss(site, lines.slice(block.line - 1, block.end - 1).join('\n'));
    else if (inside.length > 0) addCss(site, `${block.head} {\n${inside.map(({ name, value }) => `  ${name}: ${value};`).join('\n')}\n}`);
    // The page itself has a colour in PRISM 2, which would cover the one behind it
    const showsBehind = block.head === 'html' && /background/.test(block.body) && !blocks.some(({ head, body }) => head === 'body' && /background/.test(body));
    if (showsBehind) addCss(site, 'body {\n  background: none;\n}');
    if (isNew || inside.length > 0) site.note('css', { file: STYLES, line: block.line }, { rule: block.head.slice(0, 60) });
    site.explain(STYLES, ({ number }) => number >= block.line && number < block.end);
  }
  if (lost.length > 0) site.note('css-classes', { file: STYLES, line: lost[0].line }, { count: lost.length, rules: lost.slice(0, 3).map(({ head }) => head.slice(0, 40)).join('; ') });
}

/** How wide the innermost elements around a photo make it, in percent of the usual 16rem. Undefined if that depends on the page. */
function sizeOf(elements: string): number | undefined {
  const width = [...elements.matchAll(/(?<![\w:-])w-([^\s"'`}]+)/g)].map(([, size]) => size).findLast((size) => size !== 'full');
  if (!width) return 100;
  const [, number, unit] = width.match(/^\[([\d.]+)(px|rem)\]$/) ?? width.match(/^(\d+(?:\.5)?)()$/) ?? [];
  if (!number) return undefined;
  const rem = Number(number) / (unit === 'px' ? 16 : unit === 'rem' ? 1 : 4);
  return Math.min(Math.max(Math.round((rem / 16) * 100), 25), 150);
}

function movePhoto(site: Migration) {
  const text = site.old[PROFILE];
  if (!text) return;
  const at = text.search(/src=\{[^}]*avatar/);
  const start = text.lastIndexOf('<', at);
  const image = at < 0 ? '' : text.slice(start, text.indexOf('>', at) + 1);
  const frame = text.slice(Math.max(at - 500, 0), at) + image;
  const lineNumber = site.lineOf(PROFILE, /src=\{[^}]*avatar/);
  const place = { file: PROFILE, line: lineNumber };

  const [, exact, side] = image.match(/\bobject-(?:\[([^\]]+)\]|(top|bottom|left|right))/) ?? [];
  const [, style] = image.match(/objectPosition:\s*['"`]([^'"`]+)['"`]/) ?? [];
  const position = style ?? exact?.replaceAll('_', ' ') ?? side;
  const corners = [...frame.matchAll(/\brounded(?:-(\w+|\[[^\]]+\]))?\b(?![\w-])/g)].map(([, size]) => size ?? '');
  const isChanged = site.changed.has(PROFILE) && at >= 0;
  const shape = !isChanged ? undefined : corners.includes('full') ? 'circle' : corners.length === 0 || corners.every((size) => size === 'none') ? 'square' : undefined;

  if (at >= 0 && (position || shape)) {
    site.change(CONFIG, (data) => {
      const author = tableIn(data, 'author');
      if (position && !author.avatar_position) author.avatar_position = position;
      if (shape && !author.avatar_shape) author.avatar_shape = shape;
    });
  }
  if (shape) site.note('avatar-shape', place, { shape });
  if (isChanged && position && isOwnLine(PROFILE, `className="w-full h-full object-cover object-[${position.replaceAll(' ', '_')}]"`)) site.note('avatar-position', place, { position });
  const size = isChanged ? sizeOf(text.slice(Math.max(at - 500, 0), Math.max(start, 0)).split(/<\/[\w.]*>|\/>/).at(-1)! + image) : 100;
  if (size === undefined) site.note('avatar-width', place);
  else if (size !== 100) {
    site.change(CONFIG, (data) => void (tableIn(data, 'author').avatar_size ??= size));
    site.note('avatar-size', place, { size });
  }
  const others = shownIn(text).filter((position) => position !== start).map((position) => text.slice(0, position).split('\n').length);
  site.explain(PROFILE, ({ number }) => lineNumber !== undefined && Math.abs(number - lineNumber) < 9 && !others.includes(number));
}

function moveMode(site: Migration) {
  const stored = site.changedText(STORE)?.match(/^\s*theme:\s*['"](light|dark)['"]/m);
  const found = stored ?? site.changedText(LAYOUT)?.match(/\.theme\s*(?:\|\||\?\?)\s*['"](light|dark)['"]/);
  if (found) {
    const [code, mode] = found;
    const file = stored ? STORE : LAYOUT;
    site.change(CONFIG, (data) => Object.assign(tableIn(data, 'theme'), { mode }));
    site.note('mode', { file, line: site.old[file].split('\n').findIndex((line) => line.includes(code.trim())) + 1 }, { mode });
  }
  if (stored) site.explain(STORE);
  const menu = site.changedText(MENU);
  if (menu === undefined) return;
  if (!menu.includes('<ThemeToggle')) {
    site.change(CONFIG, (data) => Object.assign(tableIn(data, 'theme'), { switcher: false }));
    site.note('no-switcher', { file: MENU });
  }
  if (!menu.includes('<LanguageToggle') && site.languages.enabled) {
    site.change(CONFIG, (data) => Object.assign(tableIn(data, 'i18n'), { switcher: false }));
    site.note('no-language-switcher', { file: MENU });
  }
}

export function moveLook(site: Migration) {
  const css = site.changedText(STYLES);
  if (css !== undefined) {
    const blocks = blocksOf(css);
    const variables = (fits: (head: string) => boolean) => blocks.filter(({ head }) => fits(head)).flatMap((block) => declarationsOf(block, css)).filter(({ name }) => name.startsWith('--'));
    moveColors(site, variables(isLight), variables(isDark));
    moveFonts(site, blocks, css);
    // PRISM 2 has no other variables of 1.x, and rules that need the owner's own ones bring them along
    const code = withoutComments(css).split('\n');
    site.explain(STYLES, ({ number, text }) => /^--[\w-]+\s*:/.test(text) || code[number - 1].trim() === '');
    moveRules(site, blocks, css);
    const used = new Set([...(site.files[CUSTOM] ?? '').matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name));
    for (const [selector, fits] of [[':root', isLight], [':root.dark', isDark]] as const) {
      const own = variables(fits).filter(({ name, value }) => used.has(name) && !COLORS[name] && !GREYS[name] && isOwnLine(STYLES, `${name}: ${value};`));
      if (own.length > 0) addCss(site, `${selector} {\n${own.map(({ name, value }) => `  ${name}: ${value};`).join('\n')}\n}`);
    }
  }
  movePhoto(site);
  moveMode(site);
}
