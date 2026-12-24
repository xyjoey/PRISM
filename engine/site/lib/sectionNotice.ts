// What the owner is told about components in custom/sections/ that cannot be drawn.
import { ownSections } from './ownSections';
import { warnOnce } from './warnOnce';

let isPreview = false;
let known: Record<string, string> = {};
let unfinished: string | undefined;

export function setSectionNotices(preview: boolean, problems: Record<string, string> = {}) {
  isPreview = preview;
  known = problems;
}

const notHere = (name: string, locale = 'en') =>
  /^zh/i.test(locale)
    ? `这里是你自己的组件“${name}”（custom/sections/${name}.tsx）。只有在你电脑上的 PRISM 里才能显示它，这个预览不行。这个区块会保留在你的内容里。`
    : `Here is your own component “${name}” (custom/sections/${name}.tsx). Only PRISM on your computer can show it, and this preview cannot. The section stays in your content.`;

/** Why a section has nothing to show, or undefined if its component is there. Visitors never see the text. */
export function explainMissing(name: string, locale?: string): { text: string; isShown: boolean } | undefined {
  const problem = Object.hasOwn(known, name) ? known[name] : undefined;
  if (!problem && Object.hasOwn(ownSections, name)) {
    // React would say so without the name of the component
    if (Object.prototype.toString.call(ownSections[name]) === '[object AsyncFunction]') {
      markDrawing(name);
      throw new Error('Remove "async" from the component, because pages do not wait for it. Load data in useEffect() instead.');
    }
    return undefined;
  }

  if (!isPreview) warnOnce(`There is no component "${name}" in custom/sections/, so its section is left out.`);
  return { text: problem ?? notHere(name, locale), isShown: isPreview };
}

/** React draws from top to bottom, so an error belongs to the component that was started last and not finished. */
export function markDrawing(name: string | undefined) {
  unfinished = name;
}

export function takeUnfinished(): string | undefined {
  const name = unfinished;
  unfinished = undefined;
  return name;
}
