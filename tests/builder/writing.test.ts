import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import fc from 'fast-check';
import type { Nodes } from 'mdast';
import { isInCode, readLines, readTokens } from '../../engine/builder/model/highlight.ts';
import { changeBetween, placeAfter, retype, samePlace, withLineEnds } from '../../engine/builder/model/text-change.ts';
import { addBox, addFootnote, addFormula, addLink, addSource, changeIndent, continueBlock, endCode, insertBlock, insertFormatted, insertText, lengthOf, linkTo, pictureAt, toggleBlock, toggleMark, writePicture, type Writing } from '../../engine/builder/model/writing.ts';
import { readLine } from '../../engine/site/lib/markdownReader.ts';

/** Square brackets in the examples show the selection, and one bar shows the cursor. */
function read(marked: string): Writing {
  const start = marked.search(/[⟦|]/);
  const text = marked.replace(/[⟦⟧|]/g, '');
  return marked[start] === '|' ? { text, start, end: start } : { text, start, end: marked.indexOf('⟧') - 1 };
}

const show = (writing: Writing | undefined) => writing && (writing.start === writing.end
  ? `${writing.text.slice(0, writing.start)}|${writing.text.slice(writing.start)}`
  : `${writing.text.slice(0, writing.start)}⟦${writing.text.slice(writing.start, writing.end)}⟧${writing.text.slice(writing.end)}`);

const bold = (marked: string) => show(toggleMark(read(marked), '**', 'words'));
const italic = (marked: string) => show(toggleMark(read(marked), '*', 'words'));
const block = (mark: string) => (marked: string) => show(toggleBlock(read(marked), mark));
const enter = (marked: string) => show(continueBlock(read(marked)));
const tab = (marked: string) => show(changeIndent(read(marked), true));
const back = (marked: string) => show(changeIndent(read(marked), false));

