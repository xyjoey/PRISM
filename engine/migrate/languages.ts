// Texts in several languages: written into one field, or left from the template.
import { isShared } from '../schema/config.ts';
import { isPrismFile, isUnchanged } from './baseline.ts';
import { CONFIG, isTable, tableIn, type Migration, type TomlData } from './migration.ts';

/** Whether a table holds one text per language, such as { en = "Hello", zh = "你好" }. */
const isPerLanguage = (value: unknown, languages: string[]): value is TomlData =>
  isTable(value) && Object.keys(value).length > 0 && Object.keys(value).every((key) => languages.includes(key)) && Object.values(value).every((text) => !isTable(text));

function pick(value: unknown, language: string, languages: string[]): unknown {
  if (isPerLanguage(value, languages)) return value[language] ?? value[languages[0]];
  if (Array.isArray(value)) return value.map((item) => pick(item, language, languages));
  if (!isTable(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, pick(inner, language, languages)]));
}

const hasSeveral = (value: unknown, languages: string[]): boolean =>
  isPerLanguage(value, languages) || (Array.isArray(value) ? value : isTable(value) ? Object.values(value) : []).some((inner) => hasSeveral(inner, languages));

/** PRISM 2 keeps each language in a folder of its own. */
export function splitLanguages(site: Migration) {
  const { main, others } = site.languages;
  const languages = [main, ...others];
  if (others.length === 0) return;

  for (const file of Object.keys(site.files).filter((name) => /^content\/.*\.toml$/.test(name))) {
    const data = site.read(file);
    if (!data) continue;
    const { i18n, ...content } = data;
    if (!hasSeveral(content, languages)) continue;

    for (const language of others) {
      const copy = file.replace(/^content\//, `content_${language}/`);
      if (Object.hasOwn(site.files, copy)) continue;
      const translated = pick(content, language, languages) as TomlData;
      // Settings of the whole site stay in one place
      if (file === CONFIG) for (const key of Object.keys(translated)) if (!['site', 'author', 'social', 'navigation', 'links', 'footer', 'text'].includes(key)) delete translated[key];
      site.change(copy, (target) => Object.assign(target, translated));
    }
    site.change(file, (target) => {
      const own = pick(content, main, languages) as TomlData;
      for (const key of Object.keys(target)) delete target[key];
      Object.assign(target, own, i18n !== undefined && { i18n });
    });
    site.note('languages-split', { file }, { languages: others.map((language) => `content_${language}/`).join(', ') });
  }
}

/** Some settings are the same in all languages, such as the icon of the website, and only stand in content/config.toml. */
export function joinSettings(site: Migration) {
  for (const language of site.languages.others) {
    const file = `content_${language}/config.toml`;
    const own = site.read(file)?.site;
    const shared = Object.entries(isTable(own) ? own : {}).filter(([name]) => isShared(['site', name]));
    for (const [name, value] of shared) {
      site.change(CONFIG, (data) => void (tableIn(data, 'site')[name] ??= value));
      site.change(file, (data) => void delete tableIn(data, 'site')[name]);
    }
  }
}

/** The Chinese example texts of PRISM would show somebody else's life to visitors, so they are left out. */
export function dropExamples(site: Migration) {
  const { enabled, others } = site.languages;
  if (!enabled) return;

  for (const language of others) {
    const folder = `content_${language}/`;
    const files = Object.keys(site.files).filter((file) => file.startsWith(folder));
    const examples = files.filter((file) => {
      const original = file.replace(folder, 'content/');
      const isExample = isPrismFile(file) && isUnchanged(file, site.old[file] ?? '');
      return isExample && (file.endsWith('config.toml') || (Object.hasOwn(site.old, original) && !isUnchanged(original, site.old[original])));
    });
    if (examples.length === 0) continue;

    for (const file of examples) delete site.files[file];
    const isEmpty = !Object.keys(site.files).some((file) => file.startsWith(folder) && !(isPrismFile(file) && isUnchanged(file, site.old[file] ?? '')));
    if (isEmpty) {
      for (const file of files) delete site.files[file];
      site.change(CONFIG, (data) => {
        const i18n = tableIn(data, 'i18n');
        const rest = (i18n.locales as unknown[]).filter((locale) => String(locale).replace('_', '-').toLowerCase() !== language);
        if (rest.length < 2) i18n.enabled = false;
        else i18n.locales = rest;
      });
      site.note('language-of-template', { file: folder }, { language });
    } else site.note('template-files', { file: folder }, { count: examples.length, files: examples.map((file) => file.replace(folder, '')).join(', ') });
  }
}
