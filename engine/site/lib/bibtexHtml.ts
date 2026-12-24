// Publishers and databases put HTML into titles and abstracts. This turns it into the LaTeX that means the same.
const COMMANDS: Record<string, string> = {
  i: 'textit', em: 'textit', italic: 'textit', b: 'textbf', strong: 'textbf', bold: 'textbf', sub: 'textsubscript', sup: 'textsuperscript', sc: 'textsc', scp: 'textsc',
};
const ENTITIES: Record<string, string> = { amp: '\\&', lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ' };

const ATTRIBUTES = String.raw`(?:\s+[\w:-]+="[^"]*")*\s*`;
const STYLED = new RegExp(`<((?:jats:)?(${Object.keys(COMMANDS).join('|')}))${ATTRIBUTES}>([^]*?)</\\1>`, 'gi');
const LINE_END = /<\/(?:jats:)?(?:p|title)>|<br\s*\/?>/gi;
const OTHERS = new RegExp(`</?(?:i|em|b|strong|u|sub|sup|scp?|tt|span|p|(?:jats|mml):[\\w-]+)${ATTRIBUTES}/?>`, 'gi');

const withCommands = (text: string): string => text.replace(STYLED, (_, _tag, name: string, inside: string) => `\\${COMMANDS[name.toLowerCase()]}{${withCommands(inside)}}`);

export function htmlToLatex(value: string): string {
  const text = value.replace(/\\?&(?:amp;)?(\w+);/g, (written, name: string) => ENTITIES[name] ?? written);
  // "<p>" alone is the mean of p
  return /<\/\w|<br\b/i.test(text) ? withCommands(text).replace(LINE_END, '\n\n').replace(OTHERS, '') : text;
}