describe('bold and italic', () => {
  test('keep each other', () => {
    assert.equal(italic('**⟦bold⟧**'), '***⟦bold⟧***');
    assert.equal(italic('***⟦bold⟧***'), '**⟦bold⟧**');
    assert.equal(bold('***⟦bold⟧***'), '*⟦bold⟧*');
  });

  test('go away again, also when their signs are selected', () => {
    assert.equal(bold('**⟦bold⟧**'), '⟦bold⟧');
    assert.equal(bold('⟦**bold**⟧'), '⟦bold⟧');
  });

  test('go around words next to each other as a whole, and away from some of them', () => {
    assert.equal(bold('**重要**⟦结论⟧'), '**重要⟦结论⟧**');
    assert.equal(bold('⟦重要⟧**结论**。'), '**⟦重要⟧结论**。');
    assert.equal(bold('**重要**⟦的⟧**结论**'), '**重要⟦的⟧结论**');
    assert.equal(bold('⟦获得**2024**年度⟧奖'), '**⟦获得2024年度⟧**奖');
    assert.equal(bold('获⟦得**20⟧24**年度'), '获**⟦得20⟧24**年度');
    assert.equal(italic('*p*⟦-value⟧ and *q*'), '*p⟦-value⟧* and *q*');
    assert.equal(bold('**one ⟦two⟧ three**'), '**one** ⟦two⟧ **three**');
    assert.equal(bold('**⟦重要⟧结论**'), '⟦重要⟧**结论**');
    assert.equal(bold('⟦**one** two\nthree⟧'), '**⟦one two**\n**three⟧**');
    assert.equal(italic('**one ⟦two⟧ three**'), '**one *⟦two⟧* three**');
    assert.equal(bold('**one** ⟦two⟧'), '**one** **⟦two⟧**');
  });

  test('leave formulas, code and other stars as they are', () => {
    assert.equal(italic('⟦Both $x^*$ and $y^*$ hold.⟧'), '*⟦Both $x^*$ and $y^*$ hold.⟧*');
    assert.equal(bold('⟦Use `x**2` or `y**2` here.⟧'), '**⟦Use `x**2` or `y**2` here.⟧**');
    assert.equal(italic(String.raw`The policy $\pi^*$ is ⟦unique⟧ if $V^*$ is.`), String.raw`The policy $\pi^*$ is *⟦unique⟧* if $V^*$ is.`);
    assert.equal(italic(String.raw`\*⟦p⟧ < 0.05, \*\*p < 0.01`), String.raw`\**⟦p⟧* < 0.05, \*\*p < 0.01`);
    assert.equal(bold('text $a⟦b⟧c$'), 'text **$a⟦b⟧c$**');
    assert.equal(italic('⟦Ada*, Bob*, Carl⟧'), '<i>⟦Ada*, Bob*, Carl⟧</i>', 'signs that would show up become HTML');
    assert.equal(italic('<i>⟦Ada*, Bob*, Carl⟧</i>'), '⟦Ada*, Bob*, Carl⟧');
  });

  test('take whole links and other marks along', () => {
    assert.equal(bold('⟦**Ada** and **Charles**⟧'), '**⟦Ada and Charles⟧**');
    assert.equal(bold('see [the ⟦page](u) now⟧'), 'see **[the ⟦page](u) now⟧**');
    assert.equal(bold('**see [the ⟦page⟧](u) now**'), '**see** [the ⟦page⟧](u) **now**');
    assert.equal(bold('*a ⟦b* c⟧'), '***a ⟦b* c⟧**');
  });

  test('change only the look of the words, whatever stands around them', () => {
    /** Each letter with whether it is bold and italic */
    const lettersOf = (nodes: Nodes[], marks: string[] = []): string[] => nodes.flatMap((node) => {
      if ('children' in node) return lettersOf(node.children, [...marks, node.type === 'tagged' ? node.data!.hName! : node.type === 'emphasis' ? 'em' : node.type]);
      return [...('value' in node ? node.value : node.type)].filter((letter) => letter.trim()).map((letter) => [letter, ...['strong', 'em'].filter((mark) => marks.includes(mark))].join(' '));
    });
    const plain = (letters: string[]) => letters.map((letter) => letter.split(' ')[0]).join('');
    const clean = ['one', 'two', ' ', ' ', '重要', '。', '“', '”', ',', '(', ')', '$x^*$', '`a**b`', '[link](u)', '[a *b* c](u)', '重**四**要', ' *five* ', 'a ***six*** b', ' <b>(seven)</b>', String.raw`\*`];
    const run = (words: string[], check: (text: string, next: Writing, mark: '**' | '*') => void) => {
      const lines = fc.array(fc.constantFrom(...words), { minLength: 1, maxLength: 9 }).map((parts) => parts.join(''));
      fc.assert(fc.property(lines, fc.nat(), fc.nat(), fc.constantFrom('**' as const, '*' as const), (text, one, other, mark) => {
        const [start, end] = [one % (text.length + 1), other % (text.length + 1)].sort((a, b) => a - b);
        // Nobody selects half of \* or half of a tag
        if ([start, end].some((at) => /\\$|<\/?b?$/.test(text.slice(0, at)))) return;
        const next = toggleMark({ text, start, end }, mark, 'example');
        if (!next.text.includes('example')) check(text, next, mark);
      }), { numRuns: 2000 });
    };
    const read = (text: string) => lettersOf(readLine(text));
    run([...clean, '*', '**', '***', '_', '<b>', 'https://a.org/x*y '], (text, next) => assert.equal(plain(read(next.text)), plain(read(text)), `${text} → ${next.text}`));
    // A second press takes back what the first one did to the words that are still selected
    run(clean, (text, next, mark) => {
      if (next.text === text) return;
      const count = (line: string) => read(line).filter((letter) => letter.split(' ').includes(mark === '*' ? 'em' : 'strong')).length;
      const again = toggleMark(next, mark, 'example').text;
      assert.ok((count(next.text) - count(text)) * (count(again) - count(next.text)) <= 0 && again !== next.text, `${text} → ${next.text} → ${again}`);
    });
  });

  test('leave spaces and the signs of lists outside', () => {
    assert.equal(bold('a⟦ word ⟧here'), 'a **⟦word⟧** here');
    assert.equal(bold('⟦- one\n- two⟧'), '- **⟦one**\n- **two⟧**');
    assert.equal(bold('⟦one two\n\nthree four⟧'), '**⟦one two**\n\n**three four⟧**');
    assert.equal(bold('⟦## Title⟧'), '## **⟦Title⟧**');
  });

  test('start with an example, and end where the words end', () => {
    assert.equal(bold('a |'), 'a **⟦words⟧**');
    assert.equal(bold('a **⟦words⟧**'), 'a |');
    assert.equal(bold('**Bold words|** and'), '**Bold words**| and');
  });
});

