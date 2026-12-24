/** An icon as plain data, so that a page only carries the icons it shows. */
export type IconData =
  | { type: 'svg'; shapes: Array<[tag: string, attributes: Record<string, string>]> }
  | { type: 'emoji'; text: string }
  | { type: 'image'; src: string };
