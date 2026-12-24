// Draws the pages of a small site in two languages with the real engine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { renderBuild } from '../../engine/node/vite-config.ts';
import type { GenerateOptions } from '../../engine/site/render.tsx';
import type { PostContent, PostData, PostListData } from '../../engine/site/types/post.ts';

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-test-'));
process.on('exit', () => fs.rmSync(folder, { recursive: true, force: true }));

Object.assign(process.env, { NODE_ENV: 'production' });
await build({ ...renderBuild(folder), logLevel: 'error' });
const { generate } = (await import(pathToFileURL(path.join(folder, 'render.js')).href)) as typeof import('../../engine/site/render.tsx');

const config = `
[site]
title = "Ada"
description = "Notes"
url = "https://ada.example.org/home"
[author]
name = "Ada Lovelace"
[social]
[features]
[i18n]
enabled = true
locales = ["en", "zh"]
default_locale = "en"
labels = { en = "English", zh = "中文" }
[[navigation]]
title = "CV"
type = "page"
target = "cv"
href = "/cv"
[[navigation]]
title = "Notes"
type = "page"
target = "notes"
href = "/notes"
`;

const site = {
  'content/config.toml': config,
  'content/about.toml': 'type = "about"\n',
  'content/cv.toml': 'type = "text"\ntitle = "CV"\nsource = "cv.md"\n',
  'content/cv.md': 'Text',
  'content/notes.toml': 'type = "blog"\ntitle = "Notes"\nsource = "posts"\n',
};

export const assets = { scripts: ['site.js'], styles: ['site.css'], math: ['math.css'] };

/** Draws the site with the given files added or replaced. */
export function drawSite(files: Record<string, string> = {}, options: GenerateOptions = {}) {
  const { warn } = console;
  const warnings: string[] = [];
  console.warn = (message: string) => warnings.push(message);
  try {
    return { pages: generate({ ...site, ...files }, assets, options), warnings };
  } finally {
    console.warn = warn;
  }
}

/** The files that every site here has */
drawSite.site = site;

const propsOf = (page: string) => JSON.parse(page.match(/<script id="prism-data" type="application\/json">([^<]*)<\/script>/)![1]).props;

/** The HTML of a Markdown text on the page /cv/, as visitors get it. */
export function drawMarkdown(text: string, options?: GenerateOptions): string {
  const { pages } = drawSite({ 'content/cv.md': text }, options);
  return pages['cv/index.html'].match(/<div class="markdown[^"]*">([^]*)<\/div><\/div><\/section>/)![1];
}

/** The HTML of a Markdown text in a post. */
export const drawPost = (text: string, options?: GenerateOptions): string =>
  drawBlog({ 'a.md': `---\ntitle: A\ndate: 2025-01-01\n---\n${text}` }, options).text('a').html.trim();

/** A blog with the given posts, by their paths in content/ or content_zh/, and with other files if a test needs them. */
export function drawBlog(posts: Record<string, string>, options?: GenerateOptions, others: Record<string, string> = {}) {
  const files = Object.fromEntries(Object.entries(posts).map(([file, text]) => [file.startsWith('zh:') ? `content_zh/posts/${file.slice(3)}` : `content/posts/${file}`, text]));
  const { pages, warnings } = drawSite({ ...files, ...others }, options);
  const props = (address: string, locale: string) => propsOf(pages[`${locale === 'en' ? '' : `${locale}/`}notes/${address}index.html`]);

  return {
    pages,
    warnings,
    /** Addresses of all pages of the blog */
    addresses: Object.keys(pages).filter((file) => file.startsWith('notes/') && file.endsWith('index.html')).map((file) => file.replace(/^notes\/|\/?index\.html$/g, '')).sort(),
    list: (address = '', locale = 'en') => props(address, locale) as PostListData,
    post: (address: string, locale = 'en') => props(`${address}/`, locale).post as PostData,
    text: (address: string, locale = 'en') => props(`${address}/`, locale).content as PostContent,
  };
}