describe('headings, lists and quotes', () => {
  test('take the place of each other', () => {
    assert.equal(block('## ')('### Sma|ll'), '## Sma|ll');
    assert.equal(block('## ')('- it|em'), '## it|em');
    assert.equal(block('- ')('## Ti|tle'), '- Ti|tle');
    assert.equal(block('1. ')('⟦- one\n- two⟧'), '⟦1. one\n2. two⟧');
  });

  test('go away from all lines', () => {
    const three = '⟦one\ntwo\nthree⟧';
    assert.equal(block('- ')(three), '⟦- one\n- two\n- three⟧');
    assert.equal(block('- ')('⟦- one\n- two\n- three⟧'), three);
    assert.equal(block('> ')('> wi|se'), 'wi|se');
  });

  test('do not run into the text around them', () => {
    assert.equal(block('- ')('Text.\non|e\nMore.'), 'Text.\n\n- on|e\n\nMore.');
    assert.equal(block('- ')('- one\n- tw|o'), '- one\n\ntw|o');
  });

  test('stay in their quote or box, whose head is not part of them', () => {
    const box = '> [!NOTE] Title\n> fir|st\n> second';
    assert.equal(block('- ')(box), '> [!NOTE] Title\n> - fir|st\n>\n> second');
    assert.equal(block('## ')(box), '> [!NOTE] Title\n> ## fir|st\n>\n> second');
    assert.equal(block('1. ')('⟦> [!NOTE]\n> one\n> two⟧'), '⟦> [!NOTE]\n> 1. one\n> 2. two⟧');
    assert.equal(block('1. ')('⟦> [!NOTE]\n> 1. one\n> 2. two⟧'), '⟦> [!NOTE]\n> one\n> two⟧');
    assert.equal(block('- ')('> [!NOTE]\n> |'), '> [!NOTE]\n> - |');
    assert.equal(block('- ')('> [!NO|TE]'), '> [!NO|TE]');
  });

  test('a quote goes around several paragraphs, and around a list', () => {
    assert.equal(block('> ')('⟦one\n\ntwo⟧'), '⟦> one\n>\n> two⟧');
    assert.equal(block('> ')('⟦> one\n>\n> two⟧'), '⟦one\n\ntwo⟧');
    assert.equal(block('> ')('⟦- one\n  - two⟧'), '⟦> - one\n>   - two⟧');
    assert.equal(bold('⟦> - one⟧'), '> - **⟦one⟧**');
  });
});

