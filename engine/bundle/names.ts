import { notesAbout, type Note } from './notes.ts';

/** Left behind by macOS, Windows and Git. */
const JUNK = /(^|\/)(__MACOSX|\.git)\/|(^|\/)(\.DS_Store|\._[^/]*|Thumbs\.db|desktop\.ini)$/i;

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
// eslint-disable-next-line no-control-regex
const FORBIDDEN = /[<>:"|?*\u0000-\u001f]|[. ]$/;

export const isJunk = (path: string) => JUNK.test(path);

/** The path with "/" between its parts, or nothing if it could lead out of the folder. */
export function safePath(name: string): string | undefined {
  const path = name.replace(/\\/g, '/').normalize('NFC');
  // eslint-disable-next-line no-control-regex
  if (/^\/|^[a-z]:|[\u0000-\u001f\u007f]/i.test(path)) return undefined;

  const parts = path.split('/').filter((part) => part !== '' && part !== '.');
  return parts.length > 0 && !parts.includes('..') ? parts.join('/') : undefined;
}

const isWindowsName = (path: string) => !path.split('/').some((part) => RESERVED.test(part) || FORBIDDEN.test(part));

/** Names that get lost on some computers. */
export function checkNames(paths: string[]): Note[] {
  const groups = new Map<string, string[]>();
  for (const path of paths) groups.set(path.toLowerCase(), [...(groups.get(path.toLowerCase()) ?? []), path]);

  return notesAbout({
    'windows-names': paths.filter((path) => !isWindowsName(path)),
    'same-names': [...groups.values()].filter((group) => group.length > 1).flat(),
  });
}
