// A project with its own copy of the engine, as everybody has who uses PRISM.
import fs from 'node:fs';
import path from 'node:path';
import { makeProject, repository } from '../node/project.ts';

export function makeCopy(): string {
  const root = makeProject();
  for (const name of ['engine', 'package.json']) fs.cpSync(path.join(repository, name), path.join(root, name), { recursive: true, mode: fs.constants.COPYFILE_FICLONE });
  // "junction" needs no special rights on Windows
  fs.symlinkSync(fs.realpathSync(path.join(repository, 'node_modules')), path.join(root, 'node_modules'), 'junction');

  return root;
}
