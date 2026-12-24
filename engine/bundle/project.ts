import { readFrontMatter } from '../edit/front-matter.ts';
import { isOn } from '../edit/is-on.ts';

/** The files of the user, by path from the project folder. */
export interface Project {
  /** Text that the engine reads, such as "content/config.toml" */
  files: Record<string, string>;
  /** All other files, such as "public/photo.jpg" */
  binaries: Record<string, Uint8Array>;
}

const USER_FILE = /^(content(_[\w-]+)?|public|custom)\/./;
const CONTENT_FILE = /^content(_[\w-]+)?\/./;
const CONTENT_TEXT = /^content(_[\w-]+)?\/.*\.(toml|md|bib|html|css)$/;

export const isUserFile = (path: string) => USER_FILE.test(path);
export const isContentFile = (path: string) => CONTENT_FILE.test(path);
export const isContentText = (path: string) => CONTENT_TEXT.test(path);

function isDraft(text: string): boolean | undefined {
  const settings = readFrontMatter(text);
  if (settings.ok && Object.keys(settings.data).length > 0) return 'draft' in settings.data ? isOn(settings.data.draft) : undefined;

  // Settings with a mistake in them should not make a draft public
  const written = /^\uFEFF?(---|\+\+\+)/.test(text) ? text.match(/^\s*draft\s*[:=]\s*["']?([\w-]+)/m)?.[1] : undefined;
  return isOn(written) || undefined;
}

/** Texts that are not published. A translation follows the original unless it says something else. */
export function findDrafts(files: Record<string, string>): string[] {
  return Object.keys(files).filter((path) => {
    if (!path.endsWith('.md')) return false;
    const original = path.replace(/^content_[^/]+/, 'content');
    return isDraft(files[path]) ?? (original !== path && Object.hasOwn(files, original) && isDraft(files[original]));
  });
}

const PUBLIC = 'public/';

/** Files in public/ by path from there, which is also their address on the website. */
export const publicFiles = ({ binaries }: Project): Record<string, Uint8Array> =>
  Object.fromEntries(Object.entries(binaries).filter(([path]) => path.startsWith(PUBLIC)).map(([path, bytes]) => [path.slice(PUBLIC.length), bytes]));

/** All files as they are stored on a disk. */
export function projectBytes({ files, binaries }: Project): Record<string, Uint8Array> {
  const encoder = new TextEncoder();
  return Object.fromEntries([...Object.entries(files).map(([path, text]) => [path, encoder.encode(text)]), ...Object.entries(binaries)]);
}

/**
 * The project with one spelling for each file name. macOS can store "ü" as "u" with two dots after it,
 * which looks the same but is another address on a web server. Links in the texts follow their files.
 */
export function withPlainNames({ files, binaries }: Project): Project {
  const plain = <T>(entries: Record<string, T>) => Object.fromEntries(Object.entries(entries).map(([path, content]) => [path.normalize('NFC'), content]));
  const names = new Set(Object.keys(binaries).flatMap((path) => path.split('/')).map((name) => name.normalize('NFC')));
  const changes = [...names].flatMap((name) => {
    const other = name.normalize('NFD');
    return other === name ? [] : [[other, name], [encodeURIComponent(other), encodeURIComponent(name)]];
  });
  const withLinks = (text: string) => changes.reduce((all, [from, to]) => all.replaceAll(from, to), text);

  return { files: Object.fromEntries(Object.entries(plain(files)).map(([path, text]) => [path, withLinks(text)])), binaries: plain(binaries) };
}
