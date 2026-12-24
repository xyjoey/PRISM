// Keeps the Wiki true: its examples pass the check, its links lead somewhere, and both languages say the same.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parse, stringify } from 'smol-toml';
import { anchorOf, referencePages } from '../../docs/reference.ts';
import { readContent } from '../../engine/node/content.ts';
import { checkContent, fontList, formatIssue, themeList } from '../../engine/schema/index.ts';

const repository = path.resolve(import.meta.dirname, '../..');
const wiki = path.join(repository, 'docs/wiki');
const read = (file: string) => fs.readFileSync(path.join(repository, file), 'utf8');

const pages = Object.fromEntries(fs.readdirSync(wiki).filter((name) => name.endsWith('.md')).map((name) => [name.slice(0, -'.md'.length), read(`docs/wiki/${name}`)]));
const isMenu = (page: string) => page.startsWith('_');
const names = Object.keys(pages).filter((page) => !isMenu(page));
const isChinese = (page: string) => pages[page].startsWith('[English](');
const readmes = ['README.md', 'README_cn.md', 'AGENTS.md'];

const FENCE = /^( *)(`{3,})(\w*)(?: +(\S+))?((?: \S+)*)\n([\s\S]*?)\n\1\2$/gm;
const withoutCode = (text: string) => text.replace(FENCE, '').replace(/(`+)[^`]+?\1/g, '');
const headings = (text: string) => [...text.replace(FENCE, '').matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) => heading);

interface Example {
  language: string;
  file: string;
  /** Block of the file that the lines belong to, such as "site" */
  block?: string;
  /** All of the file and not a part of it */
  isWhole: boolean;
  /** Not to be used together with the others of its page */
  isAlone: boolean;
  text: string;
}

/** The code blocks of a page. Behind the language stands the file that they belong to, then "[block]", "whole" or "alone". */
function examplesOf(page: string): Example[] {
  return [...pages[page].matchAll(FENCE)].map(([, indent, , language, file = '', marks, text]) => ({
    language, file, block: marks.match(/\[(.+)\]/)?.[1], isWhole: marks.includes(' whole'), isAlone: marks.includes(' alone'),
    text: text.replaceAll(`\n${indent}`, '\n').slice(indent.length),
  }));
}

type Table = Record<string, unknown>;
const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value);
const at = (table: Table, block = '') => block.split('.').filter(Boolean).reduce((inner, name) => inner[name] as Table, table);

/** Puts an example into the files as a reader does it, who changes lines of a block, or adds the example at the end or at the top. */
function apply(files: Record<string, string>, { file, block, isWhole, text }: Example): Record<string, string> {
  if (isWhole || !Object.hasOwn(files, file)) return { ...files, [file]: `${text}\n` };
  if (block) {
    const data = parse(files[file]);
    assert.ok(isTable(at(data, block)), `${file} has no block [${block}] to write this below:\n${text}`);
    Object.assign(at(data, block), parse(text));
    return { ...files, [file]: stringify(data) };
  }
  const isPart = !file.endsWith('.toml') || text.startsWith('[');
  return { ...files, [file]: isPart ? `${files[file]}\n${text}\n` : `${text}\n${files[file]}` };
}

/** Pages in the menu of only one language are missing in the other, so the entry goes into both files. */
const inAllMenus = (example: Example) =>
  (example.text.startsWith('[[navigation]]') && !example.isWhole ? ['content/config.toml', 'content_zh/config.toml'] : [example.file]).map((file) => ({ ...example, file }));

/** Names of the settings in a file, such as "author.name". A list counts as one. */
const settingsOf = (table: Table, before = ''): string[] =>
  Object.entries(table).flatMap(([name, value]) => (isTable(value) ? settingsOf(value, `${before}${name}.`) : `${before}${name}`));

test('the lists of fields are up to date', () => {
  for (const [name, text] of Object.entries(referencePages())) {
    assert.equal(read(`docs/wiki/${name}`), text, 'Run "node docs/reference.ts" after a change in engine/schema.');
  }
});

test('the comments in the settings name every theme and font', () => {
  const comments = read('content/config.toml').split('\n');
  for (const [start, list] of [['# classic', themeList], ['# font', fontList]] as const) {
    const names = comments.find((line) => line.startsWith(start))!.match(/[a-z]+(-[a-z]+)*/g)!;
    for (const { name } of list) assert.ok(names.includes(name), name);
  }
});

test('every example passes the check', () => {
  const original = readContent(repository);
  let count = 0;

  for (const page of names) {
    const examples = examplesOf(page);
    for (const { language, file, text } of examples) {
      if (['toml', 'bibtex', 'markdown'].includes(language)) assert.match(file, /^content(_\w+)?\//, `${page}: say behind the three quotes which file this belongs to:\n${text}`);
    }
    const checked = examples.filter(({ file }) => file);
    checked.forEach((example, index) => {
      // An example can need the others on its page, such as the menu entry for a new file
      const others = checked.filter((other) => other !== example && !example.isAlone && !other.isAlone);
      const files = [...others, example].flatMap(inAllMenus).reduce(apply, original);
      // Next to an example without Chinese, the page says to delete the folder
      const { i18n } = parse(files['content/config.toml']) as { i18n: { locales: string[] } };
      if (!i18n.locales.includes('zh')) Object.keys(files).filter((name) => name.startsWith('content_zh/')).forEach((name) => delete files[name]);
      const problems = checkContent(files).filter(({ severity }) => severity !== 'hint').map((issue) => formatIssue(issue, 'en'));
      assert.deepEqual(problems, [], `${page}, example ${index + 1}:\n${example.text}`);
      count++;
    });
  }
  assert.ok(count > 60);
});

test('readers see which file an example belongs to', () => {
  for (const page of names) {
    for (const section of pages[page].split(/^(?=## )/m)) {
      const visible = section.replace(FENCE, '');
      for (const [, , , , file] of section.matchAll(FENCE)) assert.ok(!file || visible.includes(`\`${file}\``), `${page}, ${section.split('\n')[0]}: the text does not name ${file}`);
    }
  }
});

