import type { ComponentProps } from 'react';
import type PaperPage from '@/components/publications/PaperPage';
import type { PublicationPageConfig } from '@/types/page';
import type { Publication } from '@/types/publication';
import { getConfig } from './config';
import { getPageConfig } from './content';
import { getRuntimeI18nConfig } from './i18n/config';
import { venueOf } from './paperList';
import { getPaperPages, loadPapers } from './papers';

export interface ExtraPage<View, Props> {
  /** Path from the site root, such as "/publications/li2024/" */
  path: string;
  view: View;
  props: Props;
  meta: {
    title: string;
    description?: string;
    /** What link previews show as the title */
    headline: string;
    /** More <meta> tags, as names and contents */
    tags: Array<[name: string, content: string]>;
  };
}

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

const shorten = (text: string) => (text.length > 200 ? `${text.slice(0, 200).replace(/\s+\S*$/, '')}…` : text);

/** One page for each paper on a list with `paper_pages = true`. */
export function loadPaperPages(): Array<ExtraPage<'paper', ComponentProps<typeof PaperPage>>> {
  const { site, i18n } = getConfig();
  const { enabled, locales, defaultLocale } = getRuntimeI18nConfig(i18n);
  const languages = [...new Set([defaultLocale, ...(enabled ? locales : [])])];
  const pages = new Map<string, Record<string, ComponentProps<typeof PaperPage>['dataByLocale'][string]>>();

  for (const { slug, config } of getPaperPages()) {
    if (config.paper_pages !== true) continue;
    for (const locale of languages) {
      const { title = '', source = config.source, filters } = getPageConfig<PublicationPageConfig>(slug, locale) ?? config;
      const list = { title: String(title), href: `/${slug}`, hasKeywords: (filters ?? []).includes('keywords') };

      for (const paper of loadPapers(source, locale, slug)) {
        if (paper.page?.startsWith(`/${slug}/`)) pages.set(paper.page, { ...pages.get(paper.page), [locale]: { paper, list } });
      }
    }
  }

  return [...pages].map(([path, dataByLocale]) => {
    const { paper } = dataByLocale[defaultLocale] ?? Object.values(dataByLocale)[0];
    return {
      path,
      view: 'paper',
      props: { dataByLocale, defaultLocale },
      meta: {
        title: `${paper.title} | ${site.title}`,
        description: shorten(paper.description || paper.abstract || [paper.authors.map(({ name }) => name).join(', '), venueOf(paper)].filter(Boolean).join('. ')) || undefined,
        headline: paper.title,
        tags: scholarTags(paper),
      },
    };
  });
}
