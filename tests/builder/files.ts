import fs from 'node:fs';
import path from 'node:path';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { readProject } from '../../engine/builder/server/project-folder.ts';
import { checkContent, type Issue } from '../../engine/schema/index.ts';
import { files, publicFiles } from '../schema/example-site.ts';

const toAssets = (sizes: Record<string, number>) => Object.fromEntries(Object.entries(sizes).map(([name, size]) => [name, { size }]));

/** The small website of the schema tests, in two languages. */
export const example: ProjectFiles = { texts: files, assets: toAssets(Object.fromEntries(Object.entries(publicFiles).map(([name, size]) => [`public/${name}`, size]))) };

/** The website that a new user starts with. */
export function readTemplate(): ProjectFiles {
  const root = path.resolve(import.meta.dirname, '../..');
  const { texts, assets } = readProject(fs.realpathSync(root));
  return { texts, assets: toAssets(assets) };
}

/** Errors and warnings that the check finds, in short */
export function problemsIn({ texts, assets }: ProjectFiles): string[] {
  const inPublic = Object.fromEntries(Object.entries(assets).map(([name, { size }]) => [name.slice('public/'.length), size]));
  return checkContent(texts, { publicFiles: inPublic }).filter(({ severity }: Issue) => severity !== 'hint').map(({ code, file, params }: Issue) => `${file} ${code} ${JSON.stringify(params)}`);
}
