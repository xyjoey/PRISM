// Moves a website from PRISM 1.x to PRISM 2, without touching the old one. Works in Node and in browsers.
import { decodeText } from '../bundle/encoding.ts';
import { isJunk, safePath } from '../bundle/names.ts';
import { findRelease, isPrismFile } from './baseline.ts';
import { problems, type Locale } from './findings.ts';
import { moveHead } from './head.ts';
import { dropExamples, splitLanguages } from './languages.ts';
import { moveLook } from './look.ts';
import { CONFIG, isContent, isTableList, isText, Migration, tableIn, type TomlData } from './migration.ts';
import { reportLost, reportNewCheck } from './lost.ts';
import { reportRest } from './own-code.ts';
import { movePages } from './pages.ts';
import { movePapers } from './papers.ts';
import { movePosts } from './posts.ts';
import { moveSettings } from './profile.ts';
import type { Report } from './report.ts';
import { moveFooter, moveWords } from './wording.ts';
import { moveWorkflows } from './workflows.ts';

export { describeFinding, kindOf, type FindingCode, type Kind } from './findings.ts';
export { countFindings, describePlace, describeReport, type Report } from './report.ts';
export type { Finding } from './migration.ts';

export interface Migrated {
  /** Text files of the new website by path from its folder, such as "content/config.toml" */
  files: Record<string, string>;
  /** Files of public/ by path from there */
  publicFiles: Record<string, Uint8Array>;
  /** Branches whose changes published the old website, for the workflow of the new one */
  publishOnPush?: string[];
  report: Report;
}

export class MigrationError extends Error {
  readonly code: keyof typeof problems;

  constructor(code: keyof typeof problems) {
    super(problems[code].en);
    this.name = 'MigrationError';
    this.code = code;
  }

  describe(locale: Locale): string {
    return problems[this.code][locale];
  }
}

/** Installed packages, finished websites and other things that programs make from the rest */
export const isMade = (path: string) => /(^|\/)(node_modules|\.git|\.next[^/]*|\.vercel|\.cache)\/|^(out|dist|build)\//.test(path);
const TEXT = /\.(toml|md|bib|html|css|tsx?|jsx?|mjs|cjs|json|ya?ml)$/i;
const CONTENT = /^content(_[\w-]+)?\//;
const PRISM_PACKAGES = ['@headlessui/react', '@heroicons/react', 'bibtex-parse-js', 'clsx', 'framer-motion', 'lucide-react', 'next', 'next-themes', 'react', 'react-dom', 'react-markdown', 'smol-toml', 'zustand'];
/** Packages for statistics and for work on the code, which the report names elsewhere or not at all */
const OTHER_PACKAGES = /^(@types\/|eslint|typescript$|@?tailwind|@vercel\/|@next\/|gh-pages$|prettier|postcss$|autoprefixer$|katex$|(remark|rehype)-)/;
/** Files of a repository that say nothing about the website */
const AROUND = /^(\.[^/]+(\/|$)|(readme|license|changelog|contributing)[^/]*$|package(-lock)?\.json$|(pnpm-lock|pnpm-workspace)\.yaml$|yarn\.lock$|bun\.lockb?$|cname$|(eslint|next|tailwind|postcss)\.config\.\w+$|next-env\.d\.ts$|tsconfig[^/]*$|src\/|app\/|components\/|lib\/|screenshot[^/]*$|logo[^/]*$)/i;

/** The folder with content/config.toml that is nearest to the top. */
function findRoot(paths: string[]): string | undefined {
  const roots = paths.filter((path) => /(^|\/)content\/config\.toml$/.test(path)).map((path) => path.slice(0, -CONFIG.length));
  return roots.sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))[0];
}