test('the Chinese pages name the files that change the Chinese website', () => {
  const original = readContent(repository);
  for (const page of names.filter(isChinese)) {
    for (const { file, block, text } of examplesOf(page).filter(({ file }) => file.startsWith('content/') && file.endsWith('.toml'))) {
      const translation = parse(original[file.replace('content/', 'content_zh/')] ?? '');
      const own = settingsOf(translation).filter((name) => settingsOf(parse(text), block && `${block}.`).includes(name));
      assert.deepEqual(own.filter((name) => name !== 'navigation' && name !== 'buttons'), [], `${page}: the example website has these in content_zh/, so this changes only the English pages:\n${text}`);
    }
  }
});

test('links lead to pages and headings that exist', () => {
  for (const [page, text] of Object.entries(pages)) {
    for (const [, target] of withoutCode(text).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^https?:/.test(target)) continue;
      if (/\.(png|svg|jpg|webp)$/.test(target)) {
        assert.ok(fs.existsSync(path.join(wiki, target)), `${page}: ${target}`);
        continue;
      }
      const [name, anchor] = target.split('#');
      assert.ok(names.includes(name || page), `${page} leads to ${target}, and the Wiki needs the name of a page without .md`);
      if (anchor) assert.ok(headings(pages[name || page]).map(anchorOf).includes(anchor), `${page}: there is no heading for ${target}`);
    }
    assert.doesNotMatch(withoutCode(text), /\[\[/, `${page}: the Wiki makes links from double brackets, so put them into code`);
  }
  for (const file of readmes) {
    for (const [, name] of read(file).matchAll(/github\.com\/xyjoey\/PRISM\/wiki\/([^)\s#]+)/g)) assert.ok(names.includes(decodeURI(name)), `${file}: ${name}`);
  }
});

test('both languages have the same pages, headings and examples', () => {
  const partner = (page: string) => pages[page].match(isChinese(page) ? /^\[English\]\(([^)]+)\)/ : /^\*\*English\*\* · \[中文\]\(([^)]+)\)/)?.[1];

  for (const page of names) {
    const other = partner(page);
    assert.ok(other && names.includes(other), `${page}: the first line has to lead to the other language`);
    assert.equal(partner(other), page);
    assert.match(pages._Sidebar, new RegExp(`\\]\\(${page.replace(/[.()]/g, '\\$&')}\\)`), `${page} is not in the sidebar`);

    const outline = (name: string) => ({
      headings: [...pages[name].replace(FENCE, '').matchAll(/^(#+) /gm)].map(([, level]) => level.length),
      examples: examplesOf(name).map(({ language, file }) => `${language} ${path.basename(file)}`),
    });
    assert.deepEqual(outline(page), outline(other), `${page} and ${other}`);
  }
});

// GitHub writes the name of such a file as UTF-8 into a zip only in a way that the unzip of macOS cannot read, unless the file may be run
test('pages with a Chinese name may be run, so that every program can unpack them', { skip: !fs.existsSync(path.join(repository, '.git')) && 'needs git' }, () => {
  const files = execFileSync('git', ['ls-files', '--stage', '-z', 'docs'], { cwd: repository, encoding: 'utf8' }).split('\0');
  assert.deepEqual(files.filter((line) => /[^\0-\x7f]/.test(line) && !line.startsWith('100755')), [], 'run: git add --chmod=+x <file>');
});

test('all commands that the documentation names exist', () => {
  const { scripts } = JSON.parse(read('package.json'));
  const texts = [...Object.values(pages), ...readmes.map(read)].join('\n');
  const usage = execFileSync(process.execPath, ['engine/cli.mjs'], { cwd: repository, encoding: 'utf8' });

  for (const [, name, option] of texts.matchAll(/npm run ([a-z:]+)(?:.* -- (?:\S+ )?(--[a-z-]+))?/g)) {
    assert.ok(Object.hasOwn(scripts, name), `npm run ${name}`);
    if (option) assert.ok(usage.includes(option), `npm run ${name} -- ${option}`);
  }
  for (const [, name] of texts.matchAll(/node engine\/cli\.mjs ([a-z]+)/g)) assert.match(usage, new RegExp(`engine/cli\\.mjs ${name}\\b`));
});
