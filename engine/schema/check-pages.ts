import type { z } from 'zod';
import { checkBibtex } from './check-bibtex.ts';
import { checkFields } from './check-fields.ts';
import { closest } from './closest.ts';
import { walkFields, type Path } from './fields.ts';
import { aboutSchema, newsSchema, pageSchemas, pageTypes, sectionTypes, type PageType, type SectionType } from './pages.ts';
import { HOME, listOf, textOf, type Site } from './site.ts';
import type { TomlFile } from './toml.ts';

/** The home page reads its papers from this file, whatever the section says. */
const HOME_PAPERS = 'publications.bib';

/** A page in one language. */
interface Page {
  folder: string;
  file: string;
  toml: TomlFile;
  /** Where it is shown, such as "cv", or "" for the home page. */
  address: string;
}

/** Checks the file of a page and the files that it shows. */
export function checkPage(site: Site, folder: string, target: string, address: string) {
  const { find, onePage, read, report, used } = site;
  const name = `${target}.toml`;
  const file = find(folder, name);
  if (!file) return;
  used.add(name);
  const toml = read(file);
  if (!toml) return;

  const page = { folder, file, toml, address };
  const { type } = toml.data;
  const at = { file, path: ['type'], line: toml.lineOf(['type']) };
  const allowed = pageTypes.map((name) => `"${name}"`).join(', ');

  if ((target === HOME && !onePage) || (onePage && (type === HOME || 'sections' in toml.data))) {
    if (type !== undefined && type !== HOME) report('home-type', at);
    checkFields(aboutSchema, file, toml, report);
    checkLinks(site, file, toml, aboutSchema, '');
    listOf(toml.data.sections).forEach((section, index) => checkSection(site, page, section, index));
  } else if (pageTypes.includes(type as PageType)) {
    const schema = pageSchemas[type as PageType];
    checkFields(schema, file, toml, report);
    checkLinks(site, file, toml, schema, address);
    if ('source' in schema.shape) checkSource(site, page, ['source'], toml.data.source);
  } else if (type === undefined) {
    report('page-type-missing', { file, line: 1, params: { allowed } });
  } else {
    report('page-type', { ...at, params: { value: textOf(type) ?? JSON.stringify(type), allowed } });
  }
}

function checkSection(site: Site, page: Page, { type, source }: Record<string, unknown>, index: number) {
  const { files, find, report, used } = site;
  const path = ['sections', index, 'source'];

  if (type === 'publications') {
    const papers = find(page.folder, HOME_PAPERS);
    const other = textOf(source)?.endsWith('.bib') ? textOf(source)! : Object.keys(files).find((name) => name.endsWith('.bib'));
    if (papers) checkSource(site, page, path, HOME_PAPERS);
    if (other && other !== HOME_PAPERS && (!papers || other === source)) report('home-papers', { file: page.file, path, line: page.toml.lineOf(path), params: { value: other } });
  } else if (sectionTypes.includes(type as SectionType)) {
    checkSource(site, page, path, source);
  } else if (typeof source === 'string') {
    used.add(source);
  }
}

/** Checks a file that a page or a section shows. */
function checkSource(site: Site, { folder, file, toml, address }: Page, path: Path, source: unknown) {
  const { buttons, files, find, read, references, report, used } = site;
  if (typeof source !== 'string' || !source) return;

  const found = find(folder, source);
  if (!found) {
    const extension = source.match(/\.\w+$/)?.[0] ?? '';
    const names = Object.keys(files).flatMap((name) => name.match(/^content\/(.+)$/)?.[1] ?? []);
    const suggestion = closest(source, names.filter((name) => name.endsWith(extension)));
    report(suggestion ? 'source-similar' : 'source-missing', { file, path, line: toml.lineOf(path), params: { value: source, ...(suggestion && { suggestion }) } });
    return;
  }

  used.add(source);
  if (found.endsWith('.bib')) {
    checkBibtex(found, files[found], buttons, references, report);
  } else if (found.endsWith('.toml')) {
    const news = read(found);
    if (!news) return;
    checkFields(newsSchema, found, news, report);
    checkLinks(site, found, news, newsSchema, address);
  } else {
    references.checkMarkdown(files[found], address, { file: found });
  }
}

/** Checks the links, the images and the Markdown texts inside a TOML file. */
export function checkLinks({ references }: Site, file: string, toml: TomlFile, schema: z.ZodType, address: string) {
  for (const { path, value, meta } of walkFields(schema, toml.data)) {
    if (typeof value !== 'string' || !value || meta?.movedTo) continue;

    const place = { file, path, line: toml.lineOf(path) };
    if (meta?.control === 'link') references.checkLink(value, place);
    else if (meta?.control === 'image') references.checkImage(value, place);
    else if (meta?.control === 'markdown') references.checkMarkdown(value, address, place);
  }
}
