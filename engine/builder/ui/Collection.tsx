import { useDeferredValue, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ListChecks, Search, X } from 'lucide-react';
import { fold, wordsOf } from '../model/words.ts';
import { Select } from './controls.tsx';
import { useStudio } from './studio.ts';

/** Shorter lists are clear at a glance, and need no search. */
export const MANY = 8;
/** Entries that are drawn at first, and again whenever the end comes into view */
const PART = 60;

export interface Filter<Item> {
  value: string;
  name: string;
  /** Heading above filters of the same kind */
  group?: string;
  test: (item: Item) => boolean;
}

export interface Sorting<Item> {
  value: string;
  name: string;
  /** Missing for the order in which the items come */
  compare?: (a: Item, b: Item) => number;
}

export interface CollectionProps<Item> {
  /** Search and filter stay while one of the entries is open */
  id: string;
  /** In their usual order */
  items: Item[];
  /** What it is known by when others come and go. Two can have the same, such as two links to one address. */
  keyOf: (item: Item) => string;
  nameOf: (item: Item) => string;
  /** Everything that a search finds the item by */
  wordsOf: (item: Item) => string[];
  filters?: Filter<Item>[];
  /** The usual order is the first one */
  sortings?: Sorting<Item>[];
  /** What can be done to the selected items. `end` ends the selection. */
  actions?: (selected: Item[], end: () => void) => ReactNode;
  className: string;
  children: (item: Item) => ReactNode;
  /** A search to begin with */
  search?: string;
}

interface Memory {
  query: string;
  filter: string;
  sorting: string;
  drawn: number;
  top: number;
}

const memories = new Map<string, Memory>();

