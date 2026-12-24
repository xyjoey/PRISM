import type { LinkData } from '@/types/blocks';
import type { IconData } from '@/types/icon';
import type { LinkConfig } from '@/types/page';
import { toFileOrWebsite, toLinkAddress as addressOf } from './address';
import { resolveIcon } from './icons';
import { partOf, type HasOrigin } from './origin';
import { tablesOf, textOf } from './values';
import { warnOnce } from './warnOnce';

export const toLinkAddress = (value: unknown) => addressOf(textOf(value) ?? '');

export function toImageAddress(value: unknown): string | undefined {
  const text = textOf(value)?.trim();
  // "@" is usual in the names of pictures, such as logo@2x.png
  return text && (toFileOrWebsite(text) ?? (text.includes('@') ? toFileOrWebsite(`/${text}`) : undefined));
}

export function toIcon(value: unknown): IconData | undefined {
  const name = textOf(value);
  return name ? resolveIcon(name) : undefined;
}

/** What people call an address: "example.com/me", "cv.pdf". */
export const readable = (url: string) => url.replace(/^(https?:\/\/(www\.)?|mailto:|tel:|\/|#)/i, '').replace(/\/$/, '');

export function resolveLinks(links: unknown, list: HasOrigin = {}): LinkData[] {
  return tablesOf<LinkConfig>(links).flatMap(({ label, url, icon }, index) => {
    const address = toLinkAddress(url);
    if (!address) {
      if (textOf(url)) warnOnce(`"${url}" is not a web address and not a file, so the link${label ? ` "${label}"` : ''} is left out.`);
      return [];
    }
    return [{ label: textOf(label) ?? readable(address), url: address, icon: toIcon(icon), ...partOf(list, index) }];
  });
}
