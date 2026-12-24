import { useEffect, useRef, useState } from 'react';
import type { RenderRequest, RenderResult } from '../render.worker.ts';
import type { ProjectFiles } from '../model/project.ts';
import { withHints } from '../model/hints.ts';
import type { Language } from '../model/site.ts';
import type { Picture } from '../../site/lib/pictures.ts';
import { usePictureSizes } from './usePictureSizes.ts';

/** Pages and problems of the current files. While the pages cannot be drawn, the last ones stay. */
export function useRender(files: ProjectFiles, languages: Language[]): Pick<RenderResult, 'pages' | 'issues'> & { failed: boolean } {
  const [result, setResult] = useState<RenderResult & { failed: boolean }>({ id: 0, issues: [], failed: false });
  const worker = useRef<{ ask: (files: ProjectFiles, languages: Language[], pictures: Record<string, Picture>) => void } | null>(null);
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
    thread.onmessage = ({ data }: MessageEvent<RenderResult>) => {
      isBusy = false;
      setResult((before) => ({ ...data, pages: data.pages ?? before.pages, failed: !data.pages }));
      send();
    };
    worker.current = {
      ask(current, names, pictures) {
        const publicFiles = Object.fromEntries(Object.entries(current.assets).map(([path, { size }]) => [path.slice('public/'.length), size]));
        // Only the latest state matters when typing is faster than drawing
        next = { texts: current.texts, shown: withHints(current, names), publicFiles, pictures };
        send();
      },
    };
    return () => thread.terminate();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => worker.current?.ask(files, languages, pictures), 60);
    return () => clearTimeout(timer);
  }, [files, languages, pictures]);

  return result;
}
