import type { z } from 'zod';
import { isTranslated, withOriginal } from '../site/lib/translation.ts';
import { checkBibtex } from './check-bibtex.ts';
import { checkFields } from './check-fields.ts';
import { closest } from './closest.ts';
import { fieldMeta, unwrap, walkFields, type Path } from './fields.ts';
import type { Place, Report } from './issue.ts';
import { aboutSchema, itemsSchema, newsSchema, pageSchemas, pageTypes, sectionTypes, unusedContent, type PageType, type SectionType } from './pages.ts';
import { HOME, listOf, textOf, type Site } from './site.ts';
import type { TomlFile } from './toml.ts';

/** A section reads its papers from this file, unless it names another one. */
const DEFAULT_PAPERS = 'publications.bib';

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
  const name = `${target}.toml`;
  const file = site.find(folder, name);
  if (!file) return;
  site.used.add(name);
  const toml = site.read(file);
  if (!toml) return;

  const original = `content/${name}`;
  const base = file !== original && Object.hasOwn(site.files, original) ? site.read(original) : undefined;
  if (!base) return checkPageFile(site, { folder, file, toml, address }, target);

  // A translation takes the fields that it leaves out from content/. Their mistakes are in that file.
  const report: Report = (code, place) => {
    const isInherited = place.file === file && place.path && !isTranslated(String(place.path[0]), toml.data[place.path[0]]);
    site.report(code, isInherited ? { ...place, file: original, line: base.lineOf(place.path!) } : place);
  };
  checkPageFile({ ...site, report }, { folder, file, toml: { ...toml, data: withOriginal(base.data, toml.data) }, address }, target);
}

function checkPageFile(site: Site, page: Page, target: string) {
  const { onePage, report } = site;
  const { file, toml, address } = page;
  const { type } = toml.data;
  const at = { file, path: ['type'], line: toml.lineOf(['type']) };
  const allowed = pageTypes.map((name) => `"${name}"`).join(', ');

  listOf(toml.data.sections).forEach((section, index) => checkSection(site, page, section, index));

  if ((target === HOME && (!onePage || type === undefined)) || (type === HOME && (target === HOME || 'sections' in toml.data))) {
    if (type !== undefined && type !== HOME) report('home-type', at);
    checkFields(aboutSchema, file, toml, report);
    checkLinks(site, file, toml, aboutSchema, address);
  } else if (type === undefined && 'sections' in toml.data && !('items' in toml.data || 'source' in toml.data)) {
    checkFields(pageSchemas.page, file, toml, report);
    checkLinks(site, file, toml, pageSchemas.page, address);
  } else if (pageTypes.includes(type as PageType)) {
    const schema = pageSchemas[type as PageType];
    checkFields(schema, file, toml, report);
    checkLinks(site, file, toml, schema, address);
    checkEntries(site, file, toml, toml.data.items, 'items');
    // The source of a blog is a folder. check-posts.ts looks into it.
    if ('source' in schema.shape && type !== 'blog') checkSource(site, page, ['source'], toml.data.source);
  } else if (type === undefined) {
    const example = 'items' in toml.data ? 'card' : String(toml.data.source).endsWith('.bib') ? 'publication' : 'text';
    report('page-type-missing', { file, line: 1, params: { example, allowed } });
  } else {
    report('page-type', { ...at, params: { value: textOf(type) ?? JSON.stringify(type), allowed } });
  }
}

/** An entry with nothing but a date is most likely not finished. */
function checkEntries({ report }: Site, file: string, toml: TomlFile, list: unknown, ...path: Path) {
  listOf(list).forEach((entry, index) => {
    const isEmpty = Object.entries(entry).every(([field, value]) => value === '' || ['date', 'place', 'width'].includes(field));
    if (isEmpty) report('entry-empty', { file, path: [...path, index], line: toml.lineOf([...path, index]) });
  });
}

const blockOf = (list: unknown) => unwrap((unwrap(list as z.ZodType) as z.ZodArray).element as z.ZodType) as z.ZodObject;
const sectionFields = blockOf(aboutSchema.shape.sections);
const itemFields = blockOf(sectionFields.shape.items);
/** Fields that give a section something to show. */
const contentFields = ['source', 'content', 'html', 'items', 'links'];

/** What the file in "source" has to be. Sections of other kinds show whatever is in it. */
const sourceEndings: Partial<Record<SectionType, string[]>> = {
  publications: ['.bib'], list: ['.toml'], cards: ['.toml'], timeline: ['.toml'], gallery: ['.toml'], custom: ['.md', '.toml'],
};

const isUsedBy = (type: string, field: z.core.$ZodType) => fieldMeta(field as z.ZodType)?.onlyFor?.includes(type) ?? true;

