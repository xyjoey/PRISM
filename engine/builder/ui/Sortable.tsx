import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { GripVertical } from 'lucide-react';
import { useStudio } from './studio.ts';

interface SortableProps {
  names: string[];
  /** Something that stays the same for an item in another place, so that its fields and the cursor go along */
  keys?: number[];
  /** Returns whether the item was moved. */
  onMove: (from: number, to: number) => boolean;
  children: (index: number, handle: ReactNode) => ReactNode;
  className?: string;
}

interface Drag {
  from: number;
  to: number;
  start: number;
  shift: number;
  /** Middle and height of every item when the drag began */
  items: Array<{ middle: number; height: number }>;
}

/** A list whose items can be dragged by a handle, or moved with the arrow keys while the handle has the focus. */
export default function Sortable({ names, keys, onMove, children, className }: SortableProps) {
  const { t, tell } = useStudio();
  const list = useRef<HTMLUListElement>(null);
  const [current, setDrag] = useState<Drag | null>(null);
  // Another program can change the list in the meantime
  const drag = current?.items.length === names.length ? current : null;

  const place = (from: number, items: Drag['items'], shift: number) => {
    const middle = items[from].middle + shift;
    return items.filter((item, index) => index !== from && item.middle + (index > from ? -items[from].height / 2 : items[from].height / 2) < middle).length;
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, index: number) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const items = [...list.current!.children].map((item) => {
      const { top, height } = item.getBoundingClientRect();
      return { middle: top + height / 2, height };
    });
    setDrag({ from: index, to: index, start: event.clientY, shift: 0, items });
  };

  const moveDrag = (event: PointerEvent) => {
    if (!drag) return;
    const shift = event.clientY - drag.start;
    setDrag({ ...drag, shift, to: place(drag.from, drag.items, shift) });
  };

  const endDrag = (moves: boolean) => {
    if (drag && moves && drag.to !== drag.from) onMove(drag.from, drag.to);
    setDrag(null);
  };

  const moveByKey = (event: KeyboardEvent, index: number) => {
    if (event.key === 'Escape') return setDrag(null);
    const to = event.key === 'ArrowUp' ? index - 1 : event.key === 'ArrowDown' ? index + 1 : -1;
    if (to < 0 || to >= names.length) return;
    event.preventDefault();
    if (!onMove(index, to)) return;
    tell(t('moved', { place: to + 1, count: names.length }));
    requestAnimationFrame(() => list.current?.children[to]?.querySelector<HTMLElement>('.handle')?.focus());
  };

  const shiftOf = (index: number) => {
    if (!drag) return 0;
    if (index === drag.from) return drag.shift;
    const { height } = drag.items[drag.from];
    if (index > drag.from && index <= drag.to) return -height;
    if (index < drag.from && index >= drag.to) return height;
    return 0;
  };

  return (
    <ul ref={list} className={className} data-dragging={drag ? '' : undefined}>
      {names.map((name, index) => (
        <li key={keys?.[index] ?? index} data-dragged={drag?.from === index ? '' : undefined} style={drag ? { transform: `translateY(${shiftOf(index)}px)` } : undefined}>
          {children(
            index,
            <button
              type="button"
              className="handle"
              aria-label={t('move', { what: name })}
              onPointerDown={(event) => startDrag(event, index)}
              onPointerMove={moveDrag}
              onPointerUp={() => endDrag(true)}
              onPointerCancel={() => endDrag(false)}
              onKeyDown={(event) => moveByKey(event, index)}
            >
              <GripVertical size={16} />
            </button>,
          )}
        </li>
      ))}
    </ul>
  );
}