describe('Enter and Tab', () => {
  test('go on with a list', () => {
    assert.equal(enter('- one|'), '- one\n- |');
    assert.equal(enter('9. nine|'), '9. nine\n10. |');
    assert.equal(enter('- [x] done|'), '- [x] done\n- [ ] |');
    assert.equal(enter('> wise|'), '> wise\n> |');
    assert.equal(enter('- 雪|落'), '- 雪\n- |落');
  });

  test('end a list or quote at an empty point, and what follows is not part of it', () => {
    assert.equal(enter('- one\n- |'), '- one\n\n|');
    assert.equal(enter('- one\n- |\nNext.'), '- one\n\n|\nNext.');
    assert.equal(enter('- one\n  - |'), '- one\n- |');
    assert.equal(enter('> wise\n> |'), '> wise\n\n|');
    assert.equal(enter('> - wise\n> - |'), '> - wise\n>\n> |');
    assert.equal(enter('One\n\n- |'), 'One\n\n|');
    assert.equal(enter('- |'), '|');
  });

  test('do nothing special elsewhere', () => {
    assert.equal(enter('Text|'), undefined);
    assert.equal(enter('```\n- one|\n```'), undefined);
    assert.equal(tab('Text|'), undefined);
  });

  test('indent code', () => {
    assert.equal(tab('```\ndef f(x):\n|\n```'), '```\ndef f(x):\n    |\n```');
    assert.equal(enter('```\n    y = x|\n```'), '```\n    y = x\n    |\n```');
    assert.equal(back('```\n    |\n```'), '```\n|\n```');
    assert.equal(tab('⟦```\na\n\nb\n```⟧'), '⟦```\n    a\n\n    b\n```⟧');
    assert.equal(tab('```|\na\n```'), '```|\na\n```');
  });

  test('indent code that is in a box, a quote or a list', () => {
    assert.equal(tab('> [!NOTE]\n> ```\n> def f(x):\n> |\n> ```'), '> [!NOTE]\n> ```\n> def f(x):\n>     |\n> ```');
    assert.equal(back('> ```\n>     x|\n> ```'), '> ```\n> x|\n> ```');
    assert.equal(enter('> ```\n>     x|\n> ```'), '> ```\n>     x\n>     |\n> ```');
    assert.equal(enter('> ```python|\n> x\n> ```'), '> ```python\n> |\n> x\n> ```');
    const list = '- one\n    - two\n        ```\n        x';
    assert.equal(tab(`${list}|`), '- one\n    - two\n        ```\n            x|');
    // Code never leaves its list
    assert.equal(back('- one\n  ```\n    x|'), '- one\n  ```\n  x|');
    assert.equal(enter(`${list}|`), `${list}\n        |`);
    assert.equal(enter('1. ```python|'), '1. ```python\n   |');
    assert.equal(tab('⟦> ```\n> a\n>\n> b\n> ```⟧'), '⟦> ```\n>     a\n>\n>     b\n> ```⟧');
  });

  test('code ends where its last signs are typed, also below an indented line', () => {
    const end = (marked: string, typed?: string) => show(endCode(read(marked), typed));
    assert.equal(end('```python\ndef f():\n    return 1\n    ``|', '`'), '```python\ndef f():\n    return 1\n```|');
    assert.equal(end('> ~~~\n>     x\n>     ~~|', '~'), '> ~~~\n>     x\n> ~~~|');
    assert.equal(end('- ```\n      x\n      ``|\n\nText', '`'), '- ```\n      x\n  ```|\n\nText');
    for (const other of ['```\n    a``|', '```\n    `|', '````\n    ``|', 'Text ``|', '``|']) assert.equal(end(other, '`'), undefined, other);
    // On a phone, only Enter can be heard
    assert.equal(enter('```\n    x\n    ```|'), '```\n    x\n```\n|');
    assert.equal(enter('> ```\n>     x\n>     ```|'), '> ```\n>     x\n> ```\n> |');
  });

  test('move a point in and out, and count again', () => {
    assert.equal(tab('1. one\n2. two|'), '1. one\n   1. two|');
    assert.equal(back('1. one\n   1. two|'), '1. one\n2. two|');
    assert.equal(back('- one|'), '- one|');
  });
});

