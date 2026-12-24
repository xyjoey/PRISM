import { isMap, isScalar, isSeq, parseDocument, Scalar, stringify, type Pair, type YAMLMap, type YAMLSeq } from 'yaml';
import { arrangeBlocks, arrangeInline } from './arrange.ts';
import { checkValue, isTable, keysOf, matchItems, same, type Data } from './data.ts';
import { attempt, Refusal, type EditRefusal, type EditResult } from './result.ts';
import { applyEdits, cutLines, findFrontMatter, isBlank, lineEnd, lineStart, openText, withCommentsAbove, withNewline, type Range, type TextEdit } from './text.ts';

export type FrontMatter = { ok: true; data: Data; body: string } | { ok: false; reason: EditRefusal; detail?: string };

function readYaml(text: string) {
  const document = parseDocument(text);
  const [error] = document.errors;
  if (error) throw new Refusal('unreadable', error.message.split('\n')[0]);
  const data: unknown = document.toJS() ?? {};
  if (!isTable(data)) throw new Refusal('unreadable', 'expected `name: value` lines');
  return { map: isMap(document.contents) ? document.contents : null, data };
}

/** The settings at the top of a post, and the text below them. A post without settings has empty data. */
export function readFrontMatter(source: string): FrontMatter {
  const text = source.replace(/^\uFEFF/, '');
  const found = findFrontMatter(text);
  if (!found) return { ok: true, data: {}, body: text };
  try {
    return { ok: true, data: readYaml(text.slice(found.content.start, found.content.end)).data, body: text.slice(found.end) };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, reason: error.reason, detail: error.detail };
  }
}

function rangeOf(node: unknown): Range {
  const [start, end] = (node as { range: [number, number, number] }).range;
  return { start, end };
}

const isText = (value: unknown) => !Array.isArray(value) && !isTable(value);

/** Keeps the quotes of the old value where they can hold the new one. */
function likeOld(old: unknown, value: unknown): unknown {
  if (!isScalar(old) || typeof value !== 'string' || !old.type) return value;
  const scalar = new Scalar(value);
  const isLong = value.includes('\n');
  if (old.type === 'QUOTE_DOUBLE' || (old.type === 'QUOTE_SINGLE' && !isLong)) scalar.type = old.type;
  if (old.type.startsWith('BLOCK') && isLong) scalar.type = 'BLOCK_LITERAL';
  return scalar;
}

/** Block style, indented to stand at `indent`, without the last line ending. */
function format(value: unknown, indent: string, blockQuote = true): string {
  return stringify(value, { lineWidth: 0, blockQuote }).replace(/\n$/, '').replace(/\n(?=[^\n])/g, `\n${indent}`);
}

/** The value as it stands behind `key:`, with the space or line break before it. */
function formatBehindKey(value: unknown, indent: string, blockQuote = true): string {
  return format({ k: value }, indent, blockQuote).slice('k:'.length);
}

/** One line, for use inside brackets. */
function formatInline(value: unknown): string {
  const inBrackets = (defaultStringType: 'PLAIN' | 'QUOTE_DOUBLE') =>
    stringify([value], { lineWidth: 0, collectionStyle: 'flow', flowCollectionPadding: false, defaultStringType, doubleQuotedAsJSON: true }).trim().slice(1, -1);
  const plain = inBrackets('PLAIN');
  return plain.includes('\n') ? inBrackets('QUOTE_DOUBLE') : plain;
}

function formatInlinePair(name: string, value: unknown): string {
  return formatInline({ [name]: value }).slice(1, -1);
}

