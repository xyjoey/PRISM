// Turns the sections of a page file into blocks that are ready to be drawn.
import type { BlockData, ItemData } from '@/types/blocks';
import type { BasePageConfig, ItemConfig, SectionConfig, SectionType } from '@/types/page';
import { resolveBadges } from './badges';
import { getMarkdownContent, getTomlContent } from './content';
import { readable, resolveLinks, toIcon, toImageAddress, toLinkAddress } from './links';
import { renderInline, renderMarkdown } from './markdown';
import { fromRoot } from './markdownHtml';
import { comesFrom, originAs, partOf, type HasOrigin } from './origin';
import { DEFAULT_PAPERS, papersAddress } from './pages';
import { orderPapers } from './paperList';
import { choosePapers, listOptionsOf, loadPapers } from './papers';
import { layoutOf, loadLatestPosts } from './posts';
import { explainMissing } from './sectionNotice';
import { tablesOf, textOf, textsOf } from './values';
import { warnOnce } from './warnOnce';

interface Place {
  /** Name of the page's file without .toml */
  page: string;
  locale?: string;
  /** Headings of the page's text get an address of their own. Not where several texts could have the same. */
  anchors?: boolean;
}

/** A file such as news.toml, or the file of a page with cards */
interface ItemsFile {
  items?: ItemConfig[];
  news?: ItemConfig[];
}

const DEFAULT_LIMIT = 5;

const countOf = (value: unknown) => (Number(value) >= 1 ? Math.floor(Number(value)) : undefined);
const isEmpty = (value: unknown) => value === undefined || (Array.isArray(value) && value.length === 0);

function toItem(origin: HasOrigin, { title, subtitle, date, place, content, image, icon, link, links, tags, badges, width }: ItemConfig, type: SectionType, locale?: string): ItemData {
  // Captions are lines, and so are most news. "2025. A good year" is no list there. Longer texts can have paragraphs, lists and tables.
  const isLine = (text: string) => type === 'gallery' || (type === 'list' && !text.trim().includes('\n'));
  const render = (text: string) => (isLine(text) ? renderInline(text) : renderMarkdown(text, { locale }));
  const picture = toImageAddress(image);
  const address = toLinkAddress(link);

  return {
    // Title and picture are what visitors click on, so a link needs one of them
    title: textOf(title) ?? (address && !picture ? readable(address) : undefined),
    subtitle: textOf(subtitle),
    date: textOf(date),
    place: textOf(place),
    content: textsOf(content).map(render)[0],
    image: picture,
    icon: toIcon(icon),
    link: address,
    links: resolveLinks(links, partOf(origin, 'links')),
    tags: textsOf(tags),
    badges: resolveBadges(badges, locale),
    ...((width === 'full' || width === 'half') && { width }),
    ...origin,
  };
}

const showsSomething = (item: ItemData) => Object.entries(item).some(([name, value]) => !['width', 'from'].includes(name) && (Array.isArray(value) ? value.length > 0 : value));

