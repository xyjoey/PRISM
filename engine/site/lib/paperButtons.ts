import type { PublicationLink } from '@/types/publication';
import type { BasePageConfig } from '@/types/page';
import type { IconData } from '@/types/icon';
import { toAddress } from './address';
import { getTomlContent } from './content';
import type { LocaleMessages } from './i18n/messages';
import { resolveIcon } from './icons';
import { loadMessages } from './text';
import { warnOnce } from './warnOnce';

type ShortForm = (value: string) => string | undefined;

export interface PaperButton {
  field: string;
  label: string;
  icon?: IconData;
  /** Turns a value such as "10.1000/182" into an address. */
  shortForm?: ShortForm;
}

/** "10.1000/182", also if the field has the whole address. */
export const bareDoi = (value: string) => value.trim().replace(/^(https?:\/\/)?(dx\.)?doi\.org\/|^doi:\s*/i, '');

const fromDoi: ShortForm = (value) => {
  const doi = bareDoi(value);
  return /^[a-z][a-z\d+.-]*:/i.test(doi) ? undefined : `https://doi.org/${doi}`;
};

const ARXIV_ID = String.raw`(\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?/\d{7})(v\d+)?`;

const fromArxiv: ShortForm = (value) => {
  const [, id, version = ''] = value.match(new RegExp(`^(?:arxiv:\\s*)?${ARXIV_ID}(?:\\s*\\[.*\\])?$`, 'i')) ?? [];
  return id && `https://arxiv.org/abs/${id}${version}`;
};

/** The buttons that every site has, in the order in which papers show them. The labels are in messages.ts. */
const PRESETS: Array<{ field: keyof LocaleMessages['publications']['buttons']; shortForm?: ShortForm }> = [
  { field: 'pdf' },
  { field: 'doi', shortForm: fromDoi },
  { field: 'url' },
  { field: 'arxiv', shortForm: fromArxiv },
  { field: 'code' },
  { field: 'slides' },
  { field: 'video' },
];

// BibTeX fields that say something else about a paper
const TAKEN_FIELDS = new Set(
  `abstract address annote annotation archiveprefix author badges booktitle chapter collaboration crossref date day description edition editor
  eprint eprintclass eprinttype howpublished id institution isbn issn issue journal journaltitle key keywords langid
  language location month note number organization pages pdfurl preview primaryclass publisher school selected series
  shorttitle status subtitle title translator type urldate venue_short volume year`.split(/\s+/),
);

/**
 * All buttons that papers can have: the presets, and those from [[buttons]] in the files of the given pages.
 * Later pages can change the buttons of earlier ones. A translation only has to name what it changes.
 */
export function loadPaperButtons(pages: string[], locale?: string): PaperButton[] {
  const { buttons: labels } = loadMessages(locale).publications;
  const buttons = new Map<string, PaperButton>(PRESETS.map((preset) => [preset.field, { ...preset, label: labels[preset.field] }]));

  const read = (page: string, language?: string) =>
    [getTomlContent<BasePageConfig>(`${page}.toml`, language, { optional: true })?.buttons ?? []].flat();

  for (const page of pages) {
    const own = read(page, locale);
    // A translation that has none, with `false`, has none of the original either
    for (const { field: name = '', label, icon } of own.length > 0 ? [...read(page), ...own] : []) {
      const field = String(name).trim().toLowerCase();
      if (TAKEN_FIELDS.has(field)) {
        warnOnce(`${page}.toml: "${name}" already means something else in a .bib file, so it cannot be a button. Please choose another name for the field.`);
        continue;
      }
      if (!/^[^\s{}(),=/\\"#%]+$/.test(field)) {
        warnOnce(`${page}.toml: the field of a button has to be one word, such as "poster". It says "${name}".`);
        continue;
      }

      buttons.set(field, {
        ...(buttons.get(field) ?? { field, label: field[0].toUpperCase() + field.slice(1) }),
        ...(label && { label: String(label) }),
        ...(icon !== undefined && { icon: icon ? resolveIcon(String(icon)) : undefined }),
      });
    }
  }

  return [...buttons.values()];
}

/** The fields that only PRISM understands. The others tell every reader of the BibTeX where to find the paper. */
export const ownFields = (buttons: PaperButton[]) =>
  buttons.map(({ field }) => field).filter((field) => !['doi', 'url', 'arxiv'].includes(field));

// Undoes LaTeX in addresses, such as "\url{https://example.com/a\_b}"
const withoutLatex = (value: string) => value.replace(/\\url(?=\{)|\\(?=[_%&#$~{}])|[{}]/g, '').trim();

// Some reference managers write several addresses into one field
const firstAddress = (value: string) => value.replace(/^(https?:\S+?)[\s,;]+https?:\/\/[^]*$/i, '$1');

const readable = (url: string) => url.toLowerCase().replace(/%([2-7][\da-f])/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
const withoutScheme = (url: string) => url.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[/#]+$/, '');
const arxivId = (url: string) => readable(url).match(new RegExp(`\\barxiv\\.(?:org/\\w+/)?${ARXIV_ID}`))?.[1];

/** Whether an address leads to the paper with the DOI. A longer number, such as 10.1145/33 for 10.1145/3, is another paper. */
function containsDoi(url: string, doiUrl: string): boolean {
  const doi = readable(doiUrl).match(/\b10\.\d{4,9}\/[^?#]+?(?=(\.pdf)?\/?([?#]|$))/)?.[0];
  const rest = doi && readable(url).split(doi)[1];
  return rest !== undefined && /^(v\d|[^\w.-]|\.(?!\d)|$)/.test(rest);
}

/** Whether the url of a paper repeats another one of its buttons. */
function saysTheSame(url: string, { field, url: other }: PublicationLink): boolean {
  if (withoutScheme(url) === withoutScheme(other)) return true;
  if (field === 'pdf') return false;

  const id = arxivId(url);
  return (id !== undefined && id === arxivId(other)) || containsDoi(url, other);
}

/** The buttons of one paper. Expects its BibTeX fields with lower-case names. */
export function getPaperLinks(paper: string, fields: Record<string, string>, buttons: PaperButton[]): PublicationLink[] {
  const isArxiv = [fields.archiveprefix, fields.eprinttype].some((archive) => /^\W*arxiv\W*$/i.test(archive ?? ''));
  const values = new Map(Object.entries({
    ...fields,
    pdf: fields.pdf || fields.pdfurl,
    arxiv: fields.arxiv || (isArxiv ? fields.eprint : ''),
  }));

  const links = buttons.flatMap(({ field, label, icon, shortForm }) => {
    const text = withoutLatex(values.get(field) || '');
    if (!text) return [];
    // A long address can go on in the next line
    const value = firstAddress(text).replace(/\s*\n\s*/g, '');

    const url = shortForm?.(value) ?? toAddress(value, field);
    if (!url) {
      warnOnce(`Paper "${paper}": ${field} = {${value}} is neither a web address nor the name of a file, so the paper has no button for it.`);
      return [];
    }
    return [{ field, label, url, ...(icon && { icon }) }];
  });

  const papers = links.filter(({ field }) => ['pdf', 'doi', 'arxiv'].includes(field));
  return links.filter(({ field, url }) => field !== 'url' || !papers.some((paper) => saysTheSame(url, paper)));
}
