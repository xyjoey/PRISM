import { createContext, useContext } from 'react';
import type { Issue, Locale } from '../../schema/index.ts';
import type { Asset, ProjectFiles } from '../model/project.ts';
import type { Language } from '../model/site.ts';
import type { Place } from '../model/targets.ts';
import type { Translate } from './words.ts';

/** What the editor shows. */
export type View =
  | { kind: 'profile' | 'people' | 'files' | 'look' | 'settings' | 'languages' | 'problems' }
  /** A page by its file name. With `paper`, the form of that paper is open. */
  | { kind: 'page'; page: string; paper?: number }
  /** A menu entry that is no page */
  | { kind: 'link'; index: number };

export interface Studio {
  files: ProjectFiles;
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
  /** Why the text in a field is not part of the content yet, by the id of the field */
  refused: Record<string, string>;
  /** Counts how often such texts were given up */
  round: number;
  /** Files that can be read but not changed */
  readOnly: string[];
  issues: Issue[];
  /** The place that the preview or the list of problems asked for */
  wanted?: Place;
  /** Opens the editor of a place and puts the cursor there. */
  goTo: (place: Place) => void;
  /** Shows in the preview what is being edited. */
  reveal: (place: Place) => void;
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

/** Id of the element where a place is edited */
export const placeId = ({ file, path, paper, field }: Place) => [file, ...(path ?? []), ...(paper === undefined ? [] : [paper]), ...(field ? [field] : [])].join('/');

/** Address that shows a file of public/ on the Builder's own page */
const addresses = new WeakMap<Asset, string>();
export function assetAddress(asset: Asset | undefined): string | undefined {
  if (!asset?.blob) return asset?.url;
  if (!addresses.has(asset)) addresses.set(asset, URL.createObjectURL(asset.blob));
  return addresses.get(asset);
}
