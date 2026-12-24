// Reads colours and finds readable ones. Runs in Node and in browsers.

/** Red, green and blue from 0 to 1. */
export type Rgb = [number, number, number];

/** WCAG AA for text of normal size. */
export const TEXT_CONTRAST = 4.5;

const NAMES =
  'aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd ' +
  'blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed ' +
  'cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 ' +
  'darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f ' +
  'darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 ' +
  'dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 ' +
  'goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 ' +
  'khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff ' +
  'lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa ' +
  'lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 ' +
  'mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a ' +
  'mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 ' +
  'oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee ' +
  'palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 ' +
  'rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 ' +
  'skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 ' +
  'tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32';

const named = new Map([...NAMES.matchAll(/(\w+) ([\da-f]{6})/g)].map(([, name, hex]) => [name, hex]));

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** The colour that a page can write as hex, so that contrast is measured on what visitors see. */
const round = (color: Rgb) => color.map((channel) => Math.round(clamp(channel) * 255) / 255) as Rgb;

function fromHsl(hue: number, saturation: number, lightness: number): Rgb {
  const channel = (offset: number) => {
    const k = (offset + (((hue % 360) + 360) % 360) / 30) % 12;
    return lightness - saturation * Math.min(lightness, 1 - lightness) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

/** Reads #1e5aa8, #15a, rgb(30 90 168), hsl(214 70% 39%) and the names of CSS such as steelblue. Colours must be opaque. */
export function parseColor(value: unknown): Rgb | null {
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();

  const short = text.match(/^#([\da-f])([\da-f])([\da-f])$/)?.slice(1).map((digit) => digit + digit).join('');
  const hex = short ?? text.match(/^#([\da-f]{6})$/)?.[1] ?? named.get(text);
  if (hex) return [0, 2, 4].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255) as Rgb;

  const number = String.raw`\s*(-?[\d.]+)`;
  const rgb = text.match(new RegExp(String.raw`^rgb\(${number}(%?)[\s,]${number}(%?)[\s,]${number}(%?)\s*\)$`));
  if (rgb) return round([1, 3, 5].map((index) => Number(rgb[index]) / (rgb[index + 1] ? 100 : 255)) as Rgb);

  const hsl = text.match(new RegExp(String.raw`^hsl\(${number}(?:deg)?[\s,]${number}%[\s,]${number}%\s*\)$`));
  return hsl && round(fromHsl(Number(hsl[1]), clamp(Number(hsl[2]) / 100), clamp(Number(hsl[3]) / 100)));
}

export const toHex = (color: Rgb) => `#${color.map((channel) => Math.round(clamp(channel) * 255).toString(16).padStart(2, '0')).join('')}`;

const linear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
const gamma = (channel: number) => (channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055);

export function luminance(color: Rgb): number {
  const [red, green, blue] = color.map(linear);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** WCAG contrast between two colours, from 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

/** The lowest contrast that a colour has on any of the backgrounds. */
export const leastContrast = (color: Rgb, backgrounds: Rgb[]) => Math.min(...backgrounds.map((background) => contrast(color, background)));

/** What one sees where the second colour covers the first with the given opacity. */
export const mix = (below: Rgb, above: Rgb, opacity: number) => round(below.map((channel, index) => channel + (above[index] - channel) * opacity) as Rgb);

export const BLACK: Rgb = [0, 0, 0];
export const WHITE: Rgb = [1, 1, 1];

/** Black or white, whichever is easier to read. On a single background it always reaches 4.5. */
export const blackOrWhite = (backgrounds: Rgb[]) => (leastContrast(BLACK, backgrounds) >= leastContrast(WHITE, backgrounds) ? BLACK : WHITE);

// Oklch keeps the hue while a colour gets darker or lighter: https://bottosson.github.io/posts/oklab/
function toOklch(color: Rgb): [number, number, number] {
  const [r, g, b] = color.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(a, bb), Math.atan2(bb, a)];
}

function fromOklch(lightness: number, chroma: number, hue: number): Rgb {
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(gamma) as Rgb;
}

const isColor = (color: Rgb) => color.every((channel) => channel >= -0.0001 && channel <= 1.0001);

/** Same hue at another lightness, as colourful as a screen can show it. */
function withLightness(color: Rgb, lightness: number): Rgb {
  const [, chroma, hue] = toOklch(color);
  let shown = 0;
  for (let step = chroma / 2; step > 0.0005; step /= 2) {
    if (isColor(fromOklch(lightness, shown + step, hue))) shown += step;
  }
  return round(fromOklch(lightness, shown, hue));
}

/** The colour itself if it can be read on all backgrounds, or else the closest darker or lighter one that can. */
export function readable(color: Rgb, backgrounds: Rgb[], minimum = TEXT_CONTRAST): Rgb {
  const isReadable = (candidate: Rgb) => leastContrast(candidate, backgrounds) >= minimum;
  if (isReadable(color)) return color;

  const [start] = toOklch(color);
  const candidates = [0, 1].flatMap((end) => {
    if (!isReadable(withLightness(color, end))) return [];
    let [unreadable, good] = [start, end];
    for (let step = 0; step < 12; step++) {
      const middle = (unreadable + good) / 2;
      if (isReadable(withLightness(color, middle))) good = middle;
      else unreadable = middle;
    }
    return [{ change: Math.abs(good - start), lightness: good }];
  });

  const [best] = candidates.sort((a, b) => a.change - b.change);
  return best ? withLightness(color, best.lightness) : blackOrWhite(backgrounds);
}
