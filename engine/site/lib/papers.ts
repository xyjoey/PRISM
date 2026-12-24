import type { PaperListOptions, PublicationPageConfig, SectionConfig } from '@/types/page';
import type { Publication } from '@/types/publication';
import { parseBibTeX } from './bibtexParser';
import { loadPeople } from './collaborators';
import { getBibtexContent, getTomlContent } from './content';
import { remember } from './files';
import { getPageSlugs, HOME } from './pages';
import { postsAboutPapers } from './posts';
import { loadMessages } from './text';
import { loadPaperButtons } from './paperButtons';
import { paperAddresses } from './paperAddress';
import { textsOf } from './values';

/** The pages that are a list of papers. */
export function getPaperPages(): Array<{ slug: string; config: PublicationPageConfig }> {
  return remember('paper pages', () =>
    getPageSlugs().flatMap((slug) => {
      const config = getTomlContent<PublicationPageConfig>(`${slug}.toml`, undefined, { optional: true });
      return config?.type === 'publication' ? [{ slug, config }] : [];
    }),
  );
}

/** What a page or a section says about the look of its list. */
export const listOptionsOf = ({ order, group_by, filters, numbering, previews, max_authors, short_venues }: PaperListOptions): PaperListOptions => ({
  order, group_by, filters: Array.isArray(filters) ? filters : undefined, numbering, previews, max_authors, short_venues,
});

/** Adds a button for each post of the blog that is about a paper. */
function withPosts(papers: Publication[], locale?: string): Publication[] {
  const posts = postsAboutPapers();
  const label = loadMessages(locale).blog.button;

  return papers.map((paper) => {
    const addresses = posts.get(paper.id);
    if (!addresses) return paper;
    const buttons = addresses.map((url, index) => ({ field: `post ${index}`, label: index > 0 ? `${label} ${index + 1}` : label, url }));
    return { ...paper, links: [...paper.links, ...buttons] };
  });
}

/**
 * The papers of a .bib file, the newest first. Buttons that one page defines work for all papers of the site, but each
 * page can have its own text and icon for them.
 */
export function loadPapers(source: string, locale?: string, page?: string): Publication[] {
  return remember(`papers ${JSON.stringify([source, locale, page])}`, () => {
    const others = [HOME, ...getPageSlugs()].filter((slug) => slug !== page);
    const papers = withPosts(parseBibTeX(getBibtexContent(source, locale), {
      source,
      buttons: loadPaperButtons(page ? [...others, page] : others, locale),
      people: loadPeople(locale),
      locale,
    }), locale);

    // If several lists show the same file, its papers still have one page each
    const home = getPaperPages().find(({ config }) => config.paper_pages === true && config.source === source);
    if (!home) return papers;
    const addresses = paperAddresses(papers.map(({ id }) => id));
    return papers.map((paper) => ({ ...paper, page: `/${home.slug}/${addresses.get(paper.id)}/` }));
  });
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
    (years.length === 0 || years.includes(String(paper.year))),
  );
}
