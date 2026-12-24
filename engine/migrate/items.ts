// Entries that people described with field names of their own, such as a job with a company and a role.
import { isTable, isTableList, isText, words, type Migration, type TomlData } from './migration.ts';

const EVENTS = /experience|education|timeline|career|work|employ|position|histor|academic|internship|service|teaching/i;
const LINES = /feed|news|update|list|award|honou?r|talk|activit/i;

/** Names that people gave to the fields of their items. The first one that an item has is used. */
const NAMES: Record<string, string[]> = {
  title: ['name', 'institution', 'school', 'university', 'company', 'organization', 'organisation', 'heading', 'project', 'course', 'question', 'text'],
  subtitle: ['role', 'position', 'degree', 'affiliation', 'organization', 'organisation', 'institution', 'school', 'company', 'department', 'authors', 'venue', 'event', 'conference', 'major', 'tagline', 'category'],
  date: ['period', 'year', 'time', 'duration', 'dates', 'years', 'term', 'semester'],
  place: ['location', 'city', 'country', 'where'],
  content: ['description', 'summary', 'details', 'desc', 'body', 'abstract', 'answer', 'highlights', 'points', 'bullets', 'bio', 'intro'],
  image: ['logo', 'img', 'cover', 'thumbnail', 'photo', 'picture', 'preview', 'avatar', 'banner', 'src'],
  link: ['url', 'href', 'website', 'homepage', 'page'],
  tags: ['keywords', 'technologies', 'tech', 'skills', 'topics', 'stack', 'labels'],
};
const LINKS = /^(github|code|repo|repository|paper|pdf|demo|video|youtube|slides|poster|arxiv|project|project_page|blog|post|doc|docs|dataset|certificate|tweet|twitter|huggingface|website|homepage|report)(_?(url|link))?$/i;
const KNOWN = ['title', 'subtitle', 'date', 'place', 'content', 'image', 'icon', 'link', 'links', 'tags', 'badges'];
const STORY = /^(advisor|supervisor|mentor|gpa|major|minor|thesis|grade|score|note|notes|affiliations?|department|lab|group|instructor|authors|venue|location|degree|amount|funding|rank|role|status|stars)$/i;
/** Fields that say how something looks or where it stands, and not what it is about */
const WITHOUT_WORDS = /^(id|slug|order|weight|key|type|kind|layout|variant|style|class(name)?|filter|limit|columns|source|icon|enabled|hidden|empty)$|colou?r|(_|^)(ids|keys)$/i;

/** One field for each heading that stands above a list in a list */
const HEADINGS = /^(title|name|label|heading|category|year|id|slug|icon|key|order)$/i;

