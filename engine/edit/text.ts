export interface Range {
  start: number;
  end: number;
}

export interface TextEdit extends Range {
  text: string;
}

/** What starts a comment. */
type Mark = '#' | '%';

/** Sets the byte order mark and a missing last newline aside, so that every line ends in one. */
export function openText(source: string) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const body = source.slice(bom.length);
  const newline = /\r\n|\n|\r/.exec(body)?.[0] ?? '\n';
  const unfinished = body !== '' && !/[\r\n]$/.test(body);

  return {
    text: unfinished ? body + newline : body,
    newline,
    close: (text: string) => bom + (unfinished ? text.replace(/(\r\n|\n|\r)$/, '') : text),
  };
}

export function lineStart(text: string, at: number): number {
  let start = text[at] === '\n' && text[at - 1] === '\r' ? at - 1 : at;
  while (start > 0 && text[start - 1] !== '\n' && text[start - 1] !== '\r') start--;
  return start;
}

/** The end of the line at this position, its line ending included. */
export function lineEnd(text: string, at: number): number {
  let end = at;
  while (end < text.length && text[end] !== '\n' && text[end] !== '\r') end++;
  if (text[end] === '\r' && text[end + 1] === '\n') end++;
  return Math.min(end + 1, text.length);
}

/** The start of the line above; `start` is the start of a line itself. */
function lineAbove(text: string, start: number): number {
  return lineStart(text, start - (text.slice(start - 2, start) === '\r\n' ? 2 : 1));
}

export function isBlank(text: string): boolean {
  return text.trim() === '';
}

export function withNewline(text: string, newline: string): string {
  return text.replace(/\r\n|\n|\r/g, newline);
}

/** Where the blank lines above this line start. */
function blankAbove(text: string, start: number): number {
  let at = start;
  while (at > 0) {
    const above = lineAbove(text, at);
    if (!isBlank(text.slice(above, at))) break;
    at = above;
  }
  return at;
}

/** Where the blank lines below this line end. */
function blankBelow(text: string, end: number): number {
  let at = end;
  while (at < text.length && isBlank(text.slice(at, lineEnd(text, at)))) at = lineEnd(text, at);
  return at;
}

const BLANK_LINES = /^([ \t]*(\r\n|\n|\r))+/;

/** Applies edits that were all worked out on the given text. Cuts may overlap; text inserted into a cut stays. */
export function applyEdits(text: string, edits: TextEdit[]): string {
  let result = '';
  let at = 0;

  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    if (edit.start > at) result += text.slice(at, edit.start);
    result += edit.text;
    at = Math.max(at, edit.end);
  }

  result += text.slice(at);
  return BLANK_LINES.test(text) ? result : result.replace(BLANK_LINES, '');
}

/** Removes whole lines, and the blank lines on the side that has fewer of them. */
export function cutLines(text: string, { start, end }: Range): TextEdit {
  const above = blankAbove(text, start);
  const below = blankBelow(text, end);

  if (above === 0) return { start, end: below, text: '' };
  if (below === text.length || start - above <= below - end) return { start: above, end, text: '' };
  return { start, end: below, text: '' };
}

/** `#:schema` lines are instructions for editors and belong to the file, not to what follows. */
function isComment(line: string, mark: string): boolean {
  const content = line.trimStart();
  return content.startsWith(mark) && !content.startsWith('#:');
}

/** Entries that the author has switched off. Notes can start with a bracket too, such as `# [TODO] ask Anna`. */
const switchedOff = {
  // "# [[news]]" with "# date =" in the next line
  '#': /[ \t]*#[# \t]*\[\[?[\w."' -]+\]\]?[ \t]*(#.*)?(\r\n|\n|\r)[ \t]*#[# \t]*[\w."'-]+[ \t]*=/y,
  // "% @article{"
  '%': /[ \t]*%[% \t]*@\w+[ \t]*[{(]/y,
};

function isSwitchedOff(text: string, lineStart: number, mark: Mark): boolean {
  switchedOff[mark].lastIndex = lineStart;
  return switchedOff[mark].test(text);
}

/** Includes the comment lines right above, unless they are an entry of their own that is switched off. */
export function withCommentsAbove(text: string, start: number, mark: Mark): number {
  let at = start;
  while (at > 0) {
    const above = lineAbove(text, at);
    if (isSwitchedOff(text, above, mark)) return start;
    if (!isComment(text.slice(above, at), mark)) break;
    at = above;
  }
  return at;
}

/** Includes the comment lines right below, unless they lead straight into something else. */
export function withCommentsBelow(text: string, end: number, mark: Mark): number {
  let at = end;
  while (at < text.length) {
    const line = text.slice(at, lineEnd(text, at));
    if (isSwitchedOff(text, at, mark)) return end;
    if (!isComment(line, mark)) return isBlank(line) ? at : end;
    at += line.length;
  }
  return at;
}

/** The text between two --- lines at the top of a file, and where the page itself starts. */
export function findFrontMatter(text: string): { content: Range; end: number } | null {
  const fence = /^---[ \t]*(\r\n|\n|\r|$)/;
  if (!fence.test(text)) return null;

  const start = lineEnd(text, 0);
  for (let at = start; at < text.length; at = lineEnd(text, at)) {
    const line = text.slice(at, lineEnd(text, at));
    if (!fence.test(line)) continue;
    // Two horizontal rules around a heading look much the same. Settings start with a `key:`, or right below the ---.
    const first = text.slice(start, at).split(/[\r\n]+/).find((other) => !isBlank(other) && !isComment(other, '#'));
    const isSettings = first === undefined ? !/^\s/.test(text.slice(start, at)) : /^[^\s[-].*?:(\s|$)/.test(first);
    return isSettings ? { content: { start, end: at }, end: at + line.length } : null;
  }
  return null;
}
