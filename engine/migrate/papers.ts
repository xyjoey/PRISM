// Buttons, badges and names in the .bib files that the owner's own code showed.
import { editBibtex, scanBibtex, type BibChange, type BibEntry } from '../edit/index.ts';
import { entrySchema, linkFields } from '../schema/bibtex.ts';
import { CONFIG, isTable, isTableList, isText, listIn, tableIn, words, type Migration, type TomlData } from './migration.ts';

const PARSER = 'src/lib/bibtexParser.ts';
const PAPER_CODE = /^src\/(lib\/bibtex\w*\.ts|types\/publication\.ts|components\/(publications|home)\/|app\/)/;

const LABELS: Record<string, { label: string; icon?: string }> = {
  paper: { label: 'Paper', icon: 'link' }, poster: { label: 'Poster', icon: 'image' }, website: { label: 'Website', icon: 'globe' }, homepage: { label: 'Website', icon: 'globe' },
  project: { label: 'Project', icon: 'globe' }, page: { label: 'Project page', icon: 'globe' }, youtube: { label: 'Video', icon: 'youtube' }, bilibili: { label: 'Video', icon: 'bilibili' },
  blog: { label: 'Blog', icon: 'newspaper' }, demo: { label: 'Demo', icon: 'play' }, dataset: { label: 'Dataset', icon: 'database' }, data: { label: 'Data', icon: 'database' },
  github: { label: 'Code', icon: 'github' }, huggingface: { label: 'Hugging Face', icon: 'hugging-face' }, html: { label: 'HTML' }, openreview: { label: 'OpenReview' }, supp: { label: 'Supplement' },
};
/** Other names of buttons that PRISM 2 has already */
const SAME: Record<string, string> = { pdflink: 'pdf', pdf_url: 'pdf', pdf_link: 'pdf', slide: 'slides', ppt: 'slides', arxivid: 'arxiv', arxiv_url: 'arxiv', code_url: 'code', codeurl: 'code', video_url: 'video', pubstate: 'status', pubstatus: 'status', pub_status: 'status' };
const SHORT_VENUES = /^(abbr|abbreviation|short_?(name|venue|title)|venue_?abbr|conf_?short|journal_?abbr)$/i;
const BADGES = /^(?!.*(edition|year))(ccf\w*|award\w*|honou?rs?|highlight|badge|tag|rank\w*|jcr\w*|sci\w*|cas\w*|quartile|ajg\w*|security\w*|tier|impact_?factor|if|oral|spotlight|index\w*|venue_tag|presentation|highly_?cited)$/i;
const ORDER = /order|sort|priority|weight/i;

const nameOf = (value: string) => value.replace(/[{}]/g, '').trim();
const isAddress = (value: string) => /^(https?:\/\/|\/|[\w./%() -]+\.(pdf|pptx?|key|mp4|html?|zip|png|jpe?g)$)/i.test(value);

function badgeText(field: string, value: string): string {
  if (/^ccf/i.test(field) && /^[abc]$/i.test(value)) return `CCF-${value.toUpperCase()}`;
  if (/^(true|yes|1)$/i.test(value)) return words(field);
  if (/^jcr/i.test(field) && /^q?\d$/i.test(value)) return `JCR Q${value.replace(/\D/g, '')}`;
  if (/^(impact_?factor|if|sciif)$/i.test(field)) return `IF ${value}`;
  // A number or a single letter needs the name of its ranking
  if (/^([\d.]+\*?|[A-Z]\d?)$/i.test(value)) return `${field.toUpperCase().replaceAll('_', ' ')} ${value}`;
  return value;
}

