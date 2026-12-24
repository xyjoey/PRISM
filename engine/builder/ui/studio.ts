import { createContext, useContext, useLayoutEffect } from 'react';
import type { Issue, Locale } from '../../schema/index.ts';
import type { NameKind } from '../model/names.ts';
import type { Outcome } from '../model/outcome.ts';
import type { Asset, ProjectFiles } from '../model/project.ts';
import type { Language } from '../model/site.ts';
import type { Place } from '../model/places.ts';
import { translator, type Translate } from './words.ts';

/** What the editor shows. */
export type View =
  | { kind: 'profile' | 'pages' | 'look' | 'settings' | 'languages' | 'problems' }
  /** Co-authors, files, or tags and badges, with the one that was asked for */
  | { kind: 'people'; person?: string }
  | { kind: 'files'; file?: string }
  | { kind: 'names'; name?: { kind: NameKind; name: string } }
  /** A page by its file name. With `paper`, the form of the paper at this position in `bib` is open, or in the file of the language on display. */
  | { kind: 'page'; page: string; paper?: number; bib?: string }
  /** A menu entry that is no page, by its position in the menu */
  | { kind: 'link'; index: number };

export interface Studio {
  files: ProjectFiles;
  /** The files at this moment, for those who had to wait */
  latestFiles: () => ProjectFiles;
  languages: Language[];
  /** The language that is being edited and shown */
  language: Language;
  setLanguage: (code: string) => void;
  /** Language of the Builder itself */
  locale: Locale;
  t: Translate;
  view: View;
  show: (view: View) => void;
  /**
   * Changes the files. Returns false if the change was refused. Changes with the same `merge` are undone together.
   * Those of a field have its id there, so that the field can say why something was refused.
   */
  edit: (label: string, change: (files: ProjectFiles) => ProjectFiles, merge?: string) => boolean;
  /** Changes many things in one step. Those that cannot be changed safely are named afterwards, and otherwise `message` says what was done. */
  editMany: (label: string, change: (files: ProjectFiles) => Outcome, message?: string | (() => string)) => boolean;
  /** What is typed next can be undone by itself. */
  endStep: () => void;
  /** Why the text in a field is not part of the content yet, by the id of the field */
  refused: Record<string, string>;
  /** Says that the text in a field is what the content has. */
  accept: (id: string) => void;
  /** Counts Undo and Redo, to tell them from what another program has changed */
  round: number;
  /** Files that can be read but not changed */
  readOnly: string[];
  issues: Issue[];
  /** Not yet, while the website is drawn for the first time */
  isChecked: boolean;
  /** The place that the preview or the list of problems asked for */
  wanted?: Place;
  /** Opens the editor of a place and puts the cursor there. With `follows`, the preview and the language go there, too. */
  goTo: (place: Place, follows?: boolean) => void;
  /** Shows in the preview what is being edited. */
  reveal: (place: Place, isTyping?: boolean) => void;
  /** The preview can be out of the way while a post is open. */
  isPreviewHidden: boolean;
  togglePreview: () => void;
  /** Shows a page in the preview that has no place in the menu, such as a post. */
  preview: (page: string) => void;
  tell: (message: string) => void;
}

export const StudioContext = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = useContext(StudioContext);
  if (!studio) throw new Error('There is no StudioContext');
  return studio;
}

/** The name of a copy, in the language of its folder */
export const copyName = (title: string, folder: string) => translator(folder.startsWith('content_zh') ? 'zh' : folder === 'content' && /\p{Script=Han}/u.test(title) ? 'zh' : 'en')('copyOf', { what: title });

/** Names one thing, or says how many there are */
export const nameAll = (names: string[], t: Translate, word: 'papersMany' | 'postsCount' | 'pagesCount' | 'filesCount') => (names.length === 1 ? t('quoted', { what: names[0] }) : t(word, { count: names.length }));

/** Shows the top of what has just been opened, and not the place where the last list was scrolled to. */
export function useTop() {
  useLayoutEffect(() => {
    document.querySelector('.panel')!.scrollTop = 0;
  }, []);
}

/** Id of the element where a place is edited */
export const placeId = ({ file, path, paper, field }: Place) => [file, ...(path ?? []), ...(paper === undefined ? [] : [paper]), ...(field ? [field] : [])].join('/');

/** Address that shows a file of public/ on the Builder's own page */
const addresses = new WeakMap<Asset, string>();
export function assetAddress(asset: Asset | undefined): string | undefined {
  if (!asset?.blob) return asset?.url;
  if (!addresses.has(asset)) addresses.set(asset, URL.createObjectURL(asset.blob));
  return addresses.get(asset);
}
