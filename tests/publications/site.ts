// Draws the pages of a small site with the real engine.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';
import { renderBuild } from '../../engine/node/vite-config.ts';
import type { PaperListOptions } from '../../engine/site/types/page.ts';
import type { Publication } from '../../engine/site/types/publication.ts';

export const temporaryFolder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-test-'));
process.on('exit', () => fs.rmSync(temporaryFolder, { recursive: true, force: true }));

Object.assign(process.env, { NODE_ENV: 'production' });
await build({ ...renderBuild(path.join(temporaryFolder, 'render')), logLevel: 'error' });
export const { generate } = (await import(pathToFileURL(path.join(temporaryFolder, 'render/render.js')).href)) as typeof import('../../engine/site/render.tsx');

export const publicationsPage = `
type = "publication"
title = "Publications"
source = "publications.bib"
`;

const aboutPage = `
type = "about"
title = "About"
[[sections]]
id = "papers"
type = "publications"
filter = "selected"
`;

export const config = `
[site]
title = "Example"
description = "Example"
favicon = "/favicon.svg"
last_updated = "2025"
[author]
name = "Jiale Liu"
title = "Student"
institution = "Example"
avatar = "/bio.jpg"
[social]
[features]
enable_one_page_mode = false
[i18n]
enabled = true
locales = ["en", "zh"]
default_locale = "en"
[[navigation]]
title = "About"
type = "page"
target = "about"
href = "/"
[[navigation]]
title = "Publications"
type = "page"
target = "publications"
href = "/publications"
`;

export const site = { 'content/config.toml': config, 'content/about.toml': aboutPage, 'content/publications.toml': publicationsPage };

/** Draws the small site with the given files added or replaced. */
export function drawSite(files: Record<string, string>) {
  const warnings: string[] = [];
  const pages = generate({ ...site, ...files }, { scripts: [], styles: [] }, { onWarning: (message) => warnings.push(message) });

  const list = pages['publications/index.html'].split('<script id="prism-data"')[0];
  const home = pages['index.html'].split('<script id="prism-data"')[0];
  // The default language has no folder
  const data = (page: string, locale?: string) => JSON.parse((pages[`${locale}/${page}/index.html`] ?? pages[`${page}/index.html`]).match(/<script id="prism-data" type="application\/json">([^<]*)<\/script>/)![1]);

  return {
    pages,
    /** Markup of the list of papers, and of the selected papers on the homepage */
    list: list.slice(list.indexOf('<div class="card-list">'), list.indexOf('</main>')),
    home: home.slice(home.indexOf('<div class="card-list card-list-small">'), home.indexOf('</section>')),
    /** The default language, unless another one is named */
    papers: (locale?: string, page = 'publications') => data(page, locale).props.blocks[0].publications as Publication[],
    options: (locale?: string) => data('publications', locale).props.blocks[0].options as PaperListOptions,
    warnings,
  };
}

/** Draws a site with one paper that has the given fields. */
export function drawPaper(fields: string, files: Record<string, string> = {}, type = 'article') {
  const result = drawSite({ 'content/publications.bib': `@${type}{key, title = {Title}, author = {Jiale Liu}, year = {2025}, ${fields}}`, ...files });
  return { ...result, paper: result.papers()[0], paperZh: result.papers('zh')[0] };
}
