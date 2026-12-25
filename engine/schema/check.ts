import { composeFiles, composeLetters } from '../site/lib/letters.ts';
import { isBlank } from '../site/lib/translation.ts';
import { checkFields } from './check-fields.ts';
import { checkLanguages } from './check-languages.ts';
import { checkAddresses, checkMenu } from './check-menu.ts';
import { checkLinks, checkPage } from './check-pages.ts';
import { checkDraftFiles, checkPosts, checkSiteAddress, findUnusedBlogs } from './check-posts.ts';
import { checkCustomCss } from './check-theme.ts';
import { configSchema, translatedConfigSchema } from './config.ts';
import type { Issue, Report } from './issue.ts';
import { lineCounter, mergeLine } from './lines.ts';
import { collaboratorsSchema } from './pages.ts';
import { rules } from './rules.ts';
import { COLLABORATORS, CONFIG, HOME, isPageEntry, menuOf, openSite, type Site } from './site.ts';

export interface CheckOptions {
  /** Size in bytes of every file in public/, by its path from there. Without it, links to files are not checked. */
  publicFiles?: Record<string, number>;
  /** Names of the components in custom/sections/, from listComponents(). Without it, they are not checked. */
  components?: string[];
  /** Other files in the content folders, which PRISM does not read */
  otherFiles?: string[];
}

const MAX_FILE_SIZE = 25 * 1024 * 1024;

/** Pieces of the example content, most telling first. */
export const templateTexts = [
  'john.doe@example.com', 'University of Example', '某某大学', 'City, Country', '城市，国家',
  'Example Award', '示例奖项', 'Example Course', '示例课程', 'Reviewed papers for...', '参与审阅论文。',
  'Notes on methods, programs and teaching.', '关于方法、程序和教学的笔记。', 'A sample post that shows what you can write.', '一篇示例文章，展示可以写哪些内容。', 'liu2024stability', 'smith2024constructive', 'brown2023monte', 'doe2025existence', 'liu2025algorithmic',
  'liu2026lowrank', 'liu2026gradient', 'rossi2026benchmark', 'liu2025thesis',
  'Example Conference', '示例数论会议', 'Example Physical Society', '示例物理学会',
  'without ever writing down the full density matrix', '全程无需写出完整的密度矩阵', 'Draws the stability region of any Runge–Kutta method', '由系数表画出任意 Runge–Kutta 方法的稳定区域',
  'Every site knows its neighbours', '每个格点的邻居关系依然准确', 'scripts that run eleven solvers', '以同一套脚本测试十一种求解器',
  'PhD Student in Computational Physics', '计算物理方向博士生', 'The scientific pictures come from my own simulations.', '科研图片均来自本人的模拟计算。',
  'I like methods that come with a proof', '我偏爱兼有证明、短小程序和图示的方法', 'Spins of an Ising model: one colour points up',
  // Each of them alone can be somebody's own interest
  '"Open quantum systems",\n  "Statistical mechanics"', '"开放量子系统",\n  "统计力学"',
  'The simulation on my projects page', 'I develop numerical methods for quantum and statistical physics', '我研究量子物理和统计物理中的数值方法',
  '"https://scholar.google.com"', '"https://orcid.org"', '"https://github.com"', '"https://linkedin.com"', '"https://maps.google.com"',
];

/** Worth a hint, but no sign of an example: people change the links of a text last, when the rest is their own already. */
const exampleLink = 'https://example.com/';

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
  for (const file of options.otherFiles ?? []) {
    const [ending] = file.match(/\.(md|mdx|mdown|mkdn?|markdown|toml|bib)$/i) ?? [];
    if (ending && !/(^|\/)readme\b/i.test(file)) report('file-ending', { file, params: { ending: /toml|bib/i.test(ending) ? ending.toLowerCase() : '.md' } });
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
    const hasMenu = translation && !isBlank(translation.data.navigation);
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

  checkDraftFiles(site);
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
    // Code in a text can show such marks
    const merge = file.endsWith('.toml') ? undefined : mergeLine(text.replace(/^ *(`{3,}|~{3,})[^]*?^ *\1/gm, (code) => code.replace(/[^\n]/g, '')));
    if (merge) report('merge-marks', { file, line: merge });
    if (text.includes('\uFFFD')) report('encoding', { file, line: lineOf('\uFFFD') });
    // What is switched off shows nowhere
    const shown = file.endsWith('.toml') ? text.replace(/^[ \t]*#.*$/gm, (line) => ' '.repeat(line.length)) : text;
    const example = [...templateTexts, exampleLink].find((piece) => shown.includes(piece));
    if (example) report('template-text', { file, line: lineCounter(text)(shown.indexOf(example)), params: { text: example.split(',\n')[0].replace(/"/g, '') } });
  }
}