export const isAddress = (value: unknown): value is string => isText(value) && /^(https?:\/\/|\/|mailto:|#)\S*$/.test(value.trim());
const isWords = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((text) => isText(text) || typeof text === 'number');
/** Dates and numbers of TOML as people write them */
export const asText = (value: unknown) => (typeof value === 'number' ? String(value) : value instanceof Date ? value.toISOString() : value);
const joined = (parts: unknown[], between: string) => parts.filter(isText).join(between);

/** The address of a picture for Markdown, whether signs in it are encoded already or not. */
const toPicture = (address: string) => `![](${encodeURI(address).replace(/%25(?=[\da-f]{2})/gi, '%')})`;

/** A link with the names of PRISM 2. */
function toLink(link: TomlData): TomlData {
  const label = link.label ?? link.name ?? link.text ?? link.title ?? link.type;
  return { ...(label !== undefined && { label }), url: link.url ?? link.href ?? link.link ?? '', ...(isText(link.icon) && { icon: link.icon }) };
}

/** Lists and tables inside an entry, such as its supervisors or topics, as a part of its text. */
export function toWords(name: string, value: unknown): { text?: string; rest: string[] } {
  const label = words(name);
  if (WITHOUT_WORDS.test(name)) return { rest: [name] };
  if (isWords(value)) return { text: value.some((text) => String(text).length > 60) ? `${label}:\n\n${value.map((text) => `- ${text}`).join('\n')}` : `${label}: ${value.join(', ')}`, rest: [] };

  const entries = isTable(value) ? [value] : isTableList(value) ? value : [];
  const parts = entries.map(toItem);
  const lines = parts.map(({ item }) => {
    const links = isTableList(item.links) ? item.links.map(({ label: text, url }) => `[${text ?? url}](${url})`) : [];
    const main = joined([isText(item.link) ? `[${item.title ?? item.link}](${item.link})` : asText(item.title), item.subtitle, item.place, asText(item.date), ...links, isWords(item.tags) && item.tags.join(', ')], ', ');
    return joined([main, item.content, isText(item.image) && toPicture(item.image)], main.includes('\n') ? '\n\n' : ': ');
  }).filter(isText);
  if (lines.length === 0) return { rest: [name] };
  const isShort = parts.every(({ item }) => !item.content && !item.image);
  return {
    text: isShort ? `${label}: ${lines.join(', ')}` : `${label}:\n\n${lines.map((line) => `- ${line.replaceAll('\n', '\n  ')}`).join('\n')}`,
    rest: parts.flatMap(({ rest }) => rest.map((field) => `${name}.${field}`)),
  };
}

/** One item with the names of PRISM 2, the fields that became a part of its text, and those that found no place. */
export function toItem(source: TomlData): { item: TomlData; told: string[]; rest: string[] } {
  const item: TomlData = Object.fromEntries(Object.entries(source).filter(([key]) => KNOWN.includes(key)));
  const left = new Map(Object.entries(source).filter(([key, value]) => !KNOWN.includes(key) && value !== '' && !(Array.isArray(value) && value.length === 0)).map(([key, value]) => [key, asText(value)]));
  const names = new Map([...left.keys()].map((key) => [key.toLowerCase(), key]));

  for (const [target, options] of Object.entries(NAMES)) {
    if (item[target] !== undefined && item[target] !== '') continue;
    for (const key of options.flatMap((option) => names.get(option) ?? [])) {
      const value = left.get(key);
      if (value === undefined || (target === 'link' && !isAddress(value))) continue;
      if (target === 'content' && isWords(value)) item.content = value.map((line) => `- ${line}`).join('\n');
      else if (target === 'tags' ? Array.isArray(value) : isText(value)) item[target] = value;
      else continue;
      left.delete(key);
      break;
    }
  }

  // An entry has one picture, so further ones stand below its text
  const more = ['images', 'photos', 'gallery'].find((key) => isWords(left.get(key)));
  if (more) {
    const [first, ...others] = left.get(more) as string[];
    const below = item.image ? [first, ...others].filter((image) => image !== item.image) : others;
    item.image ||= first;
    item.content = joined([item.content, below.map(toPicture).join('\n')], '\n\n');
    left.delete(more);
  }

  const [start, end] = [['start', 'from', 'start_date'], ['end', 'to', 'end_date']].map((options) => options.flatMap((option) => names.get(option) ?? [])[0]);
  if (start && !item.date) {
    item.date = joined([left.get(start), end && left.get(end)], ' – ');
    left.delete(start);
    if (end) left.delete(end);
  }

  if (isTableList(item.links)) item.links = item.links.map(toLink);

  const told: string[] = [];
  const lines: string[] = [];
  const paragraphs: string[] = [];
  const rest: string[] = [];
  for (const [key, value] of left) {
    if (isAddress(value) && LINKS.test(key)) item.links = [...((item.links as TomlData[] | undefined) ?? []), { label: words(key.replace(/_?(url|link)$/i, '')), url: value }];
    else if (STORY.test(key) && isText(value)) {
      const isNamed = value.toLowerCase().startsWith(`${key.toLowerCase()}:`);
      lines.push(isNamed ? value : `${words(key)}: ${value}`);
      if (!isNamed) told.push(key);
    } else if (typeof value === 'object') {
      const found = toWords(key, value);
      if (found.text) {
        (found.text.includes('\n') ? paragraphs : lines).push(found.text);
        told.push(key);
      }
      rest.push(...found.rest);
    } else rest.push(key);
  }
  const content = joined([item.content, lines.join('  \n'), ...paragraphs], '\n\n');
  if (content) item.content = content;

  // The order in the file is the order on the page
  return { item, told, rest: rest.filter((key) => !/^(id|slug|order|weight|key)$/.test(key)) };
}

const isLink = (link: TomlData) => Object.keys(link).every((key) => ['label', 'url', 'icon'].includes(key));

/** Whether PRISM 2 shows this item as it is. */
export const isOldItem = (item: TomlData) => Object.keys(item).every((key) => KNOWN.includes(key)) && (!isTableList(item.links) || item.links.every(isLink));

export function toItems(site: Migration, file: string, items: TomlData[]): TomlData[] {
  const converted = items.map(toItem);
  const note = (code: 'item-words' | 'item-fields', names: string[]) => {
    const fields = [...new Set(names)];
    if (fields.length > 0) site.note(code, { file, line: site.lineOf(file, new RegExp(`^\\s*${fields[0].split('.').at(-1)}\\s*=`)) }, { fields: fields.join(', ') });
  };
  note('item-words', converted.flatMap(({ told }) => told));
  note('item-fields', converted.flatMap(({ rest }) => rest));
  return converted.map(({ item }) => item);
}

export interface OwnList {
  /** Name in the file */
  key: string;
  /** Heading of a part, if the list consists of parts with a list each */
  title?: string;
  isPart?: boolean;
  items: TomlData[];
}

/** The lists in a page or section. */
export function ownLists(data: TomlData): OwnList[] {
  return Object.entries(data).flatMap(([key, value]): OwnList[] => {
    if (!isTableList(value) || ['sections', 'buttons', 'badges'].includes(key)) return [];
    // Entries with nothing but a heading and a list are parts of the page
    const parts = value.flatMap((entry): OwnList[] => {
      const [inner, ...others] = Object.entries(entry).filter(([name]) => !HEADINGS.test(name));
      const title = asText(entry.title ?? entry.name ?? entry.label ?? entry.heading ?? entry.category ?? entry.year);
      return others.length === 0 && inner && inner[0] !== 'links' && isTableList(inner[1]) ? [{ key, ...(isText(title) && { title }), isPart: true, items: inner[1] }] : [];
    });
    return parts.length === value.length ? parts : [{ key, items: value }];
  });
}

/** Whether PRISM 2 shows a list that has this name in a page or section. */
export const isShown = ({ key, items, isPart }: OwnList) => !isPart && (key === 'links' ? items.every(isLink) : /^(items|news)$/.test(key) && items.every(isOldItem));

export function sectionTypeFor(name: string, items: TomlData[]): 'timeline' | 'cards' | 'list' {
  if (EVENTS.test(name)) return 'timeline';
  if (LINES.test(name) && items.every((item) => !item.image && !item.logo)) return 'list';
  return 'cards';
}

/** Sections of PRISM 2 for lists that the owner's own code showed. The name of the page or section says what they are about. */
export function toSections(site: Migration, file: string, name: string, lists: OwnList[], type?: string): TomlData[] {
  return lists.map(({ key, title, items }) => {
    const heading = title ?? (lists.length > 1 && !/^(items|news|entries|list|links)$/.test(key) ? words(key) : undefined);
    const head = heading !== undefined && { title: heading };
    if (key === 'links' && items.every((link) => Object.keys(link).every((field) => /^(label|name|text|title|type|url|href|link|icon)$/.test(field)))) return { type: 'links', ...head, links: items.map(toLink) };
    return { type: type ?? sectionTypeFor(`${name} ${key} ${title ?? ''}`, items), ...head, items: toItems(site, file, items) };
  });
}

/** Texts and lists of words in a page or section that only the owner's own code showed, and the names of their fields. */
export function ownTexts(data: TomlData): { markdown: string; fields: string[] } {
  const found = Object.entries(data).flatMap(([field, value]) => {
    // One word alone, such as platform = "Medium", is a setting
    const isProse = isText(value) && /\s|\p{Script=Han}/u.test(value.trim()) && !isAddress(value);
    if (WITHOUT_WORDS.test(field) || ['title', 'description'].includes(field) || !(isProse || isWords(value))) return [];
    return [{ field, text: isText(value) ? value : value.map((text) => `- ${text}`).join('\n') }];
  });
  // One text needs no heading, and names such as "body" are none
  const isPlain = (field: string) => found.length === 1 || /^(content|markdown|text|body|intro(duction)?|summary|items)$/i.test(field);
  found.sort((a, b) => Number(isPlain(b.field)) - Number(isPlain(a.field)));
  return { markdown: found.map(({ field, text }) => (isPlain(field) ? text : `### ${words(field)}\n\n${text}`)).join('\n\n'), fields: found.map(({ field }) => field) };
}