/** Finds a file of public/ that a paper names without its folder. */
function findFile(site: Migration, field: string, value: string): string | undefined {
  const name = nameOf(value);
  if (/^(https?:|\/|#)/i.test(name) || !/\.\w{2,5}$/.test(name)) return undefined;
  if (Object.hasOwn(site.publicFiles, `${field}/${name}`)) return undefined;
  const found = Object.keys(site.publicFiles).filter((path) => path === name || path.endsWith(`/${name}`));
  return found.length === 1 ? `/${found[0]}` : undefined;
}

export function movePapers(site: Migration) {
  const code = [...site.changed.keys()].filter((path) => PAPER_CODE.test(path)).map((path) => site.old[path]).join('\n');
  const reads = (field: string) => new RegExp(`(tags|entryTags|pub|publication|entry|paper|fields)\\??\\.${field}\\b|\\[['"]${field}['"]\\]`, 'i').test(code);
  const bibs = Object.keys(site.files).filter((file) => file.endsWith('.bib'));
  const buttons = new Map<string, { label: string; icon?: string }>();
  const nowShown = new Set<string>();
  let hasShortVenues = false;

  for (const file of bibs) {
    const { entries } = scanBibtex(site.files[file]);
    const place = (field: string) => ({ file, line: site.lineOf(file, new RegExp(`^\\s*,?\\s*${field}\\s*=`, 'i')) });
    const fields = [...new Set(entries.flatMap((entry) => entry.fields.map(({ name }) => name.toLowerCase())))];
    const valueOf = (entry: BibEntry, field: string) => nameOf(entry.fields.find(({ name }) => name.toLowerCase() === field)?.text ?? '');
    const changes: BibChange[] = [];
    // PRISM 2 reads the venue from the standard fields of BibTeX
    const venues = entries.flatMap((entry, index) => (valueOf(entry, 'venue') && !['journal', 'booktitle'].some((name) => valueOf(entry, name)) ? [index] : []));
    for (const entry of venues) changes.push({ action: 'setField', entry, field: 'booktitle', value: valueOf(entries[entry], 'venue') });
    if (venues.length > 0) site.note('paper-field', place('venue'), { field: 'venue', name: 'booktitle' });
    const badges = new Map<number, string[]>();

    for (const field of fields) {
      const values = entries.map((entry) => valueOf(entry, field));
      const used = values.filter(Boolean);
      const isLink = used.length > 0 && used.every(isAddress);

      if (isLink || (linkFields as readonly string[]).includes(field)) {
        entries.forEach((_, entry) => {
          const path = values[entry] && findFile(site, SAME[field] ?? field, values[entry]);
          if (path) changes.push({ action: 'setField', entry, field, value: path });
        });
      }
      if ((linkFields as readonly string[]).includes(field)) {
        if (!['doi', 'code'].includes(field) && used.length > 0 && !reads(field)) nowShown.add(field);
        continue;
      }
      if (Object.hasOwn(entrySchema.shape, field) || used.length === 0 || !reads(field) || (field === 'venue' && venues.length > 0)) continue;

      if ((isLink || ['arxiv', 'status'].includes(SAME[field])) && SAME[field] && !fields.includes(SAME[field])) {
        entries.forEach((_, entry) => values[entry] && changes.push({ action: 'setField', entry, field: SAME[field], value: findFile(site, SAME[field], values[entry]) ?? (values[entry] === 'inpress' ? 'In press' : values[entry]) }));
        site.note('paper-field', place(field), { field, name: SAME[field] });
      } else if (isLink) {
        buttons.set(field, LABELS[field.replace(/_?(url|link)$/, '')] ?? { label: words(field.replace(/_?(url|link)$/, '')) || 'Link' });
        site.note('paper-button', place(field), { field });
      } else if (SHORT_VENUES.test(field)) {
        entries.forEach((entry, index) => values[index] && !valueOf(entry, 'venue_short') && changes.push({ action: 'setField', entry: index, field: 'venue_short', value: values[index] }));
        hasShortVenues = true;
        site.note('paper-venue', place(field), { field });
      } else if (BADGES.test(field) && used.every((value) => value.length <= 60)) {
        entries.forEach((_, index) => {
          if (values[index] && !/^(false|no|0)$/i.test(values[index])) badges.set(index, [...(badges.get(index) ?? []), badgeText(field, values[index]).replaceAll(',', '')]);
        });
        site.note('paper-badge', place(field), { field });
      } else site.note(ORDER.test(field) ? 'paper-order' : 'paper-unknown', place(field), { field });
    }

    for (const [entry, names] of badges) {
      const before = valueOf(entries[entry], 'badges');
      changes.push({ action: 'setField', entry, field: 'badges', value: [before, ...names].filter(Boolean).join(', ') });
    }
    if (changes.length === 0) continue;
    // One entry that cannot be edited should not keep the others from being changed
    for (const change of changes) {
      const result = editBibtex(site.files[file], change);
      if (result.ok) site.files[file] = result.text;
      else site.note('paper-edit', { file, line: undefined }, { entry: entries[(change as { entry: number }).entry]?.key ?? '', reason: result.reason });
    }
  }

  reportKeys(site, bibs);
  const page = papersPage(site);
  if (buttons.size > 0) {
    site.change(page, (data) => {
      const own = listIn(data, 'buttons');
      for (const [field, button] of buttons) if (!own.some((other) => other.field === field)) own.push({ field, ...button });
    });
  }
  if (hasShortVenues) site.change(page, (data) => Object.assign(data, { short_venues: true }));
  if (nowShown.size > 0) site.note('paper-now', { file: bibs[0] }, { fields: [...nowShown].join(', ') });
  moveNames(site);
  site.explain('src/types/publication.ts');
  site.explain(PARSER, ({ text }) => /tags\.|entryTags|reconstructBibTeX|^\*|^\/\//.test(text));
}

/** Lists of papers by their keys, such as ids = ["lovelace1843"], which only the owner's own code understood. */
function reportKeys(site: Migration, bibs: string[]) {
  const keys = new Set(bibs.flatMap((file) => scanBibtex(site.files[file]).entries.map(({ key }) => key)));
  const find = (value: unknown, path: string[]): string | undefined => {
    if (Array.isArray(value)) return value.length > 0 && value.every((key) => keys.has(key)) ? path.join('.') : value.flatMap((item) => find(item, path) ?? [])[0];
    return isTable(value) ? Object.entries(value).flatMap(([name, inner]) => find(inner, [...path, name]) ?? [])[0] : undefined;
  };
  for (const file of site.tomlFiles) {
    const field = find(site.read(file), []);
    if (field) site.note('paper-keys', { file, line: site.lineOf(file, new RegExp(`^\\s*${field.split('.').at(-1)}\\s*=`)) }, { field });
  }
}

/** The page with all papers, or the home page if there is none. */
function papersPage(site: Migration): string {
  const menu = site.read(CONFIG)?.navigation;
  const targets = isTableList(menu) ? menu.map(({ target }) => `content/${String(target)}.toml`) : [];
  return targets.find((file) => site.read(file)?.type === 'publication') ?? 'content/publications.toml';
}

/** Names of the owner and homepages of co-authors that are written in the code. */
function moveNames(site: Migration) {
  const people = new Map<string, string>();
  const names = new Set<string>();
  let place: { file: string; line: number } | undefined;

  for (const [path, lines] of site.changed) {
    if (!/bibtex|publication|author|people|collaborator|HomePage/i.test(path)) continue;
    for (const { number, text } of lines) {
      const [, name, address] = text.match(/^\{?\s*(?:name:\s*)?['"`]([^'"`]{3,40})['"`]\s*(?::|,\s*(?:url|href|link|homepage|website):)\s*['"`](https?:\/\/[^'"`]+)['"`]/) ?? [];
      if (name) people.set(name, address);
      else if (/name|author|highlight|includes\(/i.test(text) && !/className=|\bimport\b|messages\./.test(text)) {
        for (const [, found] of text.matchAll(/['"`]([\p{L}.'’-]+(?: [\p{L}.'’-]+)+|\p{Script=Han}{2,4})['"`]/gu)) if (/^\p{Lu}|^\p{Script=Han}|^\p{Ll}+ \p{Ll}+$/u.test(found)) names.add(found);
      }
      if (name || names.size > 0) place ??= { file: path, line: number };
      if (name) site.explain(path, (line) => line.number === number);
    }
  }
  if (people.size > 0) {
    site.change('content/collaborators.toml', (data) => listIn(data, 'people').push(...[...people].map(([name, homepage]) => ({ name, homepage }))));
    site.note('people', place, { count: people.size });
  }
  const config = site.read(CONFIG);
  const own = String((config?.author as TomlData | undefined)?.name ?? '').toLowerCase();
  const parts = own.split(/\s+/);
  // Other names in the code, such as "First Author", are none of the owner
  const aliases = [...names].filter((name) => isText(own) && name.toLowerCase() !== own && parts.some((part) => part.length > 1 && name.toLowerCase().split(/[\s.-]+/).includes(part)));
  if (aliases.length === 0) return;
  site.change(CONFIG, (data) => {
    const author = tableIn(data, 'author');
    author.aliases = [...new Set([...[author.aliases ?? []].flat(), ...aliases])];
  });
  site.note('names-in-code', place, { names: aliases.join(', ') });
}
