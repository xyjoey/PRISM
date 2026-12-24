import { flattenBibTeXInlineNodes } from './bibtexInline';
import { parseMath } from './latexMath';

/** A short formula for places that show only text: "$O(n^2)$" is "O(n²)". Nothing for longer ones, such as a matrix. */
export function formulaText(source: string): string | undefined {
  const nodes = parseMath(source);
  return nodes && flattenBibTeXInlineNodes(nodes).replace(/\s+/g, ' ').trim();
}
