/** Finds the line number, counted from 1, of a position in the text. */
export function lineCounter(text: string): (index: number) => number {
  const starts = [0];
  for (let at = text.indexOf('\n'); at >= 0; at = text.indexOf('\n', at + 1)) starts.push(at + 1);

  return (index) => {
    let low = 0;
    let high = starts.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (starts[middle] <= index) low = middle + 1;
      else high = middle;
    }
    return low;
  };
}

/** One line of the text, short enough for a message. */
export function excerpt(text: string, line: number): string {
  const content = text.split('\n')[line - 1]?.trim() ?? '';
  return content.length > 60 ? `${content.slice(0, 59)}…` : content;
}
