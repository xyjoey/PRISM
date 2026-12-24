import { arrangeInline, type InlineItem } from './arrange.ts';
import { isTable, isTableList, keysOf, same, type Data } from './data.ts';
import { originsOf, type Origins } from './origins.ts';
import { cutLines, isBlank, lineEnd, lineStart, withCommentsAbove, withCommentsBelow, withNewline, type Range, type TextEdit } from './text.ts';
import { readTomlTree, sectionsOf, type TomlNode, type TomlPair, type TomlSection, type TomlTable, type TomlValue } from './toml-scan.ts';
import { formatChild, formatLike, formatPair, formatPath, formatValue } from './toml-write.ts';

/** A section, or several in a row, with the comment lines that belong to them. */
export function blockOf(text: string, first: TomlSection, last = first): Range {
  return { start: withCommentsAbove(text, first.start, '#'), end: withCommentsBelow(text, last.end, '#') };
}

/** Works out the changes of single values in a file whose list entries already stand in the right order. */
export function editValues(text: string, old: Data, next: Data, newline: string, origins: Origins): TextEdit[] {
  const edits: TextEdit[] = [];
  const insert = (at: number, added: string) => edits.push({ start: at, end: at, text: withNewline(added, newline) });
  const indentOf = (pair: TomlPair) => /^[ \t]*/.exec(text.slice(lineStart(text, pair.start), pair.start))![0];

  const editList = (value: TomlValue, before: unknown[], after: unknown[], path: string): string => {
    const order = originsOf(path, before, after, origins).map((from, i) => ({
      from,
      text: from < 0 ? formatValue(after[i], false) : editValue(value.items[from], before[from], after[i], `${path}.${i}`, false),
    }));
    const inner = arrangeInline(text, { start: value.start + 1, end: value.end - 1 }, value.items, order, { newline, mark: '#' });
    return order.length === 0 && isBlank(inner) ? '[]' : `[${inner}]`;
  };

  const editInlineTable = (value: TomlValue, before: Data, after: Data, path: string): string => {
    const names = value.pairs.map((pair) => pair.path[0]);
    const keys = names.filter((key) => after[key] !== undefined);
    keysOf(after).forEach((key, i, all) => {
      if (!keys.includes(key)) keys.splice(i > 0 ? keys.indexOf(all[i - 1]) + 1 : keys.length, 0, key);
    });
    const order = keys.map((key): InlineItem => {
      const from = names.indexOf(key);
      if (from < 0) return { from, text: formatPair(key, after[key], false) };
      const pair = value.pairs[from];
      return { from, text: text.slice(pair.start, pair.value.start) + editValue(pair.value, before[key], after[key], `${path}.${key}`, false) };
    });
    return `{${arrangeInline(text, { start: value.start + 1, end: value.end - 1 }, value.pairs, order, { newline, mark: '#' })}}`;
  };

  const editValue = (value: TomlValue, before: unknown, after: unknown, path: string, breaks: boolean): string => {
    const raw = text.slice(value.start, value.end);
    if (same(before, after)) return raw;
    if (value.items.length > 0 && Array.isArray(before) && Array.isArray(after)) return editList(value, before, after, path);

    const hasPlainKeys = value.pairs.length > 0 && value.pairs.every((pair) => pair.path.length === 1);
    if (hasPlainKeys && isTable(before) && isTable(after) && keysOf(after).length > 0) return editInlineTable(value, before, after, path);
    return withNewline(formatLike(raw, before, after, breaks), newline);
  };

  /** The `key = value` lines that make up a value or a table with dotted keys. */
  const pairsOf = (node: TomlNode) => (node.kind === 'value' ? [node] : node.kind === 'table' ? node.dotted.pairs : []);

  const remove = (node: TomlNode) => {
    for (const { pair } of pairsOf(node)) edits.push(cutLines(text, { start: lineStart(text, pair.start), end: lineEnd(text, pair.end) }));
    for (const section of sectionsOf(node)) edits.push(cutLines(text, blockOf(text, section)));
  };

  /** Finds the closest key above this one in the wanted data that already has its place in the file. */
  type FindAbove = (key: string, fits: (node: TomlNode) => boolean) => TomlNode | undefined;

  /** Adds `key = value` lines to a table, each below the key that it follows in the wanted data. */
  const addPairs = (table: TomlTable, keys: string[], after: Data, findAbove: FindAbove) => {
    const lines = keys.map((key) => `${formatPair(key, after[key], true)}\n`).join('');
    const { section, dotted } = table;
    const home = section ?? dotted.pairs[0]?.section;
    if (!home) {
      insert(blockOf(text, sectionsOf(table)[0]).start, `[${formatPath(table.path)}]\n${lines}\n`);
      return;
    }

    const isHere = (node: TomlNode) => pairsOf(node).some((place) => place.section === home);
    const own = section ? section.pairs : dotted.pairs.filter((place) => place.section === home).map((place) => place.pair);
    if (own.length === 0) {
      const firstHeader = sectionsOf(table).find((other) => other !== home);
      if (table.path.length > 0) insert(home.headerEnd, lines);
      else if (firstHeader) insert(blockOf(text, firstHeader).start, `${lines}\n`);
      else insert(text.length, lines);
      return;
    }

    const prefix = section ? '' : `${formatPath(dotted.prefix)}.`;
    for (const key of keys) {
      const above = findAbove(key, isHere);
      const places = above ? pairsOf(above).filter((place) => place.section === home).map((place) => place.pair) : own;
      const pair = places[places.length - 1];
      const equals = text.slice(pair.keyEnd, pair.value.start) === '=' ? '=' : ' = ';
      insert(lineEnd(text, pair.end), `${indentOf(pair)}${prefix}${formatPath([key])}${equals}${formatValue(after[key], true)}\n`);
    }
  };

  /** Adds [tables] and [[lists]], each below the one that it follows in the wanted data. */
  const addSections = (table: TomlTable, keys: string[], after: Data, findAbove: FindAbove) => {
    for (const key of keys) {
      const above = findAbove(key, (node) => sectionsOf(node).length > 0);
      const places = sectionsOf(above ?? table);
      const at = above || table.path.length > 0 ? blockOf(text, places[places.length - 1]).end : text.length;

      const lastLine = text.slice(lineStart(text, Math.max(at - 1, 0)), at);
      const opensFile = isBlank(text.slice(0, at)) && !edits.some((edit) => edit.start === at);
      const gapAbove = opensFile || (at > 0 && isBlank(lastLine)) ? '' : '\n';
      const gapBelow = isBlank(text.slice(at, lineEnd(text, at))) ? '' : '\n';
      insert(at, gapAbove + formatChild([...table.path, key], after[key]) + gapBelow);
    }
  };

  const editTable = (table: TomlTable, before: Data, after: Data, path: string) => {
    const keys = keysOf(after);
    const canHoldSections = !table.inEntry && (table.section !== undefined || table.dotted.pairs.length === 0);
    const isSection = (key: string) => canHoldSections && (isTable(after[key]) || isTableList(after[key]));

    for (const [key, node] of table.children) if (after[key] === undefined) remove(node);

    const added = keys.filter((key) => {
      const node = table.children.get(key);
      const [was, is, here] = [before[key], after[key], path ? `${path}.${key}` : key];
      if (!node) return true;
      if (same(was, is)) return false;

      if (node.kind === 'table' && isTable(was) && isTable(is) && (node.section || keysOf(is).length > 0)) {
        editTable(node, was, is, here);
      } else if (node.kind === 'list' && isTableList(was) && isTableList(is)) {
        node.entries.forEach((entry, i) => editTable(entry, was[i], is[i], `${here}.${i}`));
      } else if (node.kind === 'value' && !(isSection(key) && isTableList(is) && same(was, []))) {
        const { start, end } = node.pair.value;
        edits.push({ start, end, text: editValue(node.pair.value, was, is, here, true) });
      } else {
        remove(node);
        return true;
      }
      return false;
    });

    const findAbove: FindAbove = (key, fits) => {
      const name = keys.slice(0, keys.indexOf(key)).findLast((other) => {
        const node = table.children.get(other);
        return node && !added.includes(other) && fits(node);
      });
      return name === undefined ? undefined : table.children.get(name);
    };
    const pairs = added.filter((key) => !isSection(key));
    if (pairs.length > 0) addPairs(table, pairs, after, findAbove);
    addSections(table, added.filter(isSection), after, findAbove);
  };

  editTable(readTomlTree(text), old, next, '');
  return edits;
}
