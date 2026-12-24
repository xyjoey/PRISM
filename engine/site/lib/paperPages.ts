import type { PaperPageData } from '@/components/publications/PaperPage';
import type { PublicationPageConfig } from '@/types/page';
import type { Publication } from '@/types/publication';
import { getConfig } from './config';
import { getPageConfig } from './content';
import { getI18n, languagesOf, originalOf } from './i18n/languages';
import type { SitePage } from './pageData';
import { pageName } from './pages';
import { venueOf } from './paperList';
import { getPaperPages, listOptionsOf, loadPapers } from './papers';

/** The address of a file of this site, if the owner says in config.toml where the site is. */
function fullAddress(address: string): string | undefined {
  if (/^https?:/i.test(address)) return address;
  const { url } = getConfig().site;
  return url ? `${/^https?:/.test(url) ? '' : 'https://'}${url.replace(/\/+$/, '')}${address}` : undefined;
}

/** Tags that Google Scholar reads. It only lists pages that show an abstract. */
function scholarTags(paper: Publication): Array<[string, string]> {
  if (!paper.abstract) return [];

  const { title, authors, areEditors, year, month, day, journal, conference, institution, type, volume, issue, pages, doi, links } = paper;
  // "12–34" and "12:1–12:20", but not several ranges
  const [, firstPage, lastPage] = pages?.match(/^([^\s,–-]+)(?:\s*[–-]\s*([^\s,–-]+))?$/) ?? [];
  const date = year ? [year, month, month && day].filter(Boolean).join('/') : undefined;
  const institutionTag = type === 'thesis' ? 'citation_dissertation_institution' : 'citation_technical_report_institution';
  const pdf = links.find(({ field }) => field === 'pdf')?.url;

  const tags: Array<[string, string | undefined]> = [
    ['citation_title', title],
    ...(areEditors ? [] : authors).map(({ name }): [string, string] => ['citation_author', name]),
    ['citation_publication_date', date],
    ['citation_journal_title', journal],
    ['citation_conference_title', journal ? undefined : conference],
    [institutionTag, journal || conference ? undefined : institution],
    ['citation_volume', volume],
    ['citation_issue', issue],
    ['citation_firstpage', firstPage],
    ['citation_lastpage', lastPage],
    ['citation_doi', doi],
    ['citation_pdf_url', pdf && fullAddress(pdf)],
  ];
  return tags.filter((tag): tag is [string, string] => Boolean(tag[1]));
}

/** A note such as "Invited" says less about a paper than its abstract. */
const describe = (paper: Publication): string =>
  (!paper.isNote && paper.description) || paper.abstract?.replaceAll('\n\n', ' ') || paper.description || [paper.authors.map(({ name }) => name).join(', '), venueOf(paper)].filter(Boolean).join('. ');

const shorten = (text: string) => (text.length > 200 ? `${text.slice(0, 200).replace(/\s+\S*$/, '')}…` : text);

/** One page for each paper on a list with `paper_pages = true`. */
export function loadPaperPages(locale: string): SitePage[] {
  // A paper can be missing in the list of one language
  const pages = new Map<string, { languages: string[]; versions: Record<string, PaperPageData> }>();

  for (const { slug, config } of getPaperPages()) {
    if (config.paper_pages !== true) continue;
    const listIn = (language: string) => ({ ...config, ...getPageConfig<PublicationPageConfig>(slug, language) });
    const languages = languagesOf((language) => [listIn(language).source]);

    for (const language of getI18n().locales) {
      const { source, ...options } = listIn(language);
      const list = { title: pageName(slug, language), href: `/${slug}`, hasKeywords: listOptionsOf(options).filters?.includes('keywords') ?? false };

      for (const paper of loadPapers(source, language, slug)) {
        if (!paper.page?.startsWith(`/${slug}/`)) continue;
        const page = pages.get(paper.page) ?? { languages: [], versions: {} };
        if (languages.includes(language)) page.languages.push(language);
        page.versions[language] = { paper, list };
        pages.set(paper.page, page);
      }
    }
  }

  return [...pages].map(([path, { languages, versions }]) => {
    const props = versions[locale] ?? versions[originalOf(languages)];
    const { paper } = props;
    return {
      path,
      view: 'paper',
      props,
      languages,
      meta: {
        title: `${paper.title} | ${getConfig(locale).site.title}`,
        description: shorten(describe(paper)) || undefined,
        headline: paper.title,
        tags: scholarTags(paper),
      },
    };
  });
}
