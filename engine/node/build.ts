import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { build, type InlineConfig, type Manifest } from 'vite';
import { composeLetters } from '../site/lib/letters.ts';
import { isInside, isUserFile, listFiles, readContent } from './content.ts';
import { explainOwnError, ownSections, ownSectionsPlugin } from './own-sections.ts';
import { readPictures } from './pictures.ts';
import { UserError } from './user-error.ts';
import { ASSET_FOLDER, CACHE_FOLDER, clientBuild, MATH_FOLDER, renderBuild } from './vite-config.ts';

export interface BuildOptions {
  /** Project folder with content/ and public/ */
  root: string;
  out: string;
  base: string;
}

/** "my-repo", "/my-repo" and "https://me.github.io/my-repo" all mean "/my-repo/". */
export function normalizeBase(value: string): string {
  const pathname = /^https?:\/\//.test(value) ? new URL(value).pathname : value;
  const trimmed = pathname.replace(/^\/+|\/+$/g, '');
  if (/[:\\]/.test(trimmed)) {
    // Git Bash on Windows turns "/my-repo/" into "C:/Program Files/Git/my-repo/"
    throw new UserError(`"${value}" cannot be used as the base path. Write it without the first slash, for example: --base my-repo`);
  }

  return trimmed ? `/${trimmed}/` : '/';
}

function siteUrl(root: string): string {
  try {
    const { site } = parse(fs.readFileSync(path.join(root, 'content/config.toml'), 'utf8')) as { site?: { url?: string } };
    if (!site?.url) return '';
    return /^https?:\/\//.test(site.url) ? site.url : `https://${site.url}`;
  } catch {
    // The check reports a missing or broken file
    return '';
  }
}

/** Folder that the site is served from: the option, then PRISM_BASE, then [site] url in content/config.toml. */
export function siteBase(root: string, option = process.env.PRISM_BASE): string {
  return normalizeBase(option ?? siteUrl(root));
}

/**
 * Compiles the engine, with the components in custom/sections/ if the project folder is given. Without them, the engine
 * is the same for all websites. Each run uses a folder of its own, so that several can run at the same time.
 */
