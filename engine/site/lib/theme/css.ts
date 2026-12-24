// Turns [theme] in content/config.toml into the values that the stylesheet uses. Runs in Node and in browsers.
import { BLACK, blackOrWhite, contrast, leastContrast, luminance, mix, parseColor, readable, TEXT_CONTRAST, toHex, WHITE, type Rgb } from './color.ts';
import { fonts, type FontName } from './fonts.ts';
import { themes, type Density, type Palette, type Radius, type Theme, type ThemeName, type Width } from './themes.ts';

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

const RADIUS: Record<Radius, number> = { none: 0, small: 0.5, medium: 1, large: 1.75 };
const WIDTH: Record<Width, number> = { narrow: 0.86, normal: 1, wide: 1.14 };
const DENSITY: Record<Density, number> = { compact: 0.88, normal: 1, spacious: 1.1 };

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

  const accent = readable(parseColor(own.accent) ?? parseColor(palette.accent)!, [background, surface], BUTTON_CONTRAST);
  const onAccent = [WHITE, text, background].find((color) => contrast(color, accent) >= TEXT_CONTRAST) ?? blackOrWhite([accent]);
  const accentHover = mix(accent, luminance(accent) > luminance(onAccent) ? WHITE : BLACK, 0.15);

  const panels = [background, surface, card, greys[0], greys[1]];
  const tinted = panels.map((panel) => mix(panel, accent, 0.1));
  const onPanels = (color: Rgb) => toHex(readable(color, panels));
  // Menu entries and some links stand on a tint of the accent colour
  const onTints = (color: Rgb) => {
    const found = readable(color, [...panels, ...tinted]);
    return leastContrast(found, panels) >= TEXT_CONTRAST ? toHex(found) : onPanels(color);
  };
  const [muted, body, strong, primary] = greys.slice(PANELS);

  return {
    background: toHex(background),
    foreground: onPanels(text),
    surface: toHex(surface),
    card: toHex(card),
    ...Object.fromEntries([50, 100, 200, 300, 400].map((step, index) => [`neutral-${step}`, toHex(greys[index])])),
    muted: onPanels(muted),
    body: onPanels(body),
    strong: onPanels(strong),
    primary: onTints(primary),
    accent: toHex(accent),
    'accent-hover': toHex(accentHover),
    'accent-text': onTints(accent),
    'on-accent': toHex(onAccent),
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
  const shape = declare({
    'font-heading': heading,
    'font-body': body,
    'heading-weight': theme.headingWeight,
    'heading-size': theme.headingSize,
    'heading-tracking': theme.headingTracking,
    round: choose(RADIUS, config.radius, theme.radius),
    'page-width': choose(WIDTH, config.width, theme.width),
    density: choose(DENSITY, config.density, theme.density),
    shade: theme.shadow,
    lift: theme.shadow > 0 ? 1.015 : 1,
  });

  // The owner's own CSS comes later, and what it sets for :root is meant for light mode
  return `:root{${shape}${light}}:root.dark{${night}}`;
}

/** What a form needs to offer the themes. */
export const themeList = themes.map(({ name, title, description, font, light, dark }) => ({
  name,
  title,
  description,
  font,
  /** Background, card, text and accent colour */
  sample: { light: sampleOf(light), dark: sampleOf(dark) },
}));

function sampleOf({ background, surface, text, accent }: Palette): string[] {
  return [background, surface, text, accent];
}
