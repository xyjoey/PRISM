// Only for loading data. A component that imports this file would send all icons to visitors.
import lucide from 'lucide-static/icon-nodes.json';
import type { IconData } from '@/types/icon';
import { toAddress } from './address';
import { brandIcons } from './brandIcons';
import oldNames from './oldIconNames.json';
import { warnOnce } from './warnOnce';

const IMAGE = /\.(svg|png|jpe?g|webp)$/i;
// Plain digits count as parts of emoji too, so ask for one character outside ASCII
const EMOJI = /^(?=.*[^ -~])[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u;

/** How many letters have to be changed, added or removed to turn one word into the other. */
function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);

  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }

  return previous[b.length];
}

/** A name that could be meant. Has at most a third of the letters different. */
function closestName(name: string): string | undefined {
  const closest = Object.keys(lucide).reduce((best, next) => (distance(name, next) < distance(name, best) ? next : best));
  return distance(name, closest) <= name.length / 3 ? closest : undefined;
}

/** Finds an icon by its Lucide name. Also takes an emoji or an image in public/. */
export function resolveIcon(value: string): IconData | undefined {
  const text = value.trim();
  if (!text) return undefined;

  if (IMAGE.test(text)) {
    const src = toAddress(/^(\/|https?:)/i.test(text) ? text : `/${text}`);
    if (src) return { type: 'image', src };
  }
  if (EMOJI.test(text)) return { type: 'emoji', text };

  const name = text.toLowerCase().replace(/[\s_]+/g, '-');
  if (Object.hasOwn(brandIcons, name)) return { type: 'svg', shapes: [['path', { d: brandIcons[name], fill: 'currentColor', stroke: 'none' }]] };
  // Lucide has renamed some icons, and both names are on the web
  const current = Object.hasOwn(oldNames, name) ? oldNames[name as keyof typeof oldNames] : name;
  if (Object.hasOwn(lucide, current)) return { type: 'svg', shapes: lucide[current] };

  const closest = closestName(name);
  warnOnce(
    `There is no icon called "${text}". ${closest ? `The closest name is "${closest}". ` : ''}` +
      'Please use a name from https://v0.lucide.dev/icons, an emoji, or an image (.svg, .png, .jpg or .webp) such as "/icons/poster.svg" for public/icons/poster.svg.',
  );
  return undefined;
}
