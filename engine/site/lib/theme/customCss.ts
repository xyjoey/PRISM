// The owner's own CSS, which comes after the engine's.
import { readFile } from '@/lib/files';
import { CUSTOM_CSS, type ThemeConfig } from './css.ts';

/** url(/photo.jpg) would leave out the folder that the site is in. */
const withRelativeUrls = (css: string) => css.replace(/(url\(\s*["']?|@import\s+["'])\/(?!\/)/gi, '$1./');

/** Colours below .dark have to be as strong as those of the theme below :root.dark. */
const withStrongDark = (css: string) => css.replace(/(^|[{},;/])(\s*)\.dark(?=\s*[{,])/g, '$1$2:root.dark');

export function loadCustomCss({ css }: ThemeConfig = {}): string | undefined {
  const text = readFile(`content/${css || CUSTOM_CSS}`);
  return text === undefined ? undefined : withStrongDark(withRelativeUrls(text));
}

/** Changes with the text, so that browsers do not show an older version. */
export function versionOf(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index++) hash = (hash * 33 + text.charCodeAt(index)) >>> 0;
  return hash.toString(36);
}
