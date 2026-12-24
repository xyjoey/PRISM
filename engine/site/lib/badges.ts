import type { Badge, BadgeConfig } from '@/types/badge';
import { splitOutsideBraces } from '../../schema/bibtex-names.ts';
import { parseBibTeXInline } from './bibtexInline';
import { getConfig } from './config';
import { normalizeLocale, readToml } from './content';
import { remember } from './files';
import { isBlank, withOriginal } from './translation';
import { warnOnce } from './warnOnce';

/** config.toml or the file of a page */
interface BadgesFile {
  badges?: BadgeConfig[] | false;
}

const DEFAULT_COLOR = 'var(--accent)';

/** A CSS colour: a name, a number such as #0a7, or a function such as rgb(). Nothing else may get into the style of a page. */
const COLOR = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|[a-z]+|(rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([\d\s.,%/a-z-]*\))$/i;

/** The first one that somebody has filled in */
const filledIn = (...values: unknown[]) => values.find((value) => !isBlank(value));

const keyOf = (name: unknown) => String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** The [[badges]] of config.toml and of all pages. A translation only has to name what it changes. With `false`, it has none of that file. */
function loadDefinitions(locale?: string): Map<string, BadgeConfig> {
  return remember(`badges ${locale}`, () => {
    const files = ['config.toml', ...getConfig().navigation.filter(({ type }) => type === 'page').map(({ target }) => `${target}.toml`)];
    const definitions = new Map<string, BadgeConfig>();
    const read = (folder: string) => files.map((file) => readToml<BadgesFile>(`${folder}/${file}`)?.badges);
    const own = locale ? read(`content_${normalizeLocale(locale)}`) : [];
    const original = read('content').filter((_, index) => own[index] !== false);
    for (const badge of [...original, ...own].flatMap((badges) => badges || [])) definitions.set(keyOf(badge.name), withOriginal(definitions.get(keyOf(badge.name)) ?? {}, badge) as BadgeConfig);
    return definitions;
  });
}

function checkedColor(color: unknown, label: string): string {
  if (color === undefined) return DEFAULT_COLOR;

  const text = String(color).trim();
  if (COLOR.test(text)) return text;
  warnOnce(`The badge "${label}" has the colour "${text}", which is none. Please write a name such as "green" or a number such as "#0a7d4f".`);
  return DEFAULT_COLOR;
}

/**
 * The badges of a paper, card, project or post, ready to be drawn. Takes names in one text ("Best Paper, CCF-A") or in a
 * list, and also { label, color }. A name without a definition in [[badges]] shows as it is, in the default colour.
 */
export function resolveBadges(value: unknown, locale?: string): Badge[] {
  const items = typeof value === 'string' ? splitOutsideBraces(value, /[,;，；]/) : [value ?? []].flat();
  if (items.length === 0) return [];

  const definitions = loadDefinitions(locale);
  const badges = items.map((item) => {
    const own: Partial<BadgeConfig> = typeof item === 'object' && item !== null ? item : { name: String(item) };
    const name = parseBibTeXInline(String(own.name ?? own.label ?? '')).plainText;
    const defined = definitions.get(keyOf(name));
    return { label: String(filledIn(own.label, defined?.label, name) ?? '').trim(), color: checkedColor(filledIn(own.color, defined?.color), name) };
  });
  return badges.filter(({ label }) => label);
}
