import { paperAddresses, paperIds } from '../site/lib/paperAddress.ts';
import { papersIn, readBibtex, valuesOf } from './bibtex-reader.ts';
import type { Site } from './site.ts';

/** Addresses of the pages of single papers, so that links to them count as pages. */
export function paperPageAddresses({ files, translations, pages, read }: Pick<Site, 'files' | 'translations' | 'pages' | 'read'>): string[] {
  const sources = new Set<unknown>();

  return [...pages].flatMap(([address, { target }]) => {
    const file = `content/${target}.toml`;
    const page = Object.hasOwn(files, file) ? read(file)?.data : undefined;
    // If several lists show the same file, only the first one has the pages
    if (page?.type !== 'publication' || page.paper_pages !== true || sources.has(page.source)) return [];
    sources.add(page.source);

    return ['content', ...translations].map((folder) => `${folder}/${String(page.source)}`).filter((name) => Object.hasOwn(files, name)).flatMap((name) => {
      // Whether the owner edited a volume is not worth a wrong warning
      const papers = papersIn(readBibtex(files[name]).entries, () => true);
      const ids = paperIds(papers.map((paper) => paper.key || valuesOf(paper).id));
      return [...paperAddresses(ids).values()].map((last) => `${address}/${last}`);
    });
  });
}