/** Edits for one YAML text. The functions return null where a part cannot be changed in place and has to be written anew. */
function yamlEditor(text: string, newline: string) {
  const write = (value: string) => withNewline(value, newline);
  const nameOf = (pair: Pair) => String(isScalar(pair.key) ? pair.key.value : pair.key);
  const endOf = (pair: Pair) => rangeOf(pair.value ?? pair.key).end;

  /** The lines of a pair or list item that ends here. */
  const lastLineEnd = (end: number) => (/[\r\n]/.test(text[end - 1] ?? '') ? end : lineEnd(text, end));

  /** Comments that are indented further than the key belong to its value, and a block of text would swallow them. */
  const afterInnerComments = (end: number, indent: string) => {
    let after = end;
    for (let at = end; at < text.length; at = lineEnd(text, at)) {
      const [, space, mark] = /^([ \t]*)([^\r\n]?)/.exec(text.slice(at, lineEnd(text, at)))!;
      if (mark === '#' && space.length > indent.length) after = lineEnd(text, at);
      else if (mark !== '' && mark !== '#') break;
    }
    return after;
  };

  const editInline = (node: unknown, old: unknown, next: unknown): string => {
    const range = rangeOf(node);
    if (same(old, next)) return text.slice(range.start, range.end);
    const area = { start: range.start + 1, end: range.end - 1 };

    if (isSeq(node) && node.flow && node.items.length > 0 && Array.isArray(old) && Array.isArray(next)) {
      const order = matchItems(old, next).map((from, i) => ({ from, text: from < 0 ? formatInline(next[i]) : editInline(node.items[from], old[from], next[i]) }));
      return `[${arrangeInline(text, area, node.items.map(rangeOf), order, { newline, mark: '#' })}]`;
    }
    if (isMap(node) && node.flow && node.items.length > 0 && isTable(old) && isTable(next)) {
      const pairs = node.items as Pair[];
      const names = pairs.map(nameOf);
      const kept = names.filter((name) => next[name] !== undefined);
      const added = keysOf(next).filter((name) => !names.includes(name));
      const order = [...kept, ...added].map((name) => {
        const from = names.indexOf(name);
        const { key, value } = pairs[from] ?? {};
        // `{"a":1}` has no space for a value without quotes.
        if (!value || !text.slice(0, rangeOf(value).start).endsWith(' ')) return { from, text: formatInlinePair(name, next[name]) };
        return { from, text: text.slice(rangeOf(key).start, rangeOf(value).start) + editInline(value, old[name], next[name]) };
      });
      return `{${arrangeInline(text, area, pairs.map((pair) => ({ start: rangeOf(pair.key).start, end: endOf(pair) })), order, { newline, mark: '#' })}}`;
    }
    return formatInline(likeOld(node, next));
  };

  const editSeq = (seq: YAMLSeq, old: unknown[], next: unknown[]): TextEdit[] | null => {
    const start = lineStart(text, rangeOf(seq).start);
    if (next.length === 0 || !/^[ \t]*-\s/.test(text.slice(start))) return null;
    const indent = /^[ \t]*/.exec(text.slice(start))![0];

    let at = start;
    const items = seq.items.map((item) => {
      while (!/^[ \t]*-\s/.test(text.slice(at, lineEnd(text, at)))) at = lineEnd(text, at);
      const range = { start: at, end: lastLineEnd(Math.max(rangeOf(item).end, at + 1)) };
      at = range.end;
      return range;
    });
    const writeItem = (value: unknown, canBeBlock = true) => indent + write(format([value], indent, canBeBlock)) + newline;
    const editItem = (i: number, value: unknown): TextEdit[] => {
      if (same(old[i], value)) return [];
      const canBeBlock = afterInnerComments(items[i].end, indent) === items[i].end;
      return editNode(seq.items[i], old[i], value) ?? [{ ...items[i], text: writeItem(value, canBeBlock) }];
    };

    const from = matchItems(old, next);
    if (from.length === old.length && from.every((index, i) => index === i)) return next.flatMap((value, i) => editItem(i, value));

    let end = start;
    const blocks = items.map((item) => {
      const block = { start: Math.max(end, withCommentsAbove(text, item.start, '#')), end: afterInnerComments(item.end, indent) };
      end = block.end;
      return block;
    });
    const order = from.map((index, i) => {
      if (index < 0) return writeItem(next[i]);
      const block = blocks[index];
      const edits = editItem(index, next[i]).map((edit) => ({ start: edit.start - block.start, end: Math.min(edit.end, block.end) - block.start, text: edit.text }));
      return edits.length > 0 ? applyEdits(text.slice(block.start, block.end), edits) : index;
    });
    return [arrangeBlocks(text, blocks, order, { newline, mark: '#', spacing: '' })];
  };

  const editMap = (map: YAMLMap, old: Data, next: Data): TextEdit[] | null => {
    const pairs = map.items as Pair[];
    const names = pairs.map(nameOf);
    const first = rangeOf(pairs[0].key).start;
    const before = text.slice(lineStart(text, first), first);
    const indent = ' '.repeat(before.length);
    const edits: TextEdit[] = [];
    if (keysOf(next).length === 0 && before !== '') return null;

    for (const [i, pair] of pairs.entries()) {
      const name = names[i];
      if (next[name] === undefined) {
        if (i === 0 && !isBlank(before)) return null;
        edits.push(cutLines(text, { start: lineStart(text, rangeOf(pair.key).start), end: lastLineEnd(endOf(pair)) }));
      } else if (!same(old[name], next[name])) {
        const inPlace = pair.value ? editNode(pair.value, old[name], next[name]) : null;
        edits.push(...(inPlace ?? [replaceValue(pair, next[name], indent)]));
      }
    }

    const wanted = keysOf(next);
    for (const name of wanted.filter((key) => !names.includes(key))) {
      const above = wanted.slice(0, wanted.indexOf(name)).findLast((key) => names.includes(key));
      const pair = pairs[above === undefined ? pairs.length - 1 : names.indexOf(above)];
      const at = afterInnerComments(lastLineEnd(endOf(pair)), indent);
      edits.push({ start: at, end: at, text: indent + write(format({ [name]: next[name] }, indent)) + newline });
    }
    return edits;
  };

  const replaceValue = (pair: Pair, value: unknown, indent: string): TextEdit => {
    const start = text.indexOf(':', rangeOf(pair.key).end) + 1;
    if (start === 0) throw new Refusal('unusual-layout', nameOf(pair));
    const old = pair.value ? rangeOf(pair.value) : { start, end: start };
    const end = old.end > old.start ? old.end : start;
    const endsLine = end > start && /[\r\n]/.test(text[end - 1]);
    const nextLine = lastLineEnd(end);
    const canBeBlock = isBlank(text.slice(end, nextLine)) && afterInnerComments(nextLine, indent) === nextLine;
    return { start, end, text: write(formatBehindKey(value, indent, canBeBlock)) + (endsLine ? newline : '') };
  };

  const editNode = (node: unknown, old: unknown, next: unknown): TextEdit[] | null => {
    if ((isMap(node) || isSeq(node)) && node.flow) return isText(next) ? null : [{ ...rangeOf(node), text: editInline(node, old, next) }];
    if (isMap(node) && isTable(old) && isTable(next)) return editMap(node, old, next);
    if (isSeq(node) && Array.isArray(old) && Array.isArray(next)) return editSeq(node, old, next);
    if (!isScalar(node) || !isText(next)) return null;

    const written = formatBehindKey(likeOld(node, next), '').trimStart();
    const range = rangeOf(node);
    if (range.start === range.end || /[\r\n]/.test(written + text.slice(range.start, range.end))) return null;
    return [{ ...range, text: written }];
  };

  return { editMap, format: (data: Data) => write(format(data, '')) + newline };
}

