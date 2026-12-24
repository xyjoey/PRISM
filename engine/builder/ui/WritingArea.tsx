import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject, type TextareaHTMLAttributes } from 'react';
import { isHeading, readLines, readTokens, type LineKind } from '../model/highlight.ts';

/** Finds places in a text on the screen, which a textarea cannot tell. */
export interface Places {
  /** Height of a letter on the screen */
  at: (offset: number) => { top: number; bottom: number } | undefined;
  /** The place in the text below a point of the screen */
  from: (x: number, y: number) => number | undefined;
}

interface WritingAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  area: RefObject<HTMLTextAreaElement | null>;
  places: Ref<Places>;
  value: string;
  rows: number;
}

const Line = memo(function Line({ text, kind, quote }: { text: string; kind: LineKind; quote?: string }) {
  const line = { text, kind, quote };
  return (
    <div data-kind={kind === 'text' ? (isHeading(line) ? 'heading' : undefined) : 'code'}>
      {text === '' ? <br /> : readTokens(line).map((token, index) => (token.kind ? <span key={index} className={`token-${token.kind}`}>{token.text}</span> : token.text))}
    </div>
  );
});

// Phones and tablets of Apple give a textarea a space at its sides that nothing else has
const isApart = () => CSS.supports('-webkit-touch-callout', 'none');

/**
 * A textarea with see-through letters above a drawn copy of its text. The copy gives the area its height, shows signs in
 * a soft colour and knows where every letter is. Both have the same font, size and width, so they break lines alike.
 * Where a browser does that differently, the area shows its own letters.
 */
export default function WritingArea({ area, places, value, rows, className = '', ...rest }: WritingAreaProps) {
  const copy = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => readLines(value), [value]);
  const [isPlain, setPlain] = useState(isApart);

  useEffect(() => {
    // Kept here, because sizes are also told once after the area is gone
    const [textarea, drawn] = [area.current!, copy.current!];
    const check = () => {
      textarea.style.height = '0';
      const height = textarea.scrollHeight;
      textarea.style.height = '';
      const end = drawn.lastElementChild!.getBoundingClientRect().bottom - drawn.getBoundingClientRect().top + parseFloat(getComputedStyle(drawn).paddingBottom);
      if (Math.abs(height - end) > 4) setPlain(true);
      drawn.style.paddingBottom = height > end + 4 ? `calc(${height - end}px + 3lh)` : '';
    };
    // Not at every letter, because it measures the whole text
    let timer = setTimeout(check, 400);
    let { offsetWidth: width } = drawn;
    const observer = new ResizeObserver(() => {
      if (drawn.offsetWidth === width) return;
      width = drawn.offsetWidth;
      // Later, because browsers complain when something changes its size while they tell about sizes
      clearTimeout(timer);
      timer = setTimeout(check, 50);
    });
    observer.observe(drawn);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [value, area]);

  useImperativeHandle(places, () => ({
    at(offset) {
      const text = area.current!.value;
      const start = text.lastIndexOf('\n', offset - 1) + 1;
      const line = copy.current!.children[text.slice(0, start).split('\n').length - 1];
      if (!line) return undefined;
      const nodes = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let rest = offset - start;
      for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        if (rest > node.nodeValue!.length) {
          rest -= node.nodeValue!.length;
          continue;
        }
        const range = document.createRange();
        range.setStart(node, Math.max(0, rest - 1));
        range.setEnd(node, Math.max(rest, 1));
        const box = [...range.getClientRects()].at(-1);
        if (box) return box;
      }
      return line.getBoundingClientRect();
    },
    from(x, y) {
      // The copy lies below, so the area has to let the question through
      area.current!.style.pointerEvents = 'none';
      copy.current!.style.pointerEvents = 'auto';
      const caret = document.caretPositionFromPoint?.(x, y);
      const range = caret ? undefined : document.caretRangeFromPoint?.(x, y);
      area.current!.style.pointerEvents = '';
      copy.current!.style.pointerEvents = '';
      const [node, offset] = [caret?.offsetNode ?? range?.startContainer, caret?.offset ?? range?.startOffset ?? 0];
      if (!node || !copy.current!.contains(node)) return undefined;
      const line = [...copy.current!.children].findIndex((other) => other.contains(node));
      if (line < 0) return undefined;
      const before = document.createRange();
      before.setStart(copy.current!.children[line], 0);
      before.setEnd(node, offset);
      return area.current!.value.split('\n').slice(0, line).reduce((sum, text) => sum + text.length + 1, 0) + before.toString().length;
    },
  }), [area]);

  return (
    <div className={`writing-area ${className}`} data-plain={isPlain ? '' : undefined}>
      <div ref={copy} className="writing-copy" aria-hidden style={{ '--rows': rows } as React.CSSProperties}>
        {lines.map(({ text, kind, quote }, index) => <Line key={index} text={text} kind={kind} quote={quote} />)}
      </div>
      <textarea ref={area} value={value} {...rest} />
    </div>
  );
}
