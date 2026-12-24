// Formulas. Node runs it as it is, for the check, so it imports nothing from "@/".
import katex from 'katex';
import { mathFromMarkdown } from 'mdast-util-math';
import { math } from 'micromark-extension-math';
import type { Construct, Extension } from 'micromark-util-types';
import type { Processor } from 'unified';

/** Whether "$…$" is about money: "$5 and $6", "US$ 5 or $6". Pandoc draws the line in the same way. */
const isMoney = (source: string, next: number | null) =>
  !source.startsWith('$$') && (/^\$\s|[\s\\]\$$/.test(source) || (next !== null && next >= 48 && next <= 57));

/** Formulas between dollar signs, where prices stay as they are. */
export function remarkMath(this: Processor) {
  const extension = math();
  const formula = (extension.text as Record<number, Construct>)[36];
  const { tokenize } = formula;

  const withPrices: Construct = {
    ...formula,
    tokenize(effects, ok, nok) {
      const start = this.now();
      return tokenize.call(this, effects, (next) => (isMoney(this.sliceSerialize({ start, end: this.now() }), next) ? nok : ok)(next), nok);
    },
  };

  const data = this.data();
  (data.micromarkExtensions ??= []).push({ ...extension, text: { 36: withPrices } } satisfies Extension);
  (data.fromMarkdownExtensions ??= []).push(mathFromMarkdown());
}

/** HTML of a formula, or nothing if there is a mistake in it. */
export function drawMath(formula: string, displayMode: boolean): string | undefined {
  try {
    return katex.renderToString(formula, { displayMode, strict: false });
  } catch (error) {
    if (error instanceof katex.ParseError) return undefined;
    throw error;
  }
}

/** Shows the formula in red as it is written. The rest of the page stays as it is. */
export const drawWrongMath = (formula: string, displayMode: boolean) =>
  katex.renderToString(formula, { displayMode, strict: false, throwOnError: false });