/** Moves a repository of PRISM 1.x, given as its files by path. A folder around all of them is fine. */
export function migrate(repository: Record<string, string | Uint8Array>): Migrated {
  const found = Object.entries(repository).flatMap(([name, content]) => {
    const path = safePath(name);
    return path && !isJunk(path) && !name.endsWith('/') ? [{ path, content }] : [];
  });
  const root = findRoot(found.map(({ path }) => path).filter((path) => !isMade(path)));
  if (root === undefined) throw new MigrationError('no-site');

  const texts: Record<string, string> = {};
  const publicFiles: Record<string, Uint8Array> = {};
  const others: string[] = [];
  const inContent: Record<string, Uint8Array> = {};
  for (const { path: full, content } of found) {
    if (!full.startsWith(root)) continue;
    const path = full.slice(root.length);
    if (isMade(path)) continue;
    const bytes = () => (typeof content === 'string' ? new TextEncoder().encode(content) : content);

    if (path.startsWith('public/')) publicFiles[path.slice('public/'.length)] = bytes();
    else if (CONTENT.test(path) && !isContent(path)) inContent[path] = bytes();
    if (TEXT.test(path) || /(^|\/)CNAME$/.test(path)) texts[path] = (typeof content === 'string' ? content : decodeText(content).text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (!AROUND.test(path) && !CONTENT.test(path) && !path.startsWith('public/') && !isPrismFile(path)) others.push(path);
  }
  if (Object.keys(texts).some((path) => path.startsWith('engine/node/'))) throw new MigrationError('is-new');

  const site = new Migration(texts, publicFiles);
  moveContentFiles(site, inContent);
  // The settings come first, because the rest looks into them
  for (const rule of [splitLanguages, moveSettings, moveLook, keepPhotoPosition, moveHead, moveWords, moveFooter, movePapers, movePosts, movePages, dropExamples, reportRest, dropDeadEntries]) site.attempt(() => rule(site));
  const publishOnPush = moveWorkflows(site);
  reportFiles(site, others);
  reportLost(site);
  reportNewCheck(site);

  // Names of files come from the content as well, and none may lead out of the new folder
  const unsafe = Object.keys(site.files).find((path) => safePath(path) !== path);
  if (unsafe) throw new Error(`${unsafe} is no name for a file`);
  return { files: site.files, publicFiles, publishOnPush, report: { from: findRelease(texts), findings: site.findings } };
}

/** PRISM 1 showed no such files to visitors, so only pictures and PDFs that a text leads to may go online. */
function moveContentFiles(site: Migration, files: Record<string, Uint8Array>) {
  const texts = Object.values(site.files).join('\n');
  const left: string[] = [];
  for (const [path, bytes] of Object.entries(files)) {
    const inside = path.replace(/^content[^/]*\//, '');
    const name = inside.split('/').at(-1)!;
    const isLinked = /\.(png|jpe?g|webp|svg|gif|pdf)$/i.test(name) && [name, encodeURI(name)].some((own) => ['(', '"', "'", '/', '{'].some((sign) => texts.includes(sign + own)));
    if (isLinked && !Object.hasOwn(site.publicFiles, inside)) {
      site.publicFiles[inside] = bytes;
      site.note('content-files', { file: path });
    } else left.push(path);
  }
  if (left.length > 0) site.note('content-files-left', {}, { count: left.length, files: `${left.slice(0, 6).join(', ')}${left.length > 6 ? ', …' : ''}` });
}

/** PRISM 2 does not build a menu that leads nowhere. */
function dropDeadEntries(site: Migration) {
  const isDead = ({ type, target }: TomlData) => type === 'page' && isText(target) && !Object.keys(site.files).some((file) => file.replace(/^[^/]+\//, '') === `${target}.toml`);
  for (const file of Object.keys(site.files).filter((name) => name.endsWith('/config.toml'))) {
    const menu = site.read(file)?.navigation;
    const dead = isTableList(menu) ? menu.filter(isDead) : [];
    if (dead.length === 0) continue;
    site.change(file, (data) => Object.assign(data, { navigation: (menu as TomlData[]).filter((entry) => !isDead(entry)) }));
    for (const { title, target } of dead) site.note('menu-dead', { file, line: site.lineOf(file, new RegExp(`^\\s*target\\s*=\\s*["']${target}["']`)) }, { title: String(title ?? target), target: String(target) });
  }
}

/** PRISM 1 showed every photo a little left of its centre. */
function keepPhotoPosition(site: Migration) {
  site.change(CONFIG, (data) => {
    const author = tableIn(data, 'author');
    if (author.avatar) author.avatar_position ??= '32% center';
  });
}

function reportFiles(site: Migration, others: string[]) {
  // Some people keep a finished website next to its source
  const isResult = others.some((path) => path.startsWith('_next/')) ? (path: string) => /^_next\/|\.(html|txt)$/.test(path) || Object.hasOwn(site.publicFiles, path) : () => false;
  // A folder with many files is one thing to the owner
  const names = [...new Set(others.filter((path) => !isResult(path)).map((path) => (path.includes('/') ? `${path.split('/')[0]}/` : path)))];
  if (names.length > 0) site.note('other-files', {}, { files: names.join(', ') });

  const added = readPackages(site.old['package.json']).filter((name) => !PRISM_PACKAGES.includes(name) && !OTHER_PACKAGES.test(name));
  if (added.length > 0) site.note('packages', { file: 'package.json' }, { names: added.join(', ') });
}

function readPackages(text = '{}'): string[] {
  try {
    const { dependencies = {} } = JSON.parse(text) as { dependencies?: Record<string, string> };
    return Object.keys(dependencies);
  } catch {
    return [];
  }
}