describe('links, blocks and notes', () => {
  test('an address on words makes a link', () => {
    assert.equal(show(linkTo(read('see ⟦the notes ⟧now'), 'https://example.org')), 'see [the notes](https://example.org) |now');
    assert.equal(linkTo(read('see| it'), 'https://example.org'), undefined);
    assert.equal(linkTo(read('⟦see⟧ it'), 'no address'), undefined);
    assert.equal(show(addLink(read('⟦https://example.org⟧'), 'words')), '[⟦words⟧](https://example.org)');
    assert.equal(show(linkTo(read('⟦it⟧'), 'https://example.org/a_(b)')), '[it](https://example.org/a_(b))|');
    assert.equal(show(linkTo(read('⟦it⟧'), 'https://example.org/a)b')), '[it](https://example.org/a%29b)|');
    // The usual way to a link: the button first, and then the address
    assert.equal(linkTo(addLink(read('see ⟦it⟧'), 'words'), 'https://example.org'), undefined);
    assert.equal(linkTo(read('[it](⟦old⟧)'), 'https://example.org'), undefined);
  });

  test('a picture never cuts a sentence', () => {
    assert.equal(show(insertBlock(read('One sen|tence.\n\nMore.'), '![](/a.png)')), 'One sentence.\n\n![](/a.png)\n\n|More.');
    assert.equal(show(insertBlock(read('|'), '![](/a.png)')), '![](/a.png)\n\n|');
    assert.equal(show(insertBlock(read('One\n\n|- two'), '---')), 'One\n\n---\n\n|- two');
  });

  test('a block stays in the box where it is wanted', () => {
    assert.equal(show(insertBlock(read('> [!NOTE]\n> on|e\n> two'), '![](/a.png)')), '> [!NOTE]\n> one\n>\n> ![](/a.png)\n>\n> |two');
    assert.equal(show(insertBlock(read('> [!NOTE]\n> |\n\nAfter.'), '![](/a.png)')), '> [!NOTE]\n>\n> ![](/a.png)\n>\n> |\n\nAfter.');
    assert.equal(show(addSource(read('> [!NOTE]\n> |'), 'formula', 'x')), '> [!NOTE]\n>\n> $$\n> ⟦x⟧\n> $$\n>\n> \n\n');
    assert.equal(show(addSource(read('> ⟦a\n> b⟧\n> c'), 'code', 'x')), '> ```\n> a\n> b|\n> ```\n>\n> c');
    assert.equal(pictureAt('> ![A](/a.png)', 5)?.alt, 'A');
  });

  test('a formula does not take its sentence apart', () => {
    const formula = (marked: string) => show(addFormula(read(marked), 'x'));
    assert.equal(formula('Some ⟦E=mc^2⟧ in a sentence.'), 'Some $⟦E=mc^2⟧$ in a sentence.');
    assert.equal(formula('Some $⟦E=mc^2⟧$ in a sentence.'), 'Some ⟦E=mc^2⟧ in a sentence.');
    assert.equal(formula('It is |.'), 'It is $⟦x⟧$.');
    assert.equal(formula('One.\n\n|'), 'One.\n\n$$\n⟦x⟧\n$$\n\n');
    assert.equal(formula('⟦E=mc^2⟧'), '$$\nE=mc^2|\n$$\n\n');
    assert.equal(formula('- ⟦E=mc^2⟧'), '$$\nE=mc^2|\n$$\n\n');
  });

  test('a table or a line takes nothing away', () => {
    assert.equal(show(insertBlock(read('One ⟦or two⟧ words.'), '---')), 'One or two words.\n\n---\n\n|');
    assert.equal(show(insertBlock(read('```\na⟦b⟧\nc\n```\nMore.'), '---')), '```\nab\nc\n```\n\n---\n\n|More.');
  });

  test('selected words become code or a formula', () => {
    const [code, formula] = [(marked: string) => show(addSource(read(marked), 'code', 'x')), (marked: string) => show(addSource(read(marked), 'formula', 'x'))];
    assert.equal(code('|'), '```python\n⟦x⟧\n```\n\n');
    assert.equal(code('Text.\n⟦for a in b:\n  print(a)\n⟧More.'), 'Text.\n\n```\nfor a in b:\n  print(a)|\n```\n\nMore.');
    assert.equal(code('Run ⟦`a + b`⟧ first'), 'Run\n\n```\na + b|\n```\n\nfirst');
    assert.equal(code('⟦a ``` b⟧'), '````\na ``` b|\n````\n\n');
    assert.equal(formula('- ⟦$x^2$⟧'), '$$\nx^2|\n$$\n\n');
  });

  test('selected lines go into a box', () => {
    const box = (marked: string) => show(addBox(read(marked), '[!TIP]- Hint', 'x'));
    assert.equal(box('One.|'), 'One.\n\n> [!TIP]- Hint\n> ⟦x⟧\n\n');
    assert.equal(box('One.\n\nT⟦wo\n\n- thr⟧ee\nfour'), 'One.\n\n> [!TIP]- Hint\n> Two\n>\n> - three|\n\nfour');
    assert.equal(box('```\na⟦b\n```\nc⟧'), '```\nab\n```\nc\n\n> [!TIP]- Hint\n> ⟦x⟧\n\n');
  });

  test('no word gets lost on the way into a block', () => {
    const text = fc.string({ unit: fc.constantFrom('a', '雪', ' ', '\n', '- ', '> ', '1. ', '`', '```', '$', '$$'), maxLength: 14 });
    const lettersOf = (words: string) => words.replace(/[^a雪]/g, '');
    fc.assert(fc.property(text, fc.nat(), fc.nat(), (words, a, b) => {
      const [start, end] = [a % (words.length + 1), b % (words.length + 1)].sort((x, y) => x - y);
      for (const mark of ['- ', '1. ', '## ', '> ']) assert.equal(lettersOf(toggleBlock({ text: words, start, end }, mark).text), lettersOf(words));
      for (const next of [insertBlock({ text: words, start, end }, 'X'), addSource({ text: words, start, end }, 'code', 'X'), addSource({ text: words, start, end }, 'formula', 'X'), addBox({ text: words, start, end }, 'X', 'X')]) {
        assert.equal(lettersOf(next.text), lettersOf(words));
        assert.ok(next.start >= 0 && next.start <= next.end && next.end <= next.text.length);
      }
    }), { numRuns: 1000 });
  });

  test('a pasted list does not start in the middle of a sentence', () => {
    assert.equal(show(insertFormatted(read('One| two'), '- a\n- b\n')), 'One\n\n- a\n- b|\n\ntwo');
    assert.equal(show(insertFormatted(read('One | two'), '**bold**')), 'One **bold**| two');
    assert.equal(show(insertFormatted(read('|'), '## Title\n\nText.')), '## Title\n\nText.|');
  });

  test('what is pasted into a box, a quote or a point stays in there', () => {
    const plain = (marked: string, words: string) => show(insertText(read(marked), words));
    assert.equal(plain('> [!NOTE] Theorem\n> |', 'First.\n\nSecond.'), '> [!NOTE] Theorem\n> First.\n>\n> Second.|');
    assert.equal(show(insertFormatted(read('> [!NOTE] Theorem\n> |'), 'First.\n\n- a\n- b')), '> [!NOTE] Theorem\n> First.\n>\n> - a\n> - b|');
    assert.equal(show(insertFormatted(read('> One| two'), '- a')), '> One\n>\n> - a|\n>\n> two');
    assert.equal(plain('  - |', 'One\ntwo'), '  - One\n    two|');
    assert.equal(plain('Text|', 'a\n\nb'), 'Texta\n\nb|');
    assert.equal(plain('```\n> |\n```', 'a\nb'), '```\n> a\nb|\n```');
    for (const insert of [insertText, insertFormatted]) {
      const paste = (marked: string, words: string) => show(insert(read(marked), words));
      assert.equal(paste('> [!NOTE] Title\n> |', 'One.\n\n> Two.\n\nThree.'), '> [!NOTE] Title\n> One.\n>\n> > Two.\n>\n> Three.|');
      assert.equal(paste('> |', '> One.\n\nTwo.'), '> > One.\n>\n> Two.|');
      assert.equal(paste('> |', '```\n> a\n```'), '> ```\n> > a\n> ```|');
      assert.equal(paste('- |', 'One.\n\n- a\n- b\n\nTwo.'), '- One.\n\n  - a\n  - b\n\n  Two.|');
      assert.equal(paste('> 1. |', 'One.\n\n> Two.\n\n1. a'), '> 1. One.\n>\n>    > Two.\n>\n>    1. a|');
    }
    // Lines that bring their signs along do not get them twice
    assert.equal(plain('> |', '> a\n> b'), '> a\n> b|');
    assert.equal(plain('- |', 'a\n- b\n  c\n- d'), '- a\n- b\n  c\n- d|');
    assert.equal(plain('> - |', '> a\n> - b'), '> - a\n> - b|');
    assert.equal(plain('> |', 'a\n'), '> a\n> |');
  });

  test('what is pasted into code stays in its box or list', () => {
    const paste = (marked: string, pasted: string) => show(insertText(read(marked), pasted));
    assert.equal(paste('> ```\n> |\n> ```', 'a\n    b'), '> ```\n> a\n>     b|\n> ```');
    assert.equal(paste('> ```\n> |\n> ```', 'a\n> b'), '> ```\n> a\n> b|\n> ```');
    assert.equal(paste('- ```\n  |\n  ```', 'a\nb'), '- ```\n  a\n  b|\n  ```');
    assert.equal(paste('```\n|\n```', 'a\n\nb'), '```\na\n\nb|\n```');
  });

  test('what is pasted into a cell never breaks the table', () => {
    // The bar is a sign of tables, so here a caret is the cursor
    const paste = (marked: string, pasted: string, insert = insertText) => {
      const start = marked.indexOf('^');
      const next = insert({ text: marked.replace('^', ''), start, end: start }, pasted);
      return `${next.text.slice(0, next.end)}^${next.text.slice(next.end)}`;
    };
    const head = '| A | B |\n| --- | --- |\n';
    assert.equal(paste(`${head}| 1^ | 2 |`, '0.12\n'), `${head}| 10.12^ | 2 |`);
    assert.equal(paste(`${head}| ^ | 2 |`, ' a\n\nb'), `${head}| a b^ | 2 |`);
    assert.equal(paste('| A^ | B |\n| --- | --- |', 'a\nb'), '| Aa b^ | B |\n| --- | --- |');
    assert.equal(paste('> A | B\n> --- | ---\n> 1 | ^', 'a\nb'), '> A | B\n> --- | ---\n> 1 | a b^');
    assert.equal(paste(`${head}| ^ | 2 |`, 'One\n\nTwo', insertFormatted), `${head}| One Two^ | 2 |`);
    // Another table does not fit into a cell, so it goes behind this one
    assert.equal(paste(`${head}| ^ | 2 |\n| 3 | 4 |\n\nText`, '| 5 |\n| --- |', insertFormatted), `${head}|  | 2 |\n| 3 | 4 |\n\n| 5 |\n| --- |\n\n^Text`);
    for (const other of ['A | B^\n\nText', `Text^\n${head}`, `${head}| 1 | 2 |\n\nText^`]) assert.equal(paste(other, 'a\nb'), other.replace('^', 'a\nb^'));
  });

  test('a pasted list or heading takes the place of a sign without words', () => {
    const formatted = (marked: string, words: string) => show(insertFormatted(read(marked), words));
    assert.equal(formatted('- |', '- x\n- y'), '- x\n- y|');
    assert.equal(formatted('- a\n  - |', '- x\n- y'), '- a\n  - x\n  - y|');
    assert.equal(formatted('- a|', '- x\n- y'), '- a\n- x\n- y|');
    assert.equal(formatted('> 1. |', '1. x\n2. y'), '> 1. x\n> 2. y|');
    assert.equal(formatted('## |', '## Copied heading'), '## Copied heading|');
    assert.equal(formatted('- |', '```js\nx\n```'), '- ```js\n  x\n  ```|');
    assert.equal(show(insertText(read('- |'), '- x\n- y')), '- x\n- y|');
  });

  test('a note gets the next number', () => {
    assert.equal(show(addFootnote(read('One[^1] two|.\n\n[^1]: First.\n'), 'Note')), 'One[^1] two[^2].\n\n[^1]: First.\n[^2]: ⟦Note⟧\n');
  });

  test('a picture keeps every sign of its description and caption', () => {
    fc.assert(fc.property(fc.string(), fc.string(), (alt, caption) => {
      const flat = (text: string) => text.replace(/\s*\n\s*/g, ' ');
      const line = writePicture({ alt, caption, address: '/a b.png' });
      const found = pictureAt(`Text\n\n${line}\n`, 8);
      assert.deepEqual([found?.alt, found?.caption, found?.address], [flat(alt), flat(caption), '/a b.png']);
    }), { numRuns: 300 });
  });

  test('the length counts words and Chinese characters', () => {
    assert.deepEqual(lengthOf('Two words, 三个字 and [a link](https://example.org/not/this).'), { words: 5, letters: 3, minutes: 1 });
  });
});

