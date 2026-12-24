// "> [!NOTE]" as on GitHub, in Obsidian and in Quarto: a box with a title.
import type { Blockquote, PhrasingContent, Root, RootContent } from 'mdast';
import { visit } from 'unist-util-visit';
import type { LocaleMessages } from './i18n/messages';
import { tagged } from './markdownTags';

type Titles = LocaleMessages['markdown']['callouts'];
type Kind = 'note' | 'tip' | 'important' | 'warning' | 'caution';

/** Other names that Obsidian and Quarto know, for the look only */
const KINDS: Record<string, Kind> = {
  note: 'note', info: 'note', todo: 'note', abstract: 'note', summary: 'note', tldr: 'note',
  tip: 'tip', hint: 'tip', success: 'tip', check: 'tip', done: 'tip',
  important: 'important', question: 'important', help: 'important', faq: 'important',
  warning: 'warning', attention: 'warning',
  caution: 'caution', danger: 'caution', error: 'caution', bug: 'caution', failure: 'caution', fail: 'caution', missing: 'caution',
};

/** The name, and after it "-" for a box that is closed at first or "+" for one that can be closed */
const SIGN = /^\[!([^\]\n]+)\]([-+]?)[ \t]*/;

const isEmpty = (nodes: PhrasingContent[]) => nodes.every((node) => node.type === 'text' && !node.value.trim());
const text = (value: string): PhrasingContent => ({ type: 'text', value });
const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** What stands on the first line, and the lines below it. */
function splitLine(nodes: PhrasingContent[]): [first: PhrasingContent[], rest: PhrasingContent[]] {
  const end = nodes.findIndex((node) => node.type === 'break' || (node.type === 'text' && node.value.includes('\n')));
  if (end < 0) return [nodes, []];
  const node = nodes[end];
  if (node.type !== 'text') return [nodes.slice(0, end), nodes.slice(end + 1)];

  const cut = node.value.indexOf('\n');
  return [[...nodes.slice(0, end), text(node.value.slice(0, cut))], [text(node.value.slice(cut + 1)), ...nodes.slice(end + 1)]];
}

function readCallout({ children: [first, ...others] }: Blockquote, titles: Titles): RootContent | undefined {
  const start = first?.type === 'paragraph' ? first.children[0] : undefined;
  const [sign, name, fold] = (start?.type === 'text' && start.value.match(SIGN)) || [];
  if (first?.type !== 'paragraph' || start?.type !== 'text' || !sign) return undefined;

  const word = name.trim();
  const id = word.toLowerCase();
  const kind = Object.hasOwn(KINDS, id) ? KINDS[id] : undefined;
  const usualTitle = Object.hasOwn(titles, id) ? titles[id as keyof Titles] : /\p{Lu}.*\p{Ll}|\s/u.test(word) ? word : capitalize(word);
  const [title, rest] = splitLine([text(start.value.slice(sign.length)), ...first.children.slice(1)]);

  const classes = ['callout', ...(kind ? [`callout-${kind}`] : []), ...(/^[a-z][a-z\d-]*$/.test(id) && id !== kind ? [`callout-${id}`] : [])];
  return tagged(fold ? 'details' : 'aside', [
    tagged(fold ? 'summary' : 'p', isEmpty(title) ? [text(usualTitle)] : title, { className: ['callout-title'] }),
    ...(isEmpty(rest) ? [] : [{ type: 'paragraph' as const, children: rest }]),
    ...others,
  ], { className: classes, ...(fold === '+' && { open: true }) });
}

export function arrangeCallouts(tree: Root, titles: Titles) {
  visit(tree, 'blockquote', (node, index, parent) => {
    const callout = readCallout(node, titles);
    if (!callout) return;
    (parent!.children as RootContent[])[index!] = callout;
    return index!;
  });
}
