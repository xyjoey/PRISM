// The online Builder as static files, for any web host.
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
import { builderBuild, engineFiles, exampleSite } from '../builder/server/build.ts';
import { buildEngine } from './build.ts';
import { UserError } from './user-error.ts';

const engineFolder = path.resolve(import.meta.dirname, '..');
const HEADERS = '_headers';

export async function writeOnline(out: string): Promise<string> {
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0 && !fs.existsSync(path.join(out, HEADERS))) {
    throw new UserError(`${out} contains files that PRISM did not make, so nothing was changed there. Choose a new or empty folder.`);
  }
  await build(builderBuild(out, [exampleSite(path.dirname(engineFolder)), engineFiles(await buildEngine())]));
  fs.copyFileSync(path.join(engineFolder, 'online', HEADERS), path.join(out, HEADERS));

  return out;
}
