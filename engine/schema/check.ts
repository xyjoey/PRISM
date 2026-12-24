import { composeFiles, composeLetters } from '../site/lib/letters.ts';
import { checkFields } from './check-fields.ts';
import { checkLanguages } from './check-languages.ts';
import { checkAddresses, checkMenu } from './check-menu.ts';
import { checkLinks, checkPage } from './check-pages.ts';
import { checkPosts, checkSiteAddress, findUnusedBlogs } from './check-posts.ts';
import { checkCustomCss } from './check-theme.ts';
import { configSchema, translatedConfigSchema } from './config.ts';
import type { Issue, Report } from './issue.ts';
import { lineCounter } from './lines.ts';
import { collaboratorsSchema } from './pages.ts';
import { rules } from './rules.ts';
import { COLLABORATORS, CONFIG, HOME, isPageEntry, menuOf, openSite, type Site } from './site.ts';

export interface CheckOptions {
  /** Size in bytes of every file in public/, by its path from there. Without it, links to files are not checked. */
  publicFiles?: Record<string, number>;
  /** Names of the components in custom/sections/, from listComponents(). Without it, they are not checked. */
  components?: string[];
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

/** Pieces of the example content, most telling first. */
export const templateTexts = [
  'john.doe@example.com', 'University of Example', '某某大学', 'City, Country', '城市，国家',
  'Example Award', '示例奖项', 'Example Course', '示例课程', 'Reviewed papers for...', '参与审阅论文。',
  'A sample post that shows what you can write.', '一篇示例文章，展示可以写哪些内容。', 'liu2024stability', 'smith2024constructive', 'brown2023monte', 'doe2025existence', 'liu2025algorithmic',
  '"https://scholar.google.com"', '"https://orcid.org"', '"https://github.com"', '"https://linkedin.com"', '"https://maps.google.com"',
];

/** Finds everything in the content files that would lose content, break a page or look wrong. */
export function checkContent(written: Record<string, string>, options: CheckOptions = {}): Issue[] {
  const files = composeFiles(written);
  const publicFiles = options.publicFiles && Object.fromEntries(Object.entries(options.publicFiles).map(([name, size]) => [composeLetters(name), size]));

  // Files in content/ stand in for missing translations, so the same issue can come up once per language
  const issues = new Map<string, Issue>();
  const report: Report = (code, { file, path, line, entry, params = {}, lost }) => {
    const issue: Issue = { severity: rules[code].severity, code, file, ...(path && { path }), ...(line && { line }), ...(entry && { entry }), params, ...(lost && { lost }) };
    issues.set(JSON.stringify(issue), issue);
  };

  const site = openSite(files, publicFiles, report, options.components);
  if (site) checkSite(site);
  for (const [file, size] of Object.entries(publicFiles ?? {})) {
    if (size > MAX_FILE_SIZE) report('large-file', { file: `public/${file}`, params: { size: (size / 1024 / 1024).toFixed(1) } });
  }

  const order = [...new Set([...issues.values()].map((issue) => issue.file))];
  return [...issues.values()].sort((a, b) => order.indexOf(a.file) - order.indexOf(b.file) || (a.line ?? 0) - (b.line ?? 0));
}

function checkSite(site: Site) {
  const { config, files, menu, onePage, pages, read, report, translations } = site;

  checkFields(configSchema, CONFIG, config, report);
  checkLinks(site, CONFIG, config, configSchema, '');
  checkLanguages(site);
  checkCustomCss(site);
  checkMenu(site, CONFIG, config, menu);
  checkAddresses(site);

  for (const folder of translations) {
    const file = `${folder}/config.toml`;
    const translation = Object.hasOwn(files, file) ? read(file) : undefined;
    const hasMenu = translation && Array.isArray(translation.data.navigation);
    if (translation) {
      checkFields(translatedConfigSchema, file, translation, report);
      checkLinks(site, file, translation, translatedConfigSchema, '');
    }
    if (hasMenu) checkMenu(site, file, translation, menuOf(translation));

    checkPage(site, folder, HOME, '');
    if (!onePage) continue;
    for (const { target } of (hasMenu ? menuOf(translation) : menu).filter(isPageEntry)) checkPage(site, folder, target, '');
  }

  for (const [address, { target }] of pages) {
    for (const folder of ['content', ...translations]) {
      checkPage(site, folder, target, onePage ? '' : address);
      checkPosts(site, folder, target, address);
    }
  }

  for (const folder of ['content', ...translations]) {
    const file = `${folder}/${COLLABORATORS}`;
    const people = Object.hasOwn(files, file) && read(file);
    if (!people) continue;
    checkFields(collaboratorsSchema, file, people, report);
    checkLinks(site, file, people, collaboratorsSchema, '');
  }

  checkSiteAddress(site);
  checkLeftovers(site, findUnusedBlogs(site));
}

/** Files that nothing uses, garbled text and example content. */
function checkLeftovers({ files, report, translations, used }: Site, switchedOff: Set<string>) {
  for (const [file, text] of Object.entries(files)) {
    const [, folder, name] = file.match(/^([^/]+)\/(.+)$/) ?? [];
    if (folder !== 'content' && !translations.includes(folder)) continue;
    if (switchedOff.has(name)) continue;

    if (!used.has(name)) {
      if (!/^readme\b/i.test(name)) report('unused-file', { file });
      continue;
    }

    const lineOf = (piece: string) => lineCounter(text)(text.indexOf(piece));
    if (text.includes('\uFFFD')) report('encoding', { file, line: lineOf('\uFFFD') });
    const example = templateTexts.find((piece) => text.includes(piece));
    if (example) report('template-text', { file, line: lineOf(example), params: { text: example.replace(/"/g, '') } });
  }
}
