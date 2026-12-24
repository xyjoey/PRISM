import type { Element, ElementContent } from 'hast';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import fortran from 'highlight.js/lib/languages/fortran';
import haskell from 'highlight.js/lib/languages/haskell';
import julia from 'highlight.js/lib/languages/julia';
import latex from 'highlight.js/lib/languages/latex';
import matlab from 'highlight.js/lib/languages/matlab';
import scala from 'highlight.js/lib/languages/scala';
import { common, createLowlight } from 'lowlight';

const lowlight = createLowlight({ ...common, dockerfile, fortran, haskell, julia, latex, matlab, scala });

/** Code with a class for each kind of word. The colours are in styles/markdown.css. */
function highlight(code: string, language: string): ElementContent[] | undefined {
  if (!lowlight.registered(language)) return undefined;

  return lowlight.highlight(language, code).children as ElementContent[];
}

/** Names that say that the code is in no language */
const PLAIN = /^(?:text|txt|plain|plaintext|none)?$/i;

const label = (kind: string, text: string): Element => ({ type: 'element', tagName: 'span', properties: { className: [kind] }, children: [{ type: 'text', value: text }] });

/** The words behind the opening fence: the language, and title="rk4.py". Others write ```python:rk4.py, or ```{r, echo=FALSE} in Quarto. */
function readInfo(code: Element): { language: string; title?: string } {
  const [name = ''] = [code.properties.className ?? []].flat().map(String);
  const info = [name.replace(/^language-/, ''), (code.data as { meta?: string } | undefined)?.meta].filter(Boolean).join(' ');
  const [setting, , title] = info.match(/\btitle=(["'])(.*?)\1/) ?? [];
  const [, language, file] = info.replace(setting ?? '', '').match(/^\s*\{?\.?([\p{L}\p{N}+#_-]*)(?::(\S+))?/u)!;
  return { language, title: title ?? file };
}

/** Coloured code in a box that names its language and can be copied. */
export function drawCode(pre: Element, code: Element, copyLabel: string): Element {
  const { language, title } = readInfo(code);
  const [source] = code.children;
  const coloured = source?.type === 'text' && highlight(source.value, language);
  if (coloured) code.children = coloured;
  // Keyboards can scroll what they can reach
  pre.properties.tabIndex = 0;

  const names = [...(title ? [label('code-title', title)] : []), ...(PLAIN.test(language) ? [] : [label('code-language', language)])];
  const button: Element = { type: 'element', tagName: 'button', properties: { type: 'button', className: ['code-copy'], ariaLabel: copyLabel, title: copyLabel }, children: [] };
  const head: Element = { type: 'element', tagName: 'div', properties: { className: ['code-head'] }, children: [...names, button] };
  return { type: 'element', tagName: 'div', properties: { className: names.length > 0 ? ['code'] : ['code', 'code-plain'] }, children: [head, pre] };
}
