// Draws the pages and looks for problems away from the page, so that typing never waits for it.
import { generate } from '../site/render.tsx';
import type { Picture } from '../site/lib/pictures.ts';
import { checkContent, type Issue } from '../schema/index.ts';
import { linesOf, type ShownText } from './model/blocks.ts';

export interface RenderRequest {
  id: number;
  /** For the pages, with hints where a new site is empty */
  shown: Record<string, string>;
  /** For the check. The copies of rewritten files are not part of the website. */
  texts: Record<string, string>;
  publicFiles: Record<string, number>;
  pictures: Record<string, Picture>;
  /** The page on display and its texts */
  page: string;
  onPage: Array<{ file: string; isPost: boolean }>;
}

export interface RenderResult {
  id: number;
  /** Pages that are different from those of the last time. Missing if they cannot be drawn. */
  changed?: Record<string, string>;
  /** Pages that are gone */
  removed: string[];
  issues: Issue[];
  page: string;
  onPage: ShownText[];
}

let last: Record<string, string> = {};

self.onmessage = ({ data }: MessageEvent<RenderRequest>) => {
  const { id, shown, texts, publicFiles, pictures, page, onPage } = data;
  const issues = checkContent(Object.fromEntries(Object.entries(texts).filter(([file]) => !file.endsWith('.bak'))), { publicFiles })
    // The empty list says this in a friendlier way
    .filter(({ code }) => code !== 'blog-empty');
  let pages: Record<string, string> | undefined;
  try {
    pages = generate(shown, { scripts: [], styles: [] }, { drafts: true, marks: true, pictures });
  } catch (error) {
    console.error(error);
  }
  // A long blog has many pages, and most of them stay as they are
  const changed = pages && Object.fromEntries(Object.entries(pages).filter(([path, html]) => last[path] !== html));
  const removed = pages ? Object.keys(last).filter((path) => !Object.hasOwn(pages, path)) : [];
  last = pages ?? last;
  self.postMessage({ id, changed, removed, issues, page, onPage: onPage.map(({ file, isPost }) => ({ file, ...linesOf(shown[file] ?? '', isPost) })) } satisfies RenderResult);
};
