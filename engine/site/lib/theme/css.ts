// Turns [theme] in content/config.toml into the values that the stylesheet uses. Runs in Node and in browsers.
import { BLACK, blackOrWhite, contrast, leastContrast, luminance, mix, parseColor, readable, TEXT_CONTRAST, toHex, WHITE, type Rgb } from './color.ts';
import { fonts, type FontName } from './fonts.ts';
import { themes, type Cards, type Density, type Menu, type Palette, type Radius, type Theme, type ThemeName, type Width } from './themes.ts';

/** Where visitors start: as their device is set, or always light or dark. */
export type ThemeMode = 'system' | 'light' | 'dark';

export interface ThemeColors {
  accent?: string;
  background?: string;
  text?: string;
}

/** [theme] in content/config.toml */
export interface ThemeConfig extends ThemeColors {
  name?: ThemeName;
  /** Colours for dark mode only */
  dark?: ThemeColors;
  font?: FontName;
  radius?: Radius;
  width?: Width;
  density?: Density;
  cards?: Cards;
  menu?: Menu;
  mode?: ThemeMode;
  switcher?: boolean;
  css?: string;
}

/** Address of the owner's own CSS in the finished website. At the root of the site, url(photo.jpg) finds the files of public/. */
export const CUSTOM_CSS = 'custom.css';

// How much of the text colour is in each grey: panels and lines first, then text
const LIGHT_MIX = [0.03, 0.06, 0.12, 0.2, 0.42, 0.6, 0.72, 0.82, 0.9];
const DARK_MIX = [0.03, 0.09, 0.16, 0.27, 0.42, 0.62, 0.78, 0.88, 1];
/** Number of greys that are panels and lines */
const PANELS = 5;

/** A button in the accent colour has to stand out from the page. */
const BUTTON_CONTRAST = 2;
/** In what opens above an icon, a dark red or green is enough. */
const BUBBLE_CONTRAST = 1.4;

/** Kinds of words in code, and the boxes for notes and warnings in a text. Each theme makes them as dark or as light as its pages need. */
const INKS = {
  light: { violet: '#8a3fb0', green: '#24773f', amber: '#a35a0c', blue: '#2a5bc7', teal: '#1d6f73', red: '#b3261e' },
  dark: { violet: '#d3a8f0', green: '#8fd6a4', amber: '#ecc07a', blue: '#9dc1fb', teal: '#83d3cd', red: '#f79d94' },
};
/** How much of its ink such a box has in it. Used by styles/markdown.css too. */
export const INK_TINT = 0.08;
/** A little more than asked for, because the tint darkens with the ink */
const INK_CONTRAST = 4.7;

const RADIUS: Record<Radius, number> = { none: 0, small: 0.5, medium: 1, large: 1.75 };
const WIDTH: Record<Width, number> = { narrow: 0.86, normal: 1, wide: 1.14 };
const DENSITY: Record<Density, number> = { compact: 0.88, normal: 1, spacious: 1.1 };

/** For globals.css: a line around cards and between them, room inside and between them, and their colours. */
const CARDS: Record<Cards, Record<string, string | number>> = {
  raised: { sides: 1, line: 1, box: 1, gap: 1, fill: 'var(--surface)', 'fill-small': 'var(--card)', hover: 'var(--card-fill)', shadow: 'var(--shadow-sm)', 'shadow-hover': 'var(--shadow-lg)' },
  outlined: { sides: 1, line: 1, box: 1, gap: 1, fill: 'var(--surface)', 'fill-small': 'var(--surface)', hover: 'var(--card)', shadow: 'none', 'shadow-hover': 'none' },
  filled: { sides: 0, line: 0, box: 1, gap: 1, fill: 'var(--card)', 'fill-small': 'var(--card)', hover: 'var(--card)', shadow: 'var(--shadow-float)', 'shadow-hover': 'var(--shadow-float-hover)' },
  plain: { sides: 0, line: 1, box: 0, gap: 0, fill: 'transparent', 'fill-small': 'transparent', hover: 'transparent', shadow: 'none', 'shadow-hover': 'none' },
};

