import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { BookUser, FileText, Hash, Image, Pilcrow, ScrollText, Search, Settings, StickyNote, Tag, Rows3 } from 'lucide-react';
import { entry, findEntries, searchable, type Entry, type FoundKind, type Goal, type Panel } from '../model/search.ts';
import Dialog from './Dialog.tsx';
import { useStudio } from './studio.ts';
import { translator, type WordKey } from './words.ts';

const kinds: Record<FoundKind, { icon: typeof Search; word: WordKey }> = {
  page: { icon: StickyNote, word: 'foundPage' },
  section: { icon: Rows3, word: 'foundSection' },
  entry: { icon: Pilcrow, word: 'foundEntry' },
  post: { icon: FileText, word: 'foundPost' },
  paper: { icon: ScrollText, word: 'foundPaper' },
  person: { icon: BookUser, word: 'foundPerson' },
  file: { icon: Image, word: 'foundFile' },
  setting: { icon: Settings, word: 'foundSetting' },
  tag: { icon: Tag, word: 'tag' },
  badge: { icon: Tag, word: 'badge' },
  keyword: { icon: Hash, word: 'keyword' },
};

const panels: Record<Panel, WordKey> = { profile: 'profile', pages: 'pages', look: 'look', people: 'coauthors', names: 'names', files: 'library', languages: 'languages', settings: 'settings', problems: 'problems' };
const panelEntries = (locale: 'en' | 'zh') =>
  (Object.entries(panels) as Array<[Panel, WordKey]>).map(([panel, word]) => entry('setting', translator(locale)(word), '', { to: 'panel', panel }, [], [translator('en')(word), translator('zh')(word)]));

const LIMIT = 40;

/** One field that finds everything of the website and opens the place where it is edited. */
export default function SearchDialog({ onClose }: { onClose: () => void }) {
  const { files, language, locale, t, show, goTo } = useStudio();
  const [input, setInput] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const query = useDeferredValue(input);
  const entries = useMemo(() => [...panelEntries(locale), ...searchable(files, language, locale)], [files, language, locale]);
  const found = useMemo(() => findEntries(entries, query), [entries, query]);
  const shown = found.slice(0, LIMIT);
  const current = Math.min(active, shown.length - 1);

  useEffect(() => void list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }), [current, shown.length]);

  const describe = ({ goal, detail }: Entry) => (goal.to === 'person' ? t('papersCount', { count: detail }) : goal.to === 'name' ? t('usedTimes', { count: detail }) : detail);
  const open = ({ goal }: Entry) => {
    onClose();
    follow(goal);
    // The keyboard goes on in what has been opened
    setTimeout(() => {
      const panel = document.querySelector<HTMLElement>('.panel')!;
      if (!panel.contains(document.activeElement) && !document.querySelector('dialog[open]')) panel.focus();
    });
  };
  const follow = (goal: Goal) => {
    switch (goal.to) {
      case 'place': return goTo(goal.place, true);
      case 'page': return show({ kind: 'page', page: goal.page });
      case 'link': return show({ kind: 'link', index: goal.index });
      case 'person': return show({ kind: 'people', person: goal.name });
      case 'file': return show({ kind: 'files', file: goal.path });
      case 'panel': return show({ kind: goal.panel });
      case 'name': return show({ kind: 'names', name: { kind: goal.kind, name: goal.name } });
    }
  };

  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const to = { ArrowDown: current + 1, ArrowUp: current - 1, PageDown: current + 8, PageUp: current - 8 }[event.key];
    if (to !== undefined) {
      event.preventDefault();
      const isStep = event.key.startsWith('Arrow');
      setActive(isStep ? (to + shown.length) % Math.max(shown.length, 1) : Math.max(0, Math.min(to, shown.length - 1)));
    }
    if (event.key === 'Enter' && shown[current]) {
      event.preventDefault();
      // The latest letters count, even if the list has not caught up
      open(query === input ? shown[current] : findEntries(entries, input)[0] ?? shown[current]);
    }
  };

  return (
    <Dialog title={t('searchAll')} onClose={onClose} className="find">
      <label className="search">
        <Search size={16} />
        <input
          type="text"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={shown.length > 0 ? `${id}-${current}` : undefined}
          aria-autocomplete="list"
          aria-label={t('searchAll')}
          placeholder={t('searchAllHelp')}
          autoComplete="off"
          spellCheck={false}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setActive(0);
          }}
          onKeyDown={press}
        />
      </label>
      <ul ref={list} id={`${id}-list`} role="listbox" aria-label={t('searchAll')} className="finds">
        {shown.map((entry, index) => {
          const { icon: Icon, word } = kinds[entry.kind];
          return (
            <li key={index} id={`${id}-${index}`} role="option" aria-selected={index === current} onPointerMove={() => index !== current && setActive(index)} onClick={() => open(entry)}>
              <Icon size={16} />
              <span>
                <strong>{entry.title}</strong>
                <small>{describe(entry)}</small>
              </span>
              <small>{t(word)}</small>
            </li>
          );
        })}
      </ul>
      <p className="note" role="status">{query && (shown.length === 0 ? t('noMatches') : found.length > LIMIT ? t('moreResults', { count: found.length - LIMIT }) : t('results', { count: found.length }))}</p>
    </Dialog>
  );
}