/** Finds the addresses in HTML of the owner. What data-src="x1" means only its script knows, and only a script fills in "${name}". */
const markAddresses = (html: string) =>
  html.replace(/([\s-])(src|href|poster)=(["'])([^"']*)\3/g, (text, before, name, quote, address) =>
    !address.startsWith('/') && (before === '-' || address.includes('{')) ? text : `${before}${name}=${quote}${fromRoot(address)}${quote}`);

/** Items stand in the section itself or in another file, such as news.toml or the file of a page with cards. */
function loadItems({ type, items, source, limit }: SectionConfig, { locale }: Place, origin: HasOrigin): ItemData[] {
  const file = isEmpty(items) && textOf(source) ? getTomlContent<ItemsFile>(source!, locale) : null;
  // The list of a translation can have the other name, and then it comes after that of the original
  const isNews = Object.keys(file ?? {}).findLast((name) => name === 'items' || name === 'news') === 'news';
  const list = !isEmpty(items) ? partOf(origin, 'items') : textOf(source) ? comesFrom(source!, isNews ? 'news' : 'items') : {};

  return tablesOf<ItemConfig>(!isEmpty(items) ? items : isNews ? file?.news : file?.items)
    .map((item, index) => toItem(partOf(list, index), item, type, locale))
    .filter(showsSomething)
    .slice(0, countOf(limit));
}

function loadBlock(section: SectionConfig, place: Place, origin: HasOrigin, isMain = false): BlockData | undefined {
  const { type, limit } = section;
  const source = textOf(section.source);

  switch (type) {
    case 'markdown': {
      const content = textOf(section.content) ?? (source && textOf(getMarkdownContent(source, place.locale)));
      return content ? { type, content: renderMarkdown(content, { locale: place.locale, anchors: isMain && place.anchors }), ...originAs('text', textOf(section.content) ? partOf(origin, 'content') : comesFrom(source!)) } : undefined;
    }
    case 'publications': {
      const view = section.view === 'full' ? 'full' : 'short';
      const file = source ?? DEFAULT_PAPERS;
      const papers = choosePapers(loadPapers(file, place.locale, place.page), section);
      const publications = orderPapers(papers, section.order)
        .slice(0, countOf(limit) ?? (view === 'short' ? DEFAULT_LIMIT : undefined));
      const more = view === 'short' ? papersAddress(file, place.page) : undefined;
      return publications.length > 0 ? { type, view, publications, options: listOptionsOf(section), more } : undefined;
    }
    case 'list':
    case 'timeline': {
      const items = loadItems(section, place, origin);
      return items.length > 0 ? { type, items } : undefined;
    }
    case 'cards':
    case 'gallery': {
      const items = loadItems(section, place, origin).filter(({ image }) => type === 'cards' || image);
      const columns = Math.min(countOf(section.columns) ?? (type === 'cards' ? 1 : 3), 3);
      return items.length > 0 ? { type, items, columns, imageFit: section.image_fit === 'contain' ? 'contain' : 'cover' } : undefined;
    }
    case 'posts': {
      const latest = loadLatestPosts({ page: source?.replace(/\.toml$/, ''), limit: countOf(limit), tag: textOf(section.tag), layout: layoutOf(section.layout), locale: place.locale });
      return latest?.posts.length ? { type, posts: latest.posts, layout: latest.layout, more: latest.href } : undefined;
    }
    case 'links': {
      const links = resolveLinks(section.links, partOf(origin, 'links'));
      return links.length > 0 ? { type, links } : undefined;
    }
    case 'embed': {
      const html = textOf(section.html) ?? (source && textOf(getMarkdownContent(source, place.locale)));
      return html ? { type, html: markAddresses(html) } : undefined;
    }
    case 'custom': {
      const component = textOf(section.component) ?? '';
      const missing = explainMissing(component, place.locale);
      if (missing) return missing.isShown ? { type: 'notice', text: missing.text } : undefined;

      const content = textOf(section.content) ?? (source?.endsWith('.md') ? textOf(getMarkdownContent(source, place.locale)) : undefined);
      return {
        type,
        component,
        // Pages carry it as JSON, so the component gets the same on the server and in browsers
        props: JSON.parse(JSON.stringify(section.props ?? {})),
        content: content ? renderMarkdown(content, { locale: place.locale }) : undefined,
        items: loadItems({ ...section, source: source?.endsWith('.md') ? undefined : source }, place, origin),
        links: resolveLinks(section.links, partOf(origin, 'links')),
      };
    }
    default:
      warnOnce(`${place.page}.toml: there is no kind of section called "${type}", so it is left out.`);
      return undefined;
  }
}

/** Pages of these types are a short way to write a page with one section. */
const mainSections: Record<string, SectionType> = { text: 'markdown', card: 'cards', publication: 'publications' };

export const isPageConfig = ({ type, sections }: BasePageConfig) => Object.hasOwn(mainSections, type ?? '') || sections !== undefined;

/** The blocks of a page, without those that have nothing to show. An id that is taken already is left out. */
export function loadBlocks(config: BasePageConfig, place: Place, taken: Set<string>): BlockData[] {
  const uniqueId = (value: unknown) => {
    const id = textOf(value);
    if (!id || taken.has(id)) return undefined;
    taken.add(id);
    return id;
  };

  const type = mainSections[config.type];
  const file = comesFrom(`${place.page}.toml`);
  const main = type && loadBlock({ view: 'full', ...config, type }, place, file, true);
  const sections = tablesOf<SectionConfig>(config.sections).flatMap((section, index) => {
    const origin = partOf(file, 'sections', index);
    const block = loadBlock(section, place, origin);
    return block ? [{ id: uniqueId(section.id), title: textOf(section.title), description: textsOf(section.description).map((text) => renderMarkdown(text, { locale: place.locale }))[0], ...(section.width === 'half' && { isHalf: true }), ...origin, ...block }] : [];
  });

  return main ? [main, ...sections] : sections;
}
