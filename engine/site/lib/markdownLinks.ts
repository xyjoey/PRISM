import type { Link, Root } from 'mdast';
import type { Construct, Extension, State } from 'micromark-util-types';
import type { Processor } from 'unified';
import { visit } from 'unist-util-visit';
import { isVideoFile } from './videos.ts';

const CJK_MARK = /[\u3000-\u303f\uff01-\uff0f\uff1a-\uff20\uff3b-\uff40\uff5b-\uff65“”‘’…]/;
const isMark = (code: number | null) => code !== null && code > 0 && CJK_MARK.test(String.fromCharCode(code));

/** Lets a construct believe that the text ends in front of the first Chinese or Japanese mark. */
function endAtMarks(construct: Construct): Construct {
  return {
    ...construct,
    tokenize(effects, ok, nok) {
      let finished = false;
      let current: number | null = null;
      const finishWith = (next: State) => () => {
        finished = true;
        return next(current);
      };
      const follow = (state: State | undefined): State | undefined =>
        finished || !state ? state : (code) => {
          current = code;
          return follow(state(isMark(code) ? null : code) as State | undefined);
        };

      return follow(construct.tokenize.call(this, effects, finishWith(ok), finishWith(nok)))!;
    },
  };
}

/** In "见 https://example.com，然后…" the address ends before the mark, and what follows is Markdown again. Goes after remark-gfm. */
export function remarkBareLinks(this: Processor) {
  const extensions = this.data().micromarkExtensions as Extension[];
  const gfm = extensions.at(-1)!;
  const wrap = (construct: Construct) => (/^(www|protocol)Autolink$/.test(construct.name ?? '') ? endAtMarks(construct) : construct);

  extensions[extensions.length - 1] = {
    ...gfm,
    text: Object.fromEntries(Object.entries(gfm.text!).map(([code, constructs]) => [code, [constructs as Construct | Construct[]].flat().map(wrap)])),
  };

  return (tree: Root) => {
    // Some addresses are found only after parsing, in plain text
    visit(tree, 'link', (node: Link, index, parent) => {
      const [text] = node.children;
      if (node.position || text?.type !== 'text') return;

      const end = text.value.search(CJK_MARK);
      if (end <= 0) return;
      const rest = text.value.slice(end);
      node.url = node.url.slice(0, -rest.length);
      text.value = text.value.slice(0, end);
      parent!.children.splice(index! + 1, 0, { type: 'text', value: rest });
    });
    // "/blog/run.mp4" by itself is a video in public/
    visit(tree, 'paragraph', (node) => {
      const [text, ...others] = node.children;
      if (text?.type !== 'text' || others.length > 0 || !/^\/[^\s/]\S*$/.test(text.value) || !isVideoFile(text.value)) return;
      node.children = [{ type: 'link', url: text.value, children: [text], position: text.position }];
    });
  };
}
