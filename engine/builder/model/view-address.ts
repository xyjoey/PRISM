// What is open, as a part of the address, so that it is still open after a reload and the back button works.
import type { View } from '../ui/studio.ts';
import { follow } from './follow.ts';
import { bibFileOf, findPaper, followPaper, nameOfPaper, readPapers } from './papers.ts';
import { followPost } from './posts.ts';
import type { ProjectFiles } from './project.ts';
import { paperAddressesOf, postAddress } from './rename.ts';
import { HOME, languagesOf, menuIn, pagesOf, sameEntry, type Page } from './site.ts';

export interface Opened {
  view: View;
  /** The text of the open post */
  post?: string;
  /** Code of the language that is edited */
  language?: string;
}

const kinds = new Set<string>(['profile', 'pages', 'look', 'settings', 'languages', 'problems', 'people', 'files', 'names'] satisfies View['kind'][]);

function bibIn(files: ProjectFiles, page: string, code?: string): string {
  const languages = languagesOf(files);
  return bibFileOf(files, page, (languages.find((language) => language.code === code) ?? languages[0]).folder);
}

/** A paper stands there with its key, because its position changes when others come and go. */
function toPaper(files: ProjectFiles, page: string, paper: number | undefined, bib: string) {
  if (paper === undefined) return { page };
  const [key, place] = nameOfPaper(readPapers(files.texts[bib]), paper);
  return { page, paper: key, ...(place > 0 && { number: String(place + 1) }) };
}

const entriesOf = (files: ProjectFiles) => pagesOf(files, languagesOf(files)[0]);

/** A link stands there with where it leads to, and with its number if others lead there, too. */
function toLink(files: ProjectFiles, index: number) {
  const entries = entriesOf(files);
  const link = entries[index]?.link;
  const place = entries.slice(0, index).filter((other) => other.link === link).length;
  return { link, ...(place > 0 && { number: String(place + 1) }) };
}

export function toAddress(files: ProjectFiles, { view, post, language }: Opened): string {
  const parts: Record<string, string | undefined> = {
    ...(view.kind === 'page' ? toPaper(files, view.page, view.paper, view.bib ?? bibIn(files, view.page, language)) : view.kind === 'link' ? toLink(files, view.index) : { show: view.kind }),
    post,
    language,
  };
  return `#${new URLSearchParams(Object.entries(parts).filter((part): part is [string, string] => part[1] !== undefined)).toString().replaceAll('%2F', '/')}`;
}

const home: View = { kind: 'page', page: HOME };

/** What was open. In the place of a paper that is gone, it is the page with the others, and in that of a page or link, the home page. */
export function fromAddress(files: ProjectFiles, hash: string): Opened | undefined {
  const parts = new URLSearchParams(hash.slice(1));
  const [page, paper, link, show] = ['page', 'paper', 'link', 'show'].map((name) => parts.get(name));
  const others = { post: parts.get('post') ?? undefined, language: parts.get('language') ?? undefined };
  const number = Number(parts.get('number') ?? 1) - 1;
  const entries = entriesOf(files);
  if (link !== null) {
    const same = entries.filter((entry) => entry.link === link);
    const found = same[number] ?? same[0];
    return { view: found ? { kind: 'link', index: found.index } : home, ...others };
  }
  if (page) {
    if (entries.length > 0 && !entries.some((entry) => entry.link === undefined && entry.name === page)) return { view: home, language: others.language };
    const bib = bibIn(files, page, others.language);
    const found = paper === null ? undefined : findPaper(readPapers(files.texts[bib]), [paper, number]);
    return { view: { kind: 'page', page, ...(found && { paper: found.index, bib }) }, ...others };
  }
  return show && kinds.has(show) ? { view: { kind: show } as View, ...others } : undefined;
}

/** Where an entry of the menu stands after the files have changed */
export const followEntry = (before: ProjectFiles, after: ProjectFiles, index: number) =>
  follow(menuIn(before), menuIn(after), index, (a, b) => sameEntry(a, b) || (a.type === b.type && a.title === b.title));

/** The page after the files have changed, by its name. One that is gone leaves the home page, but a menu that cannot be read for a moment says nothing about it. */
function followPage(before: ProjectFiles, after: ProjectFiles, page: string): string {
  const [old, now] = [before, after].map(entriesOf);
  const isIt = ({ name, link }: Page) => link === undefined && name === page;
  const index = old.findIndex(isIt);
  if (index < 0 || now.length === 0 || now.some(isIt)) return page;
  const next = now[followEntry(before, after, index) ?? -1];
  return next && next.link === undefined ? next.name : HOME;
}

export interface OnDisplay {
  view: View;
  /** Name of the post that is open */
  post?: string;
  /** Address in the preview */
  shown: string;
}

/** What is open and shown after the files, or the language with this folder, have changed. The form and the preview go along when something gets another address. */
export function followOpened(before: ProjectFiles, after: ProjectFiles, { view, post, shown }: OnDisplay, folder: string): OnDisplay {
  if (view.kind === 'link') {
    const index = followEntry(before, after, view.index);
    if (index === undefined || entriesOf(after)[index].link === undefined) return { view: home, shown: HOME };
    return { view: index === view.index ? view : { kind: 'link', index }, post, shown };
  }
  if (view.kind !== 'page') return { view, post, shown };

  const page = followPage(before, after, view.page);
  const from = view.bib ?? bibFileOf(before, view.page, folder);
  const bib = bibFileOf(after, page, folder);
  const placeOf = (paper: number) =>
    from === bib ? followPaper(before.texts[bib], after.texts[bib], paper) : findPaper(readPapers(after.texts[bib]), nameOfPaper(readPapers(before.texts[from]), paper))?.index;
  const paper = view.paper === undefined ? undefined : placeOf(view.paper);
  const name = post && followPost(before, after, post);

  const goesAlong = () => shown === (post ? postAddress(before, post) : view.paper !== undefined && paperAddressesOf(before, view.page, from).get(view.paper));
  const address = () => (name ? postAddress(after, name) : paper !== undefined && paperAddressesOf(after, page, bib).get(paper)) || page;
  return {
    view: page === view.page && paper === view.paper && (paper === undefined || bib === view.bib) ? view : { kind: 'page', page, ...(paper !== undefined && { paper, bib }) },
    post: name,
    shown: shown === view.page ? page : shown.startsWith(`${view.page}/`) && goesAlong() ? address() : shown,
  };
}
