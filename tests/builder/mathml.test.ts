import assert from 'node:assert/strict';
import { test } from 'node:test';
import katex from 'katex';
import { toLatex } from '../../engine/builder/model/mathml.ts';

/** As much of a browser as the reader of formulas needs */
interface Part {
  nodeType: number;
  nodeName: string;
  childNodes: Part[];
  nextSibling: Part | null;
  textContent: string;
  getAttribute: (name: string) => string | null;
}

/** The elements of an XML text without comments */
function parse(xml: string): Part {
  const plain = (text: string) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const make = (nodeType: number, nodeName: string, attributes = '', textContent = ''): Part => ({
    nodeType, nodeName, textContent, childNodes: [], nextSibling: null, getAttribute: (name) => new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1] ?? null,
  });
  const open = [make(1, 'root')];
  for (const [, isEnd, name, attributes, text] of xml.matchAll(/<(\/?)([\w-]+)([^>]*)>|([^<]+)/g)) {
    if (isEnd) {
      const { textContent } = open.pop()!;
      open.at(-1)!.textContent += textContent;
      continue;
    }
    const part = text === undefined ? make(1, name, attributes) : make(3, '#text', '', plain(text));
    const { childNodes } = open.at(-1)!;
    if (childNodes.length > 0) childNodes.at(-1)!.nextSibling = part;
    childNodes.push(part);
    if (text === undefined && !attributes.endsWith('/')) open.push(part);
    else open.at(-1)!.textContent += part.textContent;
  }
  return open[0];
}

const draw = (latex: string) => katex.renderToString(latex, { output: 'mathml', displayMode: true, strict: false }).replace(/<annotation.*?<\/annotation>/, '');
const read = (latex: string) => toLatex(parse(draw(latex)).childNodes[0].childNodes[0] as unknown as Element);

test('a formula that a browser has drawn is LaTeX again', () => {
  const formulas = [
    [String.raw`E_{\max}`, String.raw`E_{\max}`],
    [String.raw`e^{-iy} \le 10^{-16}`, 'e^{-iy}≤10^{-16}'],
    [String.raw`i\hbar\frac{\partial\psi}{\partial t}=H\psi`, String.raw`iℏ\frac{∂ψ}{∂t}=Hψ`],
    [String.raw`\hat{x} + \mathbb{R}^n \times \mathrm{Var}(X)`, String.raw`\hat{x}+\mathbb{R}^n×\mathrm{Var}(X)`],
    [String.raw`f(x) = \begin{cases} 1 & x > 0 \\ 0 & \text{otherwise} \end{cases}`, String.raw`f(x)=\begin{cases}1 & x>0 \\ 0 & \text{otherwise}\end{cases}`],
  ];
  for (const [latex, expected] of formulas) assert.equal(read(latex), expected);
});

test('and it looks the same as before', () => {
  const formulas = [
    String.raw`\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}`, String.raw`\sum_{i=1}^n \left(\frac{a_i}{b_i}\right)^2`, String.raw`\lim_{x \to 0} f'(x) \quad \limsup_n a_n`,
    String.raw`\|x\|_2 + |x| \in \{x \mid x > 0\}`, String.raw`\left.\frac{df}{dx}\right|_{x=0} \not\subset \langle\psi|H|\psi\rangle`, String.raw`\bar{y} + \vec{v} + \dot q + \widehat{xyz} + \overline{ab} + \underline{ab}`,
    String.raw`\mathcal{L}\mathbf{x}\mathfrak{g}\mathrm{d}x\boldsymbol{\alpha}`, String.raw`\begin{pmatrix} a & b \\ c & d \end{pmatrix} \begin{aligned} a &= b \\ &= c \end{aligned}`, String.raw`\binom{n}{k} \sqrt[3]{x}`,
    String.raw`\operatorname{argmax}_\theta L \sin^2\theta + \log n`, String.raw`5\%\;\#\,a\quad b\qquad c\ d`, String.raw`\underbrace{a+b}_{n} \overset{!}{=} f''`,
  ];
  for (const latex of formulas) assert.equal(draw(read(latex)), draw(latex), latex);
});
