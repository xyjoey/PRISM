// Words of the interface and the bottom of the page.
import { getMessages } from '../site/lib/i18n/messages.ts';
import { isOwnLine } from './baseline.ts';
import { evaluate } from './code.ts';
import { MESSAGES, textOfCode } from './code-text.ts';
import { CONFIG, isTable, tableIn, type Migration, type TomlData } from './migration.ts';

const FOOTER = 'src/components/layout/Footer.tsx';

/** Words that have another place in PRISM 2 */
const MOVED: Record<string, string> = { 'publications.code': 'publications.buttons.code', 'publications.pdf': 'publications.buttons.pdf', 'publications.paper': 'publications.buttons.url', 'publications.slides': 'publications.buttons.slides', 'publications.video': 'publications.buttons.video' };

/** What PRISM writes at the bottom of its pages, which may stand in one line with words of the owner */
const PRISM_WORDS = [
  /\[?(?:(?:built|made|powered|created|generated|designed)\s+(?:with|by|using|on)|由|使用|基于)\s*\[?PRISM\b\]?(?:\([^)]*\))?\s*(?:构建|驱动|搭建|制作|生成|模板)?\]?(?:\([^)]*\))?\s*🚀?/giu,
  /(?:last updated|最近更新|最后更新|更新(?:于|时间|日期)(?=\s*[:：]))\s*[:：]?\s*(?:\p{L}+ \d{1,2}, \d{4}|\d{4}[-/.年]\d{1,2}(?:[-/.月]\d{1,2}日?)?)?/giu,
];
const withoutPrism = (line: string) => PRISM_WORDS.reduce((text, words) => text.replace(words, ''), line).replace(/^[\s|·•,，:：–—-]+|[\s|·•,，:：–—-]+$/g, '');

const configOf = (site: Migration, language: string) => (language === site.languages.main ? CONFIG : `content_${language}/config.toml`);

function* flat(data: unknown, path: string[] = []): Generator<{ path: string[]; text: string }> {
  if (typeof data === 'string') yield { path, text: data };
  else if (isTable(data)) for (const [key, value] of Object.entries(data)) yield* flat(value, [...path, key]);
}

function at(data: unknown, path: string[]): unknown {
  return path.reduce<unknown>((value, key) => (isTable(value) ? value[key] : undefined), data);
}

/** Texts of the interface that the owner wrote, by language. */
export function moveWords(site: Migration) {
  const text = site.changedText(MESSAGES);
  if (text === undefined) return;
  const { main, others } = site.languages;

  for (const language of [main, ...others]) {
    const start = text.search(new RegExp(`\\bconst\\s+${language}\\b[^=]*=`));
    const messages = start < 0 ? undefined : evaluate(text, {}, text.indexOf('=', start) + 1);
    if (!isTable(messages)) continue;

    const known = getMessages(language);
    const own = [...flat(messages)].flatMap(({ path, text: word }) => {
      const isChanged = isOwnLine(MESSAGES, `${path.at(-1)}: '${word}',`);
      const place = (MOVED[path.join('.')] ?? path.join('.')).split('.');
      return isChanged && typeof at(known, place) === 'string' && at(known, place) !== word ? [{ place, word }] : [];
    });
    if (own.length === 0) continue;
    site.change(configOf(site, language), (data) => {
      for (const { place, word } of own) {
        const table = place.slice(0, -1).reduce<TomlData>((parent, key) => tableIn(parent, key), tableIn(data, 'text'));
        table[place.at(-1)!] = word;
      }
    });
    site.note('words', { file: MESSAGES }, { count: own.length, words: own.slice(0, 4).map(({ word }) => `“${word}”`).join(', ') });
  }
  // Other words belong to components of the owner, which the report names
  site.explain(MESSAGES);
}

export function moveFooter(site: Migration) {
  const text = site.changedText(FOOTER);
  const layout = site.changedText('src/app/layout.tsx');
  if (text === undefined && (layout === undefined || layout.includes('<Footer'))) return;

  const { main, others } = site.languages;
  const settings: TomlData = {};
  if (text === undefined || !/last_?updated|BUILD_|build(Date|Time)/i.test(text)) settings.show_date = false;

  // Owners can have other words for these two
  const code = text?.replace(/\{\s*\w+\.footer\.builtWithPrism\s*\}/g, 'Built with PRISM').replace(/\{\s*\w+\.footer\.lastUpdated\s*\}/g, 'Last updated');

  // Counters say "Loading..." until their code has run, and a picture alone is no text
  const isRunning = (line: string) => /loading\s*(\.\.|…)/i.test(line) || !/[\p{L}\p{N}]/u.test(line.replace(/!\[[^\]]*\]\([^)]*\)/g, ''));
  const texts = [main, ...others].map((language) => {
    const { markdown, missing } = code === undefined ? { markdown: '', missing: [] } : textOfCode({ ...site.old, [FOOTER]: code }, FOOTER, language);
    const lines = markdown.split('\n').map(withoutPrism).filter((line) => /[\p{L}\p{N}]/u.test(line));
    return { language, lines: [...new Set(lines)], hasFrame: missing.some((part) => part.startsWith('<')) };
  });
  const hasCode = texts.some(({ lines, hasFrame }) => hasFrame || lines.some(isRunning)) || /fetch\(|createElement\(|useEffect\(/.test(text ?? '');
  for (const own of texts) own.lines = own.lines.filter((line) => !isRunning(line));
  for (const { language, lines } of texts) {
    const own = { ...(language === main && settings), ...(lines.length > 0 && { text: lines.join('\n') }) };
    if (Object.keys(own).length === 0) continue;
    site.change(configOf(site, language), (data) => Object.assign(tableIn(data, 'footer'), own));
  }
  const [{ lines }] = texts;
  const place = text === undefined ? { file: 'src/app/layout.tsx' } : { file: FOOTER, line: site.changed.get(FOOTER)?.[0]?.number };
  if (lines.length > 0) site.note('footer-text', place, { text: lines.join(' / ').slice(0, 80) });
  if (settings.show_date === false) site.note('footer-date', place);
  if (text === undefined || !/PRISM/i.test(text)) site.note('footer-prism', place);
  // Code that fetches a number and a map from elsewhere are left for the report
  if (!hasCode) site.explain(FOOTER);
}