describe('the drawn copy', () => {
  const signs = fc.stringMatching(/^(?:[-*_`#>|$[\]()!\\~ \n]|[a-z雪]|\d\. |\*\*|```|\$\$){0,60}$/);

  test('has every letter of the text', () => {
    fc.assert(fc.property(signs, (text) => {
      const lines = readLines(text);
      assert.equal(lines.map((line) => line.text).join('\n'), text);
      for (const line of lines) assert.equal(readTokens(line).map((token) => token.text).join(''), line.text);
    }), { numRuns: 1000 });
  });

  test('knows code in lists, quotes and boxes, and where it ends', () => {
    const kinds = (text: string) => readLines(text).map(({ kind }) => kind[0]).join('');
    assert.equal(kinds('> ```\n> a\n>\n> ```\n> b'), 'fccft');
    assert.equal(kinds('- a\n    - b\n        ```\n        c\n        ```\n- d'), 'ttfcft');
    assert.equal(kinds('1. ```js\n   c\n   ```'), 'fcf');
    assert.equal(kinds('> $$\n> x\n> $$\n> a'), 'fmft');
    // Code ends with the quote or the point that it is in
    assert.equal(kinds('> ```\n> a\nText'), 'fct');
    assert.equal(kinds('- ```\n  a\nText'), 'fct');
    // Four spaces make code of another kind, which has no signs
    assert.equal(kinds('    ```\n    a'), 'tt');
    assert.deepEqual(readTokens(readLines('> ```\n> a')[1]), [{ text: '> ', kind: 'sign' }, { text: 'a', kind: 'code' }]);
  });

  test('knows code', () => {
    const text = 'a\n```js\n- b\n```\nc';
    assert.deepEqual(readLines(text).map(({ kind }) => kind), ['text', 'fence', 'code', 'fence', 'text']);
    assert.equal(isInCode(text, text.indexOf('b')), true);
    assert.equal(isInCode(text, text.indexOf('c')), false);
  });
});

describe('the cursor after a change from outside', () => {
  const after = (before: string, now: string) => {
    const change = changeBetween(before, now);
    return change.start + change.added.length;
  };

  test('is where something has changed', () => {
    assert.equal(after('one again two', 'one two'), 4);
    assert.equal(after('one two', 'one more two'), 9);
  });

  test('stays at its letter', () => {
    fc.assert(fc.property(fc.string(), fc.string(), fc.string(), fc.string(), (start, removed, added, end) => {
      const [before, now] = [start + removed + end, start + added + end];
      const change = changeBetween(before, now);
      assert.equal(now, before.slice(0, change.start) + change.added + before.slice(change.start + change.removed));
      const at = before.length - Math.floor(end.length / 2);
      if (at > change.start + change.removed) assert.equal(now.slice(placeAfter(change, at)), before.slice(at));
    }), { numRuns: 500 });
  });

  test('and the line ends of the file stay', () => {
    assert.equal(withLineEnds('a\nb', 'x\r\ny'), 'a\r\nb');
    assert.equal(withLineEnds('a\nb', 'x\ny'), 'a\nb');
  });
});

test('the cursor stays between the same words when another program changes the text', () => {
  const before = 'One.\n\nTwo is here.\n\nThree.\n';
  const place = (text: string, marked: string) => {
    const at = marked.indexOf('|');
    const after = text.replace('|', '');
    const next = samePlace(marked.replace('|', ''), after, at);
    return after.slice(0, next) + '|' + after.slice(next);
  };
  const cases = [
    ['One.\n\nTwo is| here.\n\nThree.\n', 'One.\n\nTwo is| here.\n\nThree.\n\nFour.\n'],
    ['One.\n\nTwo is| here.\n\nThree.\n', 'Zero.\n\nOne.\n\nTwo is| here.\n\nThree.\n'],
    ['One.\n\nTwo is| here.\n\nThree.\n', 'Zero.\n\nOne.\n\nTwo is| here.\n\nThree.\n\nFour.\n'],
    ['One.\n|\nTwo is here.\n\nThree.\n', 'Zero.\n\nOne.\n|\nTwo is here.\n\nThree!\n'],
    ['One.\n\nTwo is here.\n\nThree.|\n', 'One.\n\nTwo is here.\n\nThree.|\n\nFour.\n'],
    ['One.\n\nTwo| is here.\n\nThree.\n', 'One.\n\nSomething else|\n\nThree.\n'],
  ];
  for (const [marked, after] of cases) assert.equal(place(after, marked), after);
  assert.equal(samePlace(before, before, 7), 7);
});

test('a word that is ready after another program has changed the text stands at its place, and nothing else is lost', () => {
  const before = 'One.\n\nTwo is here.\n\nThree.\n';
  const cases = [
    ['One.\n\nTwo 中文is here.\n\nThree.\n', 'Zero.\n\nOne.\n\nTwo is here.\n\nThree.\n\nFour.\n', 'Zero.\n\nOne.\n\nTwo 中文is here.\n\nThree.\n\nFour.\n'],
    ['One.\n\n中文 is here.\n\nThree.\n', 'Zero.\n\nOne.\n\nTwo is here.\n\nThree.\n', 'Zero.\n\nOne.\n\n中文 is here.\n\nThree.\n'],
    ['One.\n\n中文 is here.\n\nThree.\n', 'One.\n\nSomething else.\n\nThree.\n', 'One.\n\n中文Something else.\n\nThree.\n'],
    [before, 'New.\n', 'New.\n'],
  ];
  for (const [typed, after, both] of cases) assert.equal(retype(before, typed, after), both);
});
