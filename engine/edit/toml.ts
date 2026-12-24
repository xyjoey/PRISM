import { parse } from 'smol-toml';
import { arrangeBlocks } from './arrange.ts';
import { checkValue, isTable, isTableList, same, type Data } from './data.ts';
import { originsOf, type Origins } from './origins.ts';
import { attempt, Refusal, type EditResult } from './result.ts';
import { applyEdits, openText, withNewline, type TextEdit } from './text.ts';
import { readTomlTree, sectionsOf, type TomlSection, type TomlTable } from './toml-scan.ts';
import { blockOf, editValues } from './toml-values.ts';
import { formatSection } from './toml-write.ts';

const ALLOWED = { dates: true, empty: false };

function readToml(text: string): Data {
  try {
    return parse(text);
  } catch (error) {
    throw new Refusal('unreadable', (error as Error).message.split('\n')[0]);
  }
}

/** Each entry from its header to the end of its last table. */
function entryBlocks(text: string, entries: TomlTable[], all: TomlSection[], path: string) {
  return entries.map((entry) => {
    const own = sectionsOf(entry);
    const [first, last] = [own[0], own[own.length - 1]];
    const between = all.filter((section) => section.start >= first.start && section.start <= last.start);
    if (between.length !== own.length) throw new Refusal('unusual-layout', `another table splits ${path}`);
    return blockOf(text, first, last);
  });
}

/** Adds, removes and moves [[list]] entries, so that each entry stands where the wanted data has it. */
function arrangeLists(source: string, next: Data, newline: string, origins: Origins): string {
  const done = new Set<string>();
  let text = source;

  const nextEdit = (table: TomlTable, all: TomlSection[], old: Data, wanted: Data, path: string): TextEdit | null => {
    for (const [key, node] of table.children) {
      const [before, after, here] = [old[key], wanted[key], path ? `${path}.${key}` : key];

      if (node.kind === 'table' && isTable(before) && isTable(after)) {
        const edit = nextEdit(node, all, before, after, here);
        if (edit) return edit;
      }
      if (node.kind !== 'list' || !isTableList(before) || !isTableList(after)) continue;

      if (!done.has(here)) {
        done.add(here);
        const from = originsOf(here, before, after, origins);
        if (from.length !== before.length || from.some((index, i) => index !== i)) {
          const { path: name } = node.entries[0];
          const order = from.map((index, i) => (index < 0 ? withNewline(formatSection(name, after[i], true), newline) : index));
          return arrangeBlocks(text, entryBlocks(text, node.entries, all, here), order, { newline, mark: '#', spacing: newline });
        }
      }
      for (const [i, entry] of node.entries.entries()) {
        const edit = nextEdit(entry, all, before[i], after[i], `${here}.${i}`);
        if (edit) return edit;
      }
    }
    return null;
  };

  for (;;) {
    const tree = readTomlTree(text);
    const headed = sectionsOf(tree).filter((section) => section.path.length > 0);
    const edit = nextEdit(tree, headed, readToml(text), next, '');
    if (!edit) return text;
    text = applyEdits(text, [edit]);
  }
}

/**
 * Changes a TOML text into one that holds `next`. Only what differs is written: everything else keeps its comments,
 * order, blank lines, quotes and line endings. The result is read again, and refused unless it holds exactly `next`.
 */
export function editToml(source: string, next: Data, origins: Origins = {}): EditResult {
  return attempt(() => {
    checkValue(next, ALLOWED);
    const { text, newline, close } = openText(source);
    if (same(readToml(text), next)) return source;

    const arranged = arrangeLists(text, next, newline, origins);
    const result = applyEdits(arranged, editValues(arranged, readToml(arranged), next, newline, origins));
    if (!same(readToml(result), next)) throw new Refusal('check-failed');
    return close(result);
  });
}

/** Writes a new TOML text. It has no comments and needs no old text, so it also works where an edit was refused. */
export function rewriteToml(next: Data): EditResult {
  return attempt(() => {
    checkValue(next, ALLOWED);
    const text = formatSection([], next, false);
    if (!same(readToml(text), next)) throw new Refusal('check-failed');
    return text;
  });
}