/** Papers, posts, pages or files. Search, filters and selection appear when there are many of them. */
export default function Collection<Item>({ id, items, keyOf: textOf, nameOf, wordsOf: textsOf, filters = [], sortings = [], actions, className, children, search }: CollectionProps<Item>) {
  const { t, locale } = useStudio();
  const [memory, setMemory] = useState<Memory>(() => ({ query: '', filter: '', sorting: '', drawn: PART, top: 0, ...(search === undefined ? memories.get(id) : { query: search }) }));
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const last = useRef<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const end = useRef<HTMLLIElement>(null);

  const keys = keysOf(items, textOf);
  const keyOf = (item: Item) => keys.get(item)!;

  // Typing goes on while a long list is searched
  const query = useDeferredValue(memory.query);
  const words = wordsOf(query);
  const filter = filters.find(({ value }) => value === memory.filter);
  const sorting = sortings.find(({ value }) => value === memory.sorting);
  const found = items.filter((item) => (!filter || filter.test(item)) && (words.length === 0 || holdsAll(textsOf(item), words)));
  const shown = sorting?.compare ? found.sort(sorting.compare) : found;
  const drawn = shown.slice(0, memory.drawn);
  const isLong = items.length > MANY || memory.query !== '' || memory.filter !== '' || selected !== null;
  // What is filtered out is not selected, so that nothing happens to things that nobody sees
  const chosen = selected ? shown.filter((item) => selected.has(keyOf(item))) : [];

  const change = (next: Partial<Memory>) => {
    setMemory({ ...memory, drawn: PART, ...next });
    last.current = null;
  };

  useEffect(() => {
    // The panel scrolls, and not the list
    const panel = list.current!.closest('.panel')!;
    if (memory.top > 0) panel.scrollTop = memory.top;
    const keep = () => void memories.set(id, { ...memories.get(id)!, top: panel.scrollTop });
    panel.addEventListener('scroll', keep, { passive: true });
    return () => panel.removeEventListener('scroll', keep);
    // Only when the list opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => void memories.set(id, { ...memory, top: memories.get(id)?.top ?? 0 }), [id, memory]);

  const hasMore = shown.length > memory.drawn;
  useEffect(() => {
    if (!hasMore) return;
    const observer = new IntersectionObserver(([{ isIntersecting }]) => isIntersecting && setMemory((before) => ({ ...before, drawn: before.drawn + PART })), { rootMargin: '800px' });
    observer.observe(end.current!);
    return () => observer.disconnect();
  }, [hasMore, memory.drawn]);

  /** Selects or releases an item. With Shift, everything from the last one to this one gets the same state. */
  const toggle = (item: Item, isRange: boolean) => {
    const order = shown.map(keyOf);
    const [from, to] = [last.current === null ? -1 : order.indexOf(last.current), order.indexOf(keyOf(item))];
    const isOn = !selected?.has(keyOf(item));
    const range = isRange && from >= 0 ? order.slice(Math.min(from, to), Math.max(from, to) + 1) : [keyOf(item)];
    const next = new Set(selected);
    range.forEach((key) => (isOn ? next.add(key) : next.delete(key)));
    last.current = keyOf(item);
    setSelected(next);
  };

  const finish = () => {
    setSelected(null);
    last.current = null;
  };

  const pick = (event: MouseEvent, item: Item) => {
    const isAsked = selected !== null || event.metaKey || event.ctrlKey || event.shiftKey;
    if (!actions || !isAsked || (event.target as Element).closest('input')) return;
    event.preventDefault();
    event.stopPropagation();
    toggle(item, event.shiftKey);
  };

  const groups = [...new Set(filters.map(({ group }) => group))];
  return (
    <div className="collection" data-selecting={selected ? '' : undefined} onKeyDown={(event) => event.key === 'Escape' && selected && finish()}>
      {isLong && (
        <div className="collection-head">
          <label className="search">
            <Search size={16} />
            <input type="search" value={memory.query} placeholder={t('searchList')} aria-label={t('searchList')} onChange={(event) => change({ query: event.target.value })} />
          </label>
          <div className="row">
            {filters.length > 0 && (
              <Select
                label={t('show')}
                value={filter ? memory.filter : ''}
                onChange={(value) => change({ filter: value })}
                choices={[{ value: '', name: t('showAll') }]}
                groups={groups.map((group) => ({ name: group, choices: filters.filter((each) => each.group === group) }))}
              />
            )}
            {sortings.length > 0 && <Select label={t('sortBy')} value={sorting ? memory.sorting : sortings[0].value} choices={sortings} onChange={(value) => change({ sorting: value })} />}
            {actions && <button type="button" className="quiet" aria-pressed={selected !== null} onClick={() => (selected ? finish() : setSelected(new Set()))}><ListChecks size={16} />{t('select')}</button>}
          </div>
        </div>
      )}
      {items.length > 0 && shown.length === 0 && <p className="note" role="status">{t('noMatches')}</p>}
      <ul ref={list} className={className} aria-busy={query !== memory.query}>
        {drawn.map((item) => {
          const key = keyOf(item);
          return (
            <li key={key} data-selected={selected?.has(key) ? '' : undefined} onClickCapture={(event) => pick(event, item)}>
              {selected && (
                <label className="pick">
                  <input type="checkbox" checked={selected.has(key)} aria-label={t('selectNamed', { what: nameOf(item) })} onChange={(event) => toggle(item, (event.nativeEvent as globalThis.MouseEvent).shiftKey)} />
                </label>
              )}
              <div className="collection-item" inert={selected !== null}>{children(item)}</div>
            </li>
          );
        })}
        {hasMore && <li ref={end} className="collection-end" />}
      </ul>
      {selected && (
        <div className="bulk" role="toolbar" aria-label={t('selectedCount', { count: chosen.length })}>
          <span role="status">{t('selectedCount', { count: chosen.length.toLocaleString(locale) })}</span>
          <button type="button" className="link" onClick={() => setSelected(new Set(chosen.length === shown.length ? [] : shown.map(keyOf)))}>{chosen.length === shown.length && chosen.length > 0 ? t('selectNone') : t('selectAll', { count: shown.length })}</button>
          <button type="button" className="quiet square" aria-label={t('endSelection')} title={t('endSelection')} onClick={finish}><X size={18} /></button>
          {chosen.length > 0 && <div className="row">{actions!(chosen, finish)}</div>}
        </div>
      )}
    </div>
  );
}

/** Tells items with the same key apart by their order. */
function keysOf<Item>(items: Item[], keyOf: (item: Item) => string): Map<Item, string> {
  const counts = new Map<string, number>();
  return new Map(items.map((item) => {
    const key = keyOf(item);
    const count = counts.get(key) ?? 0;
    counts.set(key, count + 1);
    return [item, count > 0 ? `${key} ${count}` : key];
  }));
}

const folded = new Map<string, string>();

function holdsAll(texts: string[], words: string[]): boolean {
  const all = texts.join('\n');
  if (!folded.has(all)) {
    if (folded.size > 5000) folded.clear();
    folded.set(all, fold(all));
  }
  return words.every((word) => folded.get(all)!.includes(word));
}
