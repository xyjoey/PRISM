import { useEffect, useRef, useState } from 'react';
import type { Issue } from '../../schema/index.ts';
import type { RenderRequest, RenderResult } from '../render.worker.ts';
import type { ShownText } from '../model/blocks.ts';
import type { ProjectFiles } from '../model/project.ts';
import { withHints } from '../model/hints.ts';
import type { Language } from '../model/site.ts';
import { textsOn } from '../model/targets.ts';
import type { Picture } from '../../site/lib/pictures.ts';
import { usePictureSizes } from './usePictureSizes.ts';

interface Drawn {
  pages?: Record<string, string>;
  issues: Issue[];
  /** The texts of the page on display, with the lines of their paragraphs. Missing until they are read. */
  onPage?: ShownText[];
  failed: boolean;
}

/** Pages and problems of the current files. While the pages cannot be drawn, the last ones stay. */
export function useRender(files: ProjectFiles, languages: Language[], page: string, language: Language): Drawn {
  const [result, setResult] = useState<Drawn & { page?: string }>({ issues: [], failed: false });
  const worker = useRef<{ ask: (files: ProjectFiles, languages: Language[], pictures: Record<string, Picture>, view: Pick<RenderRequest, 'page' | 'onPage'>) => void } | null>(null);
  const pictures = usePictureSizes(files.assets);

  useEffect(() => {
    const thread = new Worker(new URL('../render.worker.ts', import.meta.url), { type: 'module' });
    let id = 0;
    let isBusy = false;
    let next: Omit<RenderRequest, 'id'> | null = null;
    const send = () => {
      if (isBusy || !next) return;
      isBusy = true;
      thread.postMessage({ id: ++id, ...next } satisfies RenderRequest);
      next = null;
    };
    thread.onmessage = ({ data: { changed, removed, issues, page: drawn, onPage } }: MessageEvent<RenderResult>) => {
      isBusy = false;
      setResult((before) => {
        const pages = changed ? { ...before.pages, ...changed } : before.pages;
        for (const path of removed) delete pages![path];
        return { pages, issues, page: drawn, onPage, failed: !changed };
      });
      send();
    };
    worker.current = {
      ask(current, names, pictures, view) {
        const publicFiles = Object.fromEntries(Object.entries(current.assets).map(([path, { size }]) => [path.slice('public/'.length), size]));
        // Only the latest state matters when typing is faster than drawing
        next = { texts: current.texts, shown: withHints(current, names), publicFiles, pictures, ...view };
        send();
      },
    };
    return () => thread.terminate();
  }, []);

  const address = `${language.folder}/${page}`;
  useEffect(() => {
    const timer = setTimeout(() => worker.current?.ask(files, languages, pictures, { page: address, onPage: textsOn(files, page, language) }), 60);
    return () => clearTimeout(timer);
  }, [files, languages, pictures, page, address, language]);

  return { ...result, onPage: result.page === address ? result.onPage : undefined };
}