/**
 * Changes the settings at the top of a post into `next`. The text below them stays as it is, and so do the comments,
 * order and quotes of all settings that do not change. The result is read again, and refused unless it holds `next`.
 */
export function editFrontMatter(source: string, next: Data): EditResult {
  return attempt(() => {
    checkValue(next, { dates: false, empty: true });
    const { text, newline, close } = openText(source);
    const found = findFrontMatter(text);
    const content = found ? text.slice(found.content.start, found.content.end) : '';
    const { map, data } = readYaml(content);
    if (same(data, next)) return source;

    const editor = yamlEditor(content, newline);
    const edits = map && map.items.length > 0 ? editor.editMap(map, data, next) : [{ start: content.length, end: content.length, text: editor.format(next) }];
    if (!edits) throw new Refusal('unusual-layout');
    const edited = keysOf(next).length > 0 ? applyEdits(content, edits) : applyEdits(content, edits).trimStart();
    const fence = `---${newline}`;
    const [open, end] = found ? [text.slice(0, found.content.start), text.slice(found.content.end, found.end)] : [fence, fence];
    const body = found ? text.slice(found.end) : (isBlank(text.slice(0, lineEnd(text, 0))) ? '' : newline) + text;

    const result = open + edited + end + body;
    const after = findFrontMatter(result);
    const holdsNext = after && same(readYaml(result.slice(after.content.start, after.content.end)).data, next);
    if (!holdsNext || result.slice(after.end) !== body) throw new Refusal('check-failed');
    return close(result);
  });
}
