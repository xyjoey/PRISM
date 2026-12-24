// Puts the owner's components from custom/sections/ into the engine, and says where their mistakes are.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'smol-toml';
import { normalizePath, type Plugin } from 'vite';
import { componentOf } from '../schema/components.ts';
import { isInside, listFiles, readContent } from './content.ts';

/** The file that lists the components. It is empty in the engine that all websites share. */
export const SECTION_LIST = normalizePath(path.resolve(import.meta.dirname, '../site/lib/ownSections.ts'));

/** Files of the components that sections in the content name. Others can be unfinished, or parts and tests of them. */
export function ownSections(root: string): Map<string, string> {
  const files = listFiles(path.join(root, 'custom')).map((file) => `custom/${file}`).filter((file) => componentOf(file));
  if (files.length === 0) return new Map();

  const named = new Set(Object.entries(readContent(root)).flatMap(([file, text]) => (file.endsWith('.toml') ? namesIn(text) : [])));
  return new Map(files.map((file) => [componentOf(file)!, file] as const).filter(([name]) => named.has(name)));
}

function namesIn(text: string): unknown[] {
  try {
    const { sections } = parse(text);
    return Array.isArray(sections) ? sections.map((section) => (section as { component?: unknown } | undefined)?.component) : [];
  } catch {
    // The check reports mistakes in the file
    return [];
  }
}

/** Source text of the list of components. */
export function listSections(root: string, isLeftOut: (name: string) => boolean = () => false): string {
  const sections = [...ownSections(root)].filter(([name]) => !isLeftOut(name));
  const imports = sections.map(([, file], index) => `import section${index} from ${JSON.stringify(normalizePath(path.join(root, file)))};`);
  const entries = sections.map(([name], index) => `${JSON.stringify(name)}: section${index}`);
  return `${imports.join('\n')}\nexport const ownSections = { ${entries.join(', ')} };\n`;
}

