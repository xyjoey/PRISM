import { useState } from 'react';
import { TextInput } from './controls.tsx';

interface DateFieldProps {
  id: string;
  value: string;
  label?: string;
  onChange: (date: string) => void;
  onFocus?: () => void;
}

/** Whether the calendar can show it, which has no place for the 45th of a month */
function isDay(value: string): boolean {
  if (value === '') return true;
  const day = new Date(`${value}T00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** A day with the calendar of the browser. A date that is written in another way, such as one with a time, stays a text. */
export default function DateField({ id, value, label, onChange, onFocus }: DateFieldProps) {
  const [state, setState] = useState({ shown: value, value, isText: !isDay(value) });
  if (state.value !== value) setState({ shown: value, value, isText: state.isText || !isDay(value) });

  if (state.isText) return <TextInput id={id} label={label} value={value} onChange={onChange} onFocus={onFocus} />;
  return (
    <input
      type="date"
      id={id}
      aria-label={label}
      value={state.shown}
      onFocus={onFocus}
      onChange={(event) => {
        const next = event.target.value;
        setState({ ...state, shown: next });
        // On the way to 2026, the year is 0002, 0020 and 0202
        if (/^[1-9]/.test(next)) onChange(next);
      }}
      onBlur={({ target }) => {
        if (target.value === '') return target.validity.badInput ? undefined : onChange('');
        // Somebody who types 26 means 2026. A year such as 0202 was left unfinished.
        const [, day] = /^00(\d\d-.*)$/.exec(target.value) ?? [];
        if (day) onChange(`20${day}`);
        else if (target.value !== value) setState({ ...state, shown: value });
      }}
    />
  );
}
