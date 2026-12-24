// Which files belong to PRISM, and how to tell whether the owner of a website has changed them.

/** Files by their path from the project folder */
export type Files = Record<string, Uint8Array>;

export const ENGINE = 'engine/';

/** What earlier versions of PRISM looked like. engine/node/release.ts writes it into every release. */
export const KNOWN = 'engine/upgrade/known.json';

/** PRISM's files outside of its folder. Everything else, such as the README, stays as it is. */
const BESIDE_ENGINE = /^(tests\/.+|docs\/(wiki\/.+|reference\.ts)|\.github\/(workflows\/[^/]+\.ya?ml|publish-wiki\.sh)|AGENTS\.md|CLAUDE\.md|CHANGELOG\.md|tsconfig\.json|eslint\.config\.mjs|\.nvmrc|\.gitignore|\.gitattributes)$/;

export const isFromPrism = (path: string) => path.startsWith(ENGINE) || BESIDE_ENGINE.test(path);

/** The engine and its manual always have the same version. Other files stay if the owner has changed them. */
export const isAlwaysReplaced = (path: string) => path.startsWith(ENGINE) || path.startsWith('docs/');

export interface Known {
  /** The version that this list came with */
  version: string;
  /** For each file, the ids of all its versions */
  files: Record<string, string[]>;
  /** All commands and version ranges that PRISM has written into package.json */
  scripts: Record<string, string[]>;
  dependencies: Record<string, string[]>;
}

const ID_LENGTH = 10;
export const shortId = (id: string) => id.slice(0, ID_LENGTH);

/** Git on Windows can store text with other line ends. */
function withPlainLineEnds(bytes: Uint8Array): Uint8Array {
  if (bytes.includes(0) || !bytes.includes(13)) return bytes;
  return new TextEncoder().encode(new TextDecoder().decode(bytes).replaceAll('\r\n', '\n'));
}

/** The id that git gives to a file, so that the history of the repository can be used as it is. */
export async function fileId(content: Uint8Array): Promise<string> {
  const bytes = withPlainLineEnds(content);
  const head = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const all = new Uint8Array(head.length + bytes.length);
  all.set(head);
  all.set(bytes, head.length);
  const digest = await crypto.subtle.digest('SHA-1', all);

  return shortId([...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
}

function readKnown(files: Files): Partial<Known> {
  try {
    return JSON.parse(new TextDecoder().decode(files[KNOWN]));
  } catch {
    return {};
  }
}

const join = (lists: Array<Record<string, string[]> | undefined>) => {
  const all: Record<string, string[]> = {};
  for (const list of lists) for (const [name, values] of Object.entries(list ?? {})) all[name] = [...(Object.hasOwn(all, name) ? all[name] : []), ...values];
  return all;
};

/** What the installed version and the next one know together. The newer list is the longer one. */
export function knownBy(...versions: Files[]): Omit<Known, 'version'> {
  const lists = versions.map(readKnown);
  return { files: join(lists.map(({ files }) => files)), scripts: join(lists.map(({ scripts }) => scripts)), dependencies: join(lists.map(({ dependencies }) => dependencies)) };
}
