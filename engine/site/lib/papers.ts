import type { Publication } from '@/types/publication';
import type { SectionConfig } from '@/types/page';
import { parseBibTeX } from './bibtexParser';
import { getBibtexContent } from './content';
import { getPageSlugs, HOME } from './pages';
import { loadPaperButtons } from './paperButtons';
import { textsOf } from './values';

/** Buttons that one page defines work for all papers of the site, but each page can have its own text and icon for them. */
export function loadPapers(source: string, locale?: string, page?: string): Publication[] {
  const otherPages = [HOME, ...getPageSlugs()].filter((slug) => slug !== page);
  const buttons = loadPaperButtons(page ? [...otherPages, page] : otherPages, locale);

  return parseBibTeX(getBibtexContent(source, locale), buttons, locale);
}

const lowerCase = (values: unknown) => textsOf(values).map((value) => value.trim().toLowerCase());

/** The papers that a section asks for. Of each list, such as "types", one entry has to fit. */
export function choosePapers(papers: Publication[], section: SectionConfig): Publication[] {
  const keywords = lowerCase(section.keywords);
  const types = lowerCase(section.types);
  const years = lowerCase(section.years);

  return papers.filter((paper) =>
    (section.filter !== 'selected' || paper.selected) &&
    (keywords.length === 0 || lowerCase(paper.keywords).some((keyword) => keywords.includes(keyword))) &&
    (types.length === 0 || types.includes(paper.type)) &&
    (years.length === 0 || (!paper.undated && years.includes(String(paper.year)))),
  );
}
