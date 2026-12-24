import { useRef, useState, type KeyboardEvent } from 'react';
import { X } from 'lucide-react';
import { useWanted } from './controls.tsx';
import { useStudio } from './studio.ts';

const SEPARATOR = /[,，、;；\n]/;

export interface Offer {
  value: string;
  name: string;
  detail?: string;
}

export interface ChipsProps {
  id: string;
  /** What the list of offers is called */
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** What fits to the letters that are typed */
  offersFor: (typed: string) => Offer[];
  /** Shown when nothing fits, for fields that take only what is offered */
  nothing?: string;
  /** The value for typed words, or nothing if they mean none */
  read: (typed: string) => string | undefined;
  nameOf?: (value: string) => string;
  onFocus?: () => void;
  placeholder?: string;
}

/** Several short values in one field. A comma or Enter ends one, and what fits to the typed letters is offered. */
export default function Chips({ id, label, value, onChange, offersFor, nothing, read, nameOf = (each) => each, onFocus, placeholder }: ChipsProps) {
  const { t } = useStudio();
  const [input, setInput] = useState('');
  const [isOpen, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const field = useRef<HTMLInputElement>(null);
  useWanted(id, field);

  const offers = isOpen ? offersFor(input.trim()).filter((offer) => !value.includes(offer.value)) : [];

  const add = (values: Array<string | undefined>) => {
    const next = [...new Set([...value, ...values.filter((each) => each !== undefined)])];
    if (next.length > value.length) onChange(next);
    setInput('');
    setActive(-1);
  };
  // A title that is searched for can have a comma in it
  const partsOf = (typed: string) => (nothing ? [typed] : typed.split(SEPARATOR));
  const readAll = (typed: string) => partsOf(typed).map((each) => each.trim()).filter(Boolean).map(read);

  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && offers.length > 0) {
      event.preventDefault();
      setActive((active + step + offers.length + (active < 0 && step < 0 ? 1 : 0)) % offers.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = offers[active] ?? (nothing && input.trim() ? offers[0] : undefined);
      if (chosen) add([chosen.value]);
      else if (!nothing) add(readAll(input));
    } else if (event.key === 'Backspace' && input === '' && value.length > 0) onChange(value.slice(0, -1));
    else if (event.key === 'Escape') setOpen(false);
  };

  return (
    <div className="tags" onClick={() => field.current!.focus()}>
      {value.map((each) => (
        <span className="tag" key={each}>
          {nameOf(each)}
          <button type="button" aria-label={`${t('remove')}: ${nameOf(each)}`} onClick={() => onChange(value.filter((other) => other !== each))}><X size={13} /></button>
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
        placeholder={value.length === 0 ? placeholder : ''}
        onFocus={() => {
          setOpen(true);
          onFocus?.();
        }}
        onBlur={() => {
          add(readAll(input));
          setOpen(false);
        }}
        onChange={(event) => {
          const parts = partsOf(event.target.value);
          setActive(-1);
          setOpen(true);
          if (parts.length === 1 || (event.nativeEvent as InputEvent).isComposing) return setInput(event.target.value);
          add(readAll(parts.slice(0, -1).join('\n')));
          setInput(parts.at(-1)!.trimStart());
        }}
        onKeyDown={press}
      />
      {offers.length > 0 && (
        <ul id={`${id}-offers`} role="listbox" aria-label={label} className="offers">
          {offers.map((offer, index) => (
            // The field keeps the cursor, and with it this list
            <li key={offer.value} id={`${id}-${index}`} role="option" aria-selected={index === active} onMouseDown={(event) => event.preventDefault()} onClick={() => add([offer.value])}>
              {offer.name}
              {offer.detail && <small>{offer.detail}</small>}
            </li>
          ))}
        </ul>
      )}
      {nothing && isOpen && input.trim() && offers.length === 0 && <p className="offers note" role="status">{nothing}</p>}
    </div>
  );
}