const MENU: Record<Menu, Record<string, string | number>> = {
  tint: { box: 1, mark: 'color-mix(in srgb, var(--accent) 10%, transparent)', line: 'transparent' },
  grey: { box: 1, mark: 'var(--neutral-100)', line: 'transparent' },
  underline: { box: 0, mark: 'transparent', line: 'var(--accent)' },
  plain: { box: 1, mark: 'transparent', line: 'transparent' },
};

/** The colours of one mode, by the name of their CSS variable. */
export function resolveColors(palette: Palette, own: ThemeColors = {}): Record<string, string> {
  const ownBackground = parseColor(own.background);
  const background = ownBackground ?? parseColor(palette.background)!;
  const ownText = parseColor(own.text);
  // On a background of the owner's choice, the text of the theme may have to change from dark to light
  const text = ownText ? readable(ownText, [background]) : readable(parseColor(palette.text)!, [background], 10);
  const isDark = luminance(background) < luminance(text);

  // Panels are a little closer to the text than the page. If the text is not easy to read already, they go the other way.
  const toward = contrast(background, text) >= 8 ? text : isDark ? BLACK : WHITE;
  const ownSurface = isDark ? mix(background, toward, DARK_MIX[0]) : mix(background, WHITE, 0.6);
  const surface = ownBackground ? ownSurface : parseColor(palette.surface)!;
  // Panels are on the page and on cards, so they start from whichever is closer to the text
  const base = contrast(surface, toward) < contrast(background, toward) ? surface : background;
  const mixed = (isDark ? DARK_MIX : LIGHT_MIX).map((amount, index) =>
    index < PANELS ? mix(index === 0 ? background : base, toward, amount) : mix(background, text, amount));
  const greys = !ownBackground && !ownText && palette.greys ? palette.greys.map((grey) => parseColor(grey)!) : mixed;
  const card = (!ownBackground && parseColor(palette.card)) || surface;

  const panel = (!ownBackground && parseColor(palette.panel)) || card;
  const chip = (!ownBackground && parseColor(palette.chip)) || greys[1];

  const accent = readable(parseColor(own.accent) ?? parseColor(palette.accent)!, [background, surface], BUTTON_CONTRAST);
  // What the theme wants only goes with its own accent colour
  const onAccent = (toHex(accent) === palette.accent && parseColor(palette.onAccent)) || [WHITE, text, background].find((color) => contrast(color, accent) >= TEXT_CONTRAST) || blackOrWhite([accent]);
  const accentHover = mix(accent, luminance(accent) > luminance(onAccent) ? WHITE : BLACK, 0.15);

  const panels = [background, surface, card, panel, greys[0], greys[1], chip];
  const tinted = panels.map((panel) => mix(panel, accent, 0.1));
  const onPanels = (color: Rgb) => toHex(readable(color, panels));
  // Menu entries and some links stand on a tint of the accent colour
  const onTints = (color: Rgb) => {
    const found = readable(color, [...panels, ...tinted]);
    return leastContrast(found, panels) >= TEXT_CONTRAST ? toHex(found) : onPanels(color);
  };
  const [muted, body, strong, primary] = greys.slice(PANELS);
  // What opens above an icon is dark in both modes, and in dark mode a little lighter than the page
  const [bubble, onBubble] = isDark ? [greys[1], parseColor(onPanels(text))!] : [parseColor(onTints(primary))!, background];
  // A button in it that is as dark as the box would not look like one
  const softer = mix(onBubble, bubble, 0.15);
  const [button, onButton, buttonHover] = contrast(accent, bubble) < BUBBLE_CONTRAST ? [onBubble, bubble, contrast(softer, bubble) >= TEXT_CONTRAST ? softer : onBubble] : [accent, onAccent, accentHover];

  const code = mix(background, greys[1], 0.6);
  const inks = Object.entries(INKS[isDark ? 'dark' : 'light']).map(([name, value]) => {
    const ink = parseColor(value)!;
    const grounds = [background, code].flatMap((ground) => [ground, mix(ground, ink, INK_TINT)]);
    const best = readable(ink, grounds, INK_CONTRAST);
    // On a middle grey of the owner nothing is readable everywhere, and code matters most
    return [`ink-${name}`, toHex(leastContrast(best, grounds) < TEXT_CONTRAST ? readable(ink, [code], TEXT_CONTRAST) : best)];
  });

  return {
    background: toHex(background),
    foreground: onPanels(text),
    surface: toHex(surface),
    card: toHex(card),
    panel: toHex(panel),
    chip: toHex(chip),
    ...Object.fromEntries([50, 100, 200, 300, 400].map((step, index) => [`neutral-${step}`, toHex(greys[index])])),
    muted: onPanels(muted),
    body: onPanels(body),
    strong: onPanels(strong),
    primary: onTints(primary),
    accent: toHex(accent),
    'accent-hover': toHex(accentHover),
    'accent-text': onTints(accent),
    'on-accent': toHex(onAccent),
    bubble: toHex(bubble),
    'on-bubble': toHex(onBubble),
    'bubble-button': toHex(button),
    'bubble-button-hover': toHex(buttonHover),
    'on-bubble-button': toHex(onButton),
    code: toHex(code),
    ...Object.fromEntries(inks),
  };
}

