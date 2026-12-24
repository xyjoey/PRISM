// Draws the pages and looks for problems away from the page, so that typing never waits for it.
import { generate } from '../site/render.tsx';
import type { Picture } from '../site/lib/pictures.ts';
import { checkContent, type Issue } from '../schema/index.ts';

export interface RenderRequest {
  id: number;
  /** For the pages, with hints where a new site is empty */
  shown: Record<string, string>;
  /** For the check. The copies of rewritten files are not part of the website. */
  texts: Record<string, string>;
  publicFiles: Record<string, number>;
  pictures: Record<string, Picture>;
}

export interface RenderResult {
  id: number;
  /** Missing if the pages cannot be drawn */
  pages?: Record<string, string>;
  issues: Issue[];
}

self.onmessage = ({ data }: MessageEvent<RenderRequest>) => {
  const { id, shown, texts, publicFiles, pictures } = data;
  const issues = checkContent(Object.fromEntries(Object.entries(texts).filter(([file]) => !file.endsWith('.bak'))), { publicFiles });
  let pages: Record<string, string> | undefined;
  try {
    pages = generate(shown, { scripts: [], styles: [] }, { drafts: true, pictures });
  } catch (error) {
    console.error(error);
  }
  self.postMessage({ id, pages, issues } satisfies RenderResult);
};