/** A line that takes the address of a picture or another file next to it. "?inline" and "?raw" work, because they take its content. */
const FILE_ADDRESS = /^(?!\s*(?:\/\/|\/?\*)).*?(?:\bfrom|\bimport|\bimport\(|\bnew URL\((?=\s*["']\.))\s*(["'])(?!\w+:)([^"'\n?]+\.(?:png|jpe?g|gif|svg|webp|avif|ico|pdf|mp[34]|webm|ogg|wav))(?:\?(?!inline|raw)[^"'\n]*)?\1/m;

/** `list` gives the source text of the list of components. */
export const ownSectionsPlugin = (root: string, list = () => listSections(root)): Plugin => ({
  name: 'prism-own-sections',
  enforce: 'pre',
  load: (id) => (id.split('?')[0] === SECTION_LIST ? list() : undefined),
  transform(code, id) {
    const [module] = id.split('?');
    const found = /\.[jt]sx?$/.test(module) && isInside(path.join(root, 'custom'), module) ? code.match(FILE_ADDRESS) : null;
    if (!found) return undefined;

    // The address would be right in the script, but not in the pages, because they are made in a folder of this computer
    const message = `The website has no address for "${found[2]}". Put the file into public/ and use "/${path.posix.basename(found[2])}" with Image or Link from '@/custom'.`;
    const line = code.slice(0, found.index! + found[0].length).split('\n').length;
    throw Object.assign(new Error(message), { id: module, loc: { file: module, line } });
  },
});

/** What is wrong with a component, for its owner. */
export interface OwnProblem {
  /** Name of the component, if the mistake is in it or happened while it was drawn */
  component?: string;
  /** The file, the line and the mistake */
  text: string;
}

interface BuildError extends Error {
  id?: string;
  loc?: { file?: string; line?: number };
  /** The bundler can report several mistakes at once */
  errors?: BuildError[];
}

const ONLY_IN_BROWSERS = /^(window|document|localStorage|sessionStorage|location|matchMedia|requestAnimationFrame|IntersectionObserver|ResizeObserver) is not defined$/;
/** React's own words, and the number that it has for them in the finished website */
const SUSPENDED = /component suspended while responding|Minified React error #426/;
const NOT_FOUND = /(?:Could not resolve|failed to resolve import|Failed to load url|Cannot find (?:module|package)) ['"]?([^'"\s]+)/;

/** The bundler shows the line with the mistake in a box, such as "[ custom/sections/Map.tsx:3:1 ]" and ' 3 │ import "./gone"' */
const BOX = /\[ [^\]\n]*?(custom\/[^\]\n]+?\.[jt]sx?):(\d+):\d+ \]/;
const QUOTED_IN_BOX = / │ .*?["']([^"'\n]+)["']/;

function explain(message: string): string {
  const missing = message.match(NOT_FOUND)?.[1] ?? (message.includes('Could not load ') ? message.match(QUOTED_IN_BOX)?.[1] : undefined);
  if (missing) {
    return /^[./@]\/|^\.\./.test(missing)
      ? `There is no file "${missing}", so correct the name in this import.`
      : `The package "${missing}" is not installed. Install it with: npm install ${missing.match(/^(@[^/]+\/)?[^/]+/)![0]}`;
  }
  if (/"default" is not exported by/.test(message)) return 'The file has no component to show, so write "export default" in front of its function.';

  if (SUSPENDED.test(message)) return 'The component waits for something while it is drawn, as with use() or lazy(). Load data in useEffect() instead, or put <Suspense> around that part.';

  const name = message.match(ONLY_IN_BROWSERS)?.[1];
  if (name) return `${message}. Pages are made before a browser opens them, so use "${name}" only inside useEffect() or after a click.`;

  return message.replace(/^(?:Error: )?(?:Transform failed with .*\s+)?(?:\[[\w:-]+\] )*/, '').split('\n')[0];
}

/** Turns an error into a text for the owner if custom/ is the reason. `drawn` is the component that was being drawn. */
export function explainOwnError(root: string, error: unknown, drawn?: string): OwnProblem | undefined {
  const folders = [root, fs.realpathSync(root)].map((folder) => `${normalizePath(folder)}/custom/`);
  /** A path in custom/ and the line behind it, as in "/me/site/custom/sections/Map.tsx:12:5" */
  const find = (text = '') => {
    const plain = text.replaceAll('\\', '/');
    const start = folders.map((folder) => plain.indexOf(folder) + folder.length).find((end, index) => end >= folders[index].length);
    const [, file, line] = (start === undefined ? null : plain.slice(start).match(/^([^?:'"()\n]+?\.[jt]sx?)(?:\?[^:]*)?(?::(\d+))?/)) ?? [];
    return file ? { file: `custom/${file}`, line: Number(line) || undefined } : undefined;
  };

  const { errors = [] } = error as BuildError;
  for (const one of [...errors, error as BuildError]) {
    const inFile = find(one.loc?.file) ?? find(one.id) ?? find(one.message);
    const [, boxed, line] = one.message.match(BOX) ?? [];
    const withoutDefault = one.message.match(/"default" is not exported by "[^"]*?(custom\/[^"]+)"/)?.[1];
    const file = withoutDefault ?? inFile?.file ?? boxed;
    if (file) return describe({ file, line: withoutDefault ? undefined : one.loc?.line ?? inFile?.line ?? (Number(line) || undefined) }, one.message, drawn);
  }

  const frame = (error as Error).stack?.split('\n').map(find).find((place) => place);
  if (!frame && !drawn && SUSPENDED.test((error as Error).message)) return { text: `${[...ownSections(root).values()].join(' or ')}: ${explain((error as Error).message)}` };
  if (!frame && !drawn) return undefined;
  const { name, message } = error as Error;
  if (frame) return describe(frame, message, drawn);
  // React draws the parts of a component after the component itself, so the line is not known
  const text = name === 'TypeError' ? `Icon, Link or another part in it got something else than it needs, and "npm run typecheck" shows the line. (${message})` : message;
  return describe({ file: ownSections(root).get(drawn!) ?? `custom/sections/${drawn}.tsx` }, text, drawn);
}

const describe = ({ file, line }: { file: string; line?: number }, message: string, drawn?: string): OwnProblem =>
  ({ component: drawn ?? componentOf(file), text: `${file}${line ? `, line ${line}` : ''}: ${explain(message)}` });
