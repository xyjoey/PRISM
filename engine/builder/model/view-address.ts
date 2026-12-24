// What is open, as a part of the address, so that it is still open after a reload and the back button works.
import type { View } from '../ui/studio.ts';

export interface Opened {
  view: View;
  /** The text of the open post */
  post?: string;
  /** Code of the language that is edited */
  language?: string;
}

const kinds = new Set<string>(['profile', 'pages', 'look', 'settings', 'languages', 'problems', 'people', 'files', 'names'] satisfies View['kind'][]);

export function toAddress({ view, post, language }: Opened): string {
  const parts: Record<string, string | undefined> = {
    ...(view.kind === 'page' ? { page: view.page, paper: view.paper?.toString() } : view.kind === 'link' ? { link: String(view.index) } : { show: view.kind }),
    post,
    language,
  };
  return `#${new URLSearchParams(Object.entries(parts).filter((part): part is [string, string] => part[1] !== undefined)).toString().replaceAll('%2F', '/')}`;
}

export function fromAddress(hash: string): Opened | undefined {
  const parts = new URLSearchParams(hash.slice(1));
  const [page, paper, link, show] = ['page', 'paper', 'link', 'show'].map((name) => parts.get(name));
  const others = { post: parts.get('post') ?? undefined, language: parts.get('language') ?? undefined };
  if (page) return { view: { kind: 'page', page, ...(paper && { paper: Number(paper) }) }, ...others };
  if (link) return { view: { kind: 'link', index: Number(link) }, ...others };
  return show && kinds.has(show) ? { view: { kind: show } as View, ...others } : undefined;
}