function checkSection(site: Site, page: Page, section: Record<string, unknown>, index: number) {
  const type = section.type as SectionType;
  if (!sectionTypes.includes(type)) {
    if (typeof section.source === 'string') site.used.add(section.source);
    return;
  }

  const place = (...path: Path) => ({ file: page.file, path: ['sections', index, ...path], line: page.toml.lineOf(['sections', index, ...path]) });
  const unusedIn = (values: object, { shape }: z.ZodObject) => Object.keys(values).filter((field) => Object.hasOwn(shape, field) && !isUsedBy(type, shape[field]));
  const reportUnused = (...path: Path) => site.report('section-field', { ...place(...path), params: { type } });

  for (const field of unusedIn(section, sectionFields)) reportUnused(field);
  if (isUsedBy(type, sectionFields.shape.items)) {
    const told = new Set<string>();
    listOf(section.items).forEach((item, position) => {
      if (type === 'gallery' && !item.image) return site.report('gallery-picture', place('items', position));
      for (const field of unusedIn(item, itemFields)) {
        // Once is enough for a field that every item has
        if (!told.has(field)) reportUnused('items', position, field);
        told.add(field);
      }
    });
    if (type !== 'gallery') checkEntries(site, page.file, page.toml, section.items, 'sections', index, 'items');
  }

  const source = section.source || (type === 'publications' ? DEFAULT_PAPERS : undefined);
  const ownFields = contentFields.filter((field) => isUsedBy(type, sectionFields.shape[field]));
  if (type === 'posts') {
    const hasBlog = [...site.pages.values()].some(({ target }) => Object.hasOwn(site.files, `content/${target}.toml`) && site.read(`content/${target}.toml`)?.data.type === 'blog');
    if (!hasBlog) site.report('section-no-blog', place('type'));
  } else if (type === 'custom') {
    checkComponent(site, section.component, place('component'), place('type'));
  } else if (!source && !ownFields.some((field) => section[field])) {
    site.report('section-empty', { ...place('type'), params: { fields: ownFields.map((field) => `“${field}”`).join(', ') } });
  }
  if (!ownFields.includes('source')) return;
  if (unusedContent(section) === 'source') site.report('source-unused', { ...place('source'), params: { value: String(source) } });

  const endings = sourceEndings[type];
  if (endings && typeof source === 'string' && site.find(page.folder, source) && !endings.some((ending) => source.endsWith(ending))) {
    site.used.add(source);
    site.report('source-kind', { ...place('source'), params: { type, value: source, allowed: endings.join(', ') } });
  } else {
    checkSource(site, page, ['sections', index, 'source'], source);
  }
}

function checkComponent({ components, report }: Site, value: unknown, at: Place, section: Place) {
  if (value === undefined || value === '') return report('missing-field', { ...at, line: at.line ?? section.line });
  if (typeof value !== 'string' || !components || components.includes(value)) return;

  // "Map.tsx" and "custom/sections/Map.tsx" are likely mistakes, because other fields want the name of a file
  const name = value.replace(/^.*\//, '').replace(/\.[jt]sx$/, '');
  const suggestion = closest(name, components);
  report(suggestion ? 'component-similar' : 'component-missing', { ...at, params: { value, name, ...(suggestion && { suggestion }) } });
}

/** Checks a file that a page or a section shows. */
function checkSource(site: Site, { folder, file, toml, address }: Page, path: Path, source: unknown) {
  const { files, find, read, references, report, used } = site;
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
    checkBibtex(site, found);
  } else if (found.endsWith('.toml')) {
    const list = read(found);
    if (!list) return;
    // The cards of another page can stand here too
    const isPage = pageTypes.includes(list.data.type as PageType);
    const schema = isPage ? pageSchemas[list.data.type as PageType] : 'items' in list.data ? itemsSchema : newsSchema;
    checkFields(schema, found, list, report);
    for (const name of ['items', 'news']) checkEntries(site, found, list, list.data[name], name);
    checkLinks(site, found, list, schema, address);
  } else if (!found.endsWith('.html')) {
    // The headings of a text page have addresses, unless all pages are one
    const anchors = path[0] === 'source' && address ? listOf(toml.data.sections).flatMap(({ id }) => textOf(id) ?? []) : undefined;
    references.checkMarkdown(files[found], address, { file: found }, anchors);
  }
}

/** Checks the links, the images and the Markdown texts inside a TOML file. */
export function checkLinks({ references }: Site, file: string, toml: TomlFile, schema: z.ZodType, address: string) {
  for (const { path, value, meta } of walkFields(schema, toml.data)) {
    if (typeof value !== 'string' || !value || meta?.movedTo) continue;

    const place = { file, path, line: toml.lineOf(path) };
    if (meta?.control === 'link') references.checkLink(value, place);
    else if (meta?.control === 'contact') references.checkContact(value, place);
    else if (meta?.control === 'image') references.checkImage(value, place);
    else if (meta?.control === 'markdown') references.checkMarkdown(value, address, place);
  }
}
