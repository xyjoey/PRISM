import { useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { nameKey, namesIn } from '../model/names.ts';
import { fold } from '../model/words.ts';
import { useWanted } from './controls.tsx';
import { useStudio } from './studio.ts';

const SEPARATOR = /[,，、;；\n]/;
const MOST = 8;

interface TagsFieldProps {
  id: string;
  value: string[];
  onChange: (tags: string[]) => void;
  onFocus?: () => void;
  placeholder?: string;
}

/** The tags of a post. A comma or Enter ends a tag, and those of other posts are offered. */
export default function TagsField({ id, value, onChange, onFocus, placeholder }: TagsFieldProps) {
  const { files, t } = useStudio();
  const [input, setInput] = useState('');
  const [isOpen, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const field = useRef<HTMLInputElement>(null);
  useWanted(id, field);

  const has = (tags: string[], name: string) => tags.some((tag) => nameKey('tag', tag) === nameKey('tag', name));
  const known = isOpen ? namesIn(files).filter(({ kind }) => kind === 'tag').map(({ name }) => name) : [];
  const offers = known.filter((name) => !has(value, name) && fold(name).includes(fold(input.trim()))).slice(0, MOST);

  const add = (names: string[]) => {
    const next = [...value];
    // A tag that is there already keeps its spelling
    for (const name of names.flatMap((each) => each.split(SEPARATOR)).map((each) => each.trim()).filter(Boolean)) if (!has(next, name)) next.push(known.find((other) => nameKey('tag', other) === nameKey('tag', name)) ?? name);
    if (next.length > value.length) onChange(next);
    setInput('');
    setActive(-1);
  };

  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && offers.length > 0) {
      event.preventDefault();
      setActive((active + step + offers.length + (active < 0 && step < 0 ? 1 : 0)) % offers.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      add([offers[active] ?? input]);
    } else if (event.key === 'Backspace' && input === '' && value.length > 0) onChange(value.slice(0, -1));
    else if (event.key === 'Escape') setOpen(false);
  };

  return (
    <div className="tags" onClick={() => field.current!.focus()}>
      {value.map((tag) => (
        <span className="tag" key={tag}>
          {tag}
          <button type="button" aria-label={`${t('remove')}: ${tag}`} onClick={() => onChange(value.filter((other) => other !== tag))}><X size={13} /></button>
        </span>
      ))}
      <input
        ref={field}
        id={id}
        value={input}
        role="combobox"
        aria-expanded={offers.length > 0}
        aria-controls={`${id}-offers`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        autoComplete="off"
        placeholder={value.length === 0 ? placeholder ?? t('addTags') : ''}
        onFocus={() => {
          setOpen(true);
          onFocus?.();
        }}
        onBlur={() => {
          add([input]);
          setOpen(false);
        }}
        onChange={(event) => {
          const parts = event.target.value.split(SEPARATOR);
          setActive(-1);
          setOpen(true);
          if (parts.length === 1 || (event.nativeEvent as InputEvent).isComposing) return setInput(event.target.value);
          add(parts.slice(0, -1));
          setInput(parts.at(-1)!.trimStart());
        }}
        onKeyDown={press}
      />
      {offers.length > 0 && (
        <ul id={`${id}-offers`} role="listbox" aria-label={t('tags')} className="offers">
          {offers.map((name, index) => (
            // The field keeps the cursor, and with it this list
            <li key={name} id={`${id}-${index}`} role="option" aria-selected={index === active} onMouseDown={(event) => event.preventDefault()} onClick={() => add([name])}>{name}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