const declare = (values: Record<string, string | number>) => Object.entries(values).map(([name, value]) => `--${name}:${value};`).join('');
const choose = <Key extends string, Value>(options: Record<Key, Value>, own: unknown, preset: Key) =>
  options[typeof own === 'string' && Object.hasOwn(options, own) ? (own as Key) : preset];

/** The CSS of a theme. The rest of the stylesheet is the same for all of them, so replacing this changes the look at once. */
export function themeCss(config: ThemeConfig = {}): string {
  const theme: Theme = themes.find(({ name }) => name === config.name) ?? themes[0];
  const { heading, body } = fonts.find(({ name }) => name === config.font) ?? fonts.find(({ name }) => name === theme.font)!;
  const { accent, background, text, dark } = config;
  const [light, night] = [
    resolveColors(theme.light, { accent, background, text }),
    resolveColors(theme.dark, { accent, ...dark }),
  ].map((colors) => {
    const isDark = luminance(parseColor(colors.background)!) < luminance(parseColor(colors.foreground)!);
    return `color-scheme:${isDark ? 'dark' : 'light'};${declare(colors)}`;
  });
  const named = (start: string, values: Record<string, string | number>) => Object.fromEntries(Object.entries(values).map(([name, value]) => [`${start}-${name}`, value]));
  const shape = declare({
    'font-heading': heading,
    'font-body': body,
    'heading-weight': theme.headingWeight,
    'title-weight': theme.titleWeight,
    'heading-size': theme.headingSize,
    'heading-tracking': theme.headingTracking,
    round: choose(RADIUS, config.radius, theme.radius),
    'page-width': choose(WIDTH, config.width, theme.width),
    density: choose(DENSITY, config.density, theme.density),
    shade: theme.shadow,
    lift: theme.shadow > 0 ? 1.015 : 1,
    pill: theme.pills && config.radius === undefined ? '99rem' : '0px',
    photo: theme.photo === 'circle' ? '50%' : 'var(--radius-2xl)',
    'photo-size': theme.photo === 'circle' ? '13.5rem' : '16rem',
    role: theme.role === 'accent' ? 'var(--accent-text)' : 'var(--muted)',
    link: theme.links === 'accent' ? 'var(--accent-text)' : 'var(--primary)',
    'link-line': theme.links === 'accent' ? 'transparent' : 'var(--accent)',
    ...named('card', choose(CARDS, config.cards, theme.cards)),
    ...named('menu', choose(MENU, config.menu, theme.menu)),
  });

  // The owner's own CSS comes later, and what it sets for :root is meant for light mode
  return `:root{${shape}${light}}:root.dark{${night}}`;
}

/** What a form needs to offer the themes. */
export const themeList = themes.map(({ name, title, description, font, headingWeight, headingTracking, radius, cards, light, dark }) => ({
  name,
  title,
  description,
  font,
  headingWeight,
  headingTracking,
  /** Round corners of a small card, in pixels */
  corner: RADIUS[radius] * 4,
  cards,
  /** Colours of the page, a card, a line, the text and the accent */
  sample: { light: sampleOf(light), dark: sampleOf(dark) },
}));

function sampleOf(palette: Palette) {
  const { background, surface, card, 'neutral-200': line, foreground, accent } = resolveColors(palette);
  return { background, card: palette.card === undefined ? surface : card, line, text: foreground, accent };
}
