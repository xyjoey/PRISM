// Small websites in temporary folders, so that the tests do not depend on what is in content/.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const repository = path.resolve(import.meta.dirname, '../..');

const files = {
  'content/config.toml': `[site]
title = "Ada Lovelace"
description = "Notes on the Analytical Engine."
favicon = "/favicon.svg"

[author]
name = "Ada Lovelace"
title = "Mathematician"
institution = "University of Example"
avatar = "/ada.svg"

[social]
email = "ada@example.com"

[features]
enable_likes = false

[[navigation]]
title = "About"
type = "page"
target = "about"
href = "/"

[[navigation]]
title = "CV"
type = "page"
target = "cv"
href = "/cv"
`,
  'content/about.toml': `type = "about"
title = "About"

[[sections]]
id = "about"
type = "markdown"
source = "bio.md"
title = "About"
`,
  'content/bio.md': 'I write programs for the Analytical Engine.\n',
  'content/cv.toml': 'type = "text"\ntitle = "CV"\nsource = "cv.md"\n',
  'content/cv.md': '## Education\n\nTaught at home.\n',
  'public/favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
  'public/ada.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>\n',
};

export function write(root: string, file: string, text: string) {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
}

export const read = (root: string, file: string) => fs.readFileSync(path.join(root, file), 'utf8');

export function replace(root: string, file: string, from: string, to: string) {
  const text = read(root, file);
  if (!text.includes(from)) throw new Error(`${file} does not contain ${from}`);
  write(root, file, text.replace(from, to));
}

const temporary = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'prism-test-')));
process.on('exit', () => fs.rmSync(temporary, { recursive: true, force: true }));

/** An empty folder, removed after the tests of a file. */
export const makeFolder = () => fs.mkdtempSync(path.join(temporary, 'folder-'));

/** A project, inside an otherwise empty folder. */
export function makeProject(name = 'site'): string {
  const folder = path.join(makeFolder(), name);
  for (const [file, text] of Object.entries(files)) write(folder, file, text);

  return folder;
}

export interface Result {
  code: number | null;
  output: string;
}

/** Runs a command as npm does, in the project folder. */
export async function prism(root: string, args: string[], env: Record<string, string> = {}, cli = path.join(repository, 'engine/cli.mjs')): Promise<Result> {
  const child = spawn(process.execPath, [cli, ...args], { cwd: root, env: { ...process.env, PRISM_BASE: undefined, GITHUB_ACTIONS: undefined, ...env } });
  let output = '';
  child.stdout.on('data', (data) => (output += data));
  child.stderr.on('data', (data) => (output += data));
  const code = await new Promise<number | null>((resolve) => child.on('close', resolve));

  return { code, output };
}