export async function buildEngine(root?: string) {
  fs.mkdirSync(CACHE_FOLDER, { recursive: true });
  const folder = fs.mkdtempSync(path.join(CACHE_FOLDER, 'build-'));
  const client = path.join(folder, 'client');
  const render = path.join(folder, 'render');
  Object.assign(process.env, { NODE_ENV: 'production' });

  const own = root !== undefined && ownSections(root).size > 0 ? root : undefined;
  const explain = (error: unknown, drawn?: string) => {
    const problem = own && explainOwnError(own, error, drawn);
    return problem ? new UserError(problem.text, { cause: error }) : error;
  };
  // The error itself says what is wrong, so Vite does not have to print it too
  const withOwn = (config: InlineConfig): InlineConfig => (own ? { ...config, logLevel: 'silent', plugins: [config.plugins, ownSectionsPlugin(own)] } : config);
  const renderer = renderBuild(render);
  // Lets errors name the line in the owner's file
  if (own) {
    renderer.build!.sourcemap = 'inline';
    process.setSourceMapsEnabled(true);
  }

  try {
    await Promise.all([build(withOwn(clientBuild(client))), build(withOwn(renderer))]);

    const manifest: Manifest = JSON.parse(fs.readFileSync(path.join(client, 'manifest.json'), 'utf8'));
    const entries = Object.values(manifest).filter((chunk) => chunk.isEntry);
    const entry = entries.find(({ file }) => file.endsWith('.js'))!;
    const math = entries.find(({ file }) => file.endsWith('.css'))!;
    const { generate, takeUnfinished } = (await import(pathToFileURL(path.join(render, 'render.js')).href)) as typeof import('../site/render.tsx');
    const files = listFiles(client).filter((file) => file !== 'manifest.json');

    return {
      generate: ((...args) => {
        try {
          return generate(...args);
        } catch (error) {
          throw explain(error, takeUnfinished());
        }
      }) as typeof generate,
      /** Contents of the script, style and font files, by path from the site root */
      files: Object.fromEntries(files.map((file) => [file, fs.readFileSync(path.join(client, file))])),
      components: own ? [...ownSections(own).keys()] : [],
      assets: { scripts: [entry.file], styles: entry.css ?? [], math: [math.file] },
    };
  } catch (error) {
    throw explain(error);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

export type Engine = Awaited<ReturnType<typeof buildEngine>>;

/** Empties the output folder, but only when nothing in it can belong to the user. */
function clearOutput(root: string, out: string) {
  const advice = 'Choose a new or empty folder, for example: npm run build -- --out my-site';
  const stats = fs.statSync(out, { throwIfNoEntry: false });
  const places = stats ? [out, fs.realpathSync(out)] : [out];
  if (places.some((place) => place === root || isInside(place, root) || isUserFile(root, place))) {
    throw new UserError(`The website cannot go into ${out}, because your own files are there. ${advice}`);
  }
  if (!stats) return;
  if (!stats.isDirectory()) throw new UserError(`${out} is a file, so the website cannot go there. ${advice}`);

  // A .git folder stays, for people who publish the output folder itself
  const names = fs.readdirSync(out).filter((name) => name !== '.git');
  const assets = path.join(out, ASSET_FOLDER);
  const madeByPrism =
    (fs.existsSync(assets) && fs.readdirSync(assets).some((name) => /^site-.+\.js$/.test(name))) ||
    // PRISM 1.x wrote its website to the same place
    (out === path.join(root, 'out') && names.includes('_next'));

  if (!madeByPrism && names.some((name) => name !== '.DS_Store')) {
    throw new UserError(`${out} contains files that PRISM did not make, so nothing was changed there. ${advice}`);
  }
  for (const name of names) fs.rmSync(path.join(out, name), { recursive: true, force: true });
}

/** Writes the finished website to the output folder. */
export function writeSite(engine: Engine, { root, out, base }: BuildOptions): string[] {
  const pages = engine.generate(readContent(root), engine.assets, { base, pictures: readPictures(root) });
  const publicFolder = path.join(root, 'public');
  const target = (file: string) => path.join(out, file);

  for (const file of Object.keys(pages)) {
    const address = path.posix.dirname(file);
    if (!isInside(out, target(file))) {
      throw new UserError(`The page address "${address}" leads out of the website. Change it in content/config.toml.`);
    }
    if (fs.statSync(path.join(publicFolder, address), { throwIfNoEntry: false })?.isFile()) {
      throw new UserError(`public/${address} has the same name as a page. Rename the file or the page.`);
    }
  }
  clearOutput(root, out);

  const write = (file: string, content: string | Uint8Array) => {
    fs.mkdirSync(path.dirname(target(file)), { recursive: true });
    fs.writeFileSync(target(file), content);
  };
  const [mathStyle] = engine.assets.math;
  const hasMath = Object.values(pages).some((page) => page.includes(mathStyle));
  for (const [file, content] of Object.entries(engine.files)) {
    if (hasMath || !file.startsWith(MATH_FOLDER)) write(file, content);
  }

  for (const file of listFiles(publicFolder)) {
    const copy = target(composeLetters(file));
    fs.mkdirSync(path.dirname(copy), { recursive: true });
    // Clones instead of copying where the disk can do that
    fs.copyFileSync(path.join(publicFolder, file), copy, fs.constants.COPYFILE_FICLONE);
  }

  for (const [file, html] of Object.entries(pages)) {
    // The owner's own robots.txt or sitemap.xml counts
    if (!file.endsWith('.html') && fs.existsSync(target(file))) continue;
    if (fs.existsSync(target(file))) console.warn(`public/${file} is left out, because PRISM makes a page with the same name.`);
    write(file, html);
  }
  // Tells GitHub Pages to publish the files as they are
  write('.nojekyll', '');

  return Object.keys(pages).filter((file) => file.endsWith('.html'));
}
