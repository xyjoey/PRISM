import { useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type CompositionEvent, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Check, ChevronDown, CircleHelp } from 'lucide-react';
import type { Issue } from '../../schema/index.ts';
import { advice } from '../model/advice.ts';
import { changeBetween, retype, samePlace } from '../model/text-change.ts';
import type { Writing } from '../model/writing.ts';
import { useStudio } from './studio.ts';

/** Texts whose cursor is remembered, as many as there are steps to take back */
const REMEMBERED = 200;

type TextElement = HTMLInputElement | HTMLTextAreaElement;

/** What stands in an input, with its cursor. Some browsers do not tell when a click in the preview or a button has moved it. */
export const writingIn = ({ value, selectionStart, selectionEnd }: TextElement): Writing => ({ text: value, start: selectionStart ?? 0, end: selectionEnd ?? 0 });

interface Draft {
  draft: string;
  /** The text of the website that the draft belongs to */
  value: string;
  round: number;
  /** It was typed a moment ago, and the next value is the answer to it */
  isTyped?: boolean;
  /** A Chinese word is made of several letters, and is still without its characters */
  isComposing?: boolean;
  /** The last change that did not come from this input, which moves the cursor */
  moved?: { from: Writing; to: string; isUndo?: boolean };
}

/**
 * What stands in an input: exactly what was typed, even if the content keeps it without the space at its end, or cannot
 * take it yet. Changes from elsewhere replace it, such as undo, but not while a word is being composed.
 */
export function useDraft<Extra extends unknown[]>(element: RefObject<TextElement | null>, given: string, commit: (value: string, ...extra: Extra | []) => void) {
  const { round, accept } = useStudio();
  // Inputs know only one kind of line end, and would lose the cursor over the other one
  const value = given.includes('\r') ? given.replace(/\r\n?/g, '\n') : given;
  const [state, setState] = useState<Draft>({ draft: value, value, round });
  if (state.isTyped && state.round === round) setState({ ...state, value, isTyped: false });
  else if (!state.isComposing && (state.isTyped || state.value !== value || state.round !== round)) {
    setState({ draft: value, value, round, moved: { from: writingIn(element.current!), to: value, isUndo: state.round !== round } });
  }

  /** Where the cursor was in each text before it was changed */
  const places = useRef(new Map<string, [number, number]>());
  const remember = () => {
    const { text, start, end } = writingIn(element.current!);
    places.current.delete(text);
    places.current.set(text, [start, end]);
    if (places.current.size > REMEMBERED) places.current.delete(places.current.keys().next().value!);
  };
  useEffect(() => {
    const input = element.current;
    input?.addEventListener('beforeinput', remember);
    return () => input?.removeEventListener('beforeinput', remember);
  });

  const { moved } = state;
  useEffect(() => {
    // What could not be saved went with the draft
    if (moved?.to === value && element.current) accept(element.current.id);
  }, [element, moved, value, accept]);
  useLayoutEffect(() => {
    const input = element.current;
    if (!moved || moved.from.text === moved.to || !input || input.selectionStart === null) return;
    if (document.activeElement !== input && !(input instanceof HTMLTextAreaElement)) return;
    // The browser moves the cursor to the end. Undo and Redo show what they have changed, and another program leaves it between the same words.
    const { from: { text, start, end }, to, isUndo } = moved;
    const change = changeBetween(text, to);
    const last = change.start + change.added.length;
    const [first, second] = isUndo ? places.current.get(to) ?? [last, last] : [start, end].map((at) => samePlace(text, to, at));
    input.setSelectionRange(first, second);
  }, [element, moved]);

  const take = (typed: string, ...extra: Extra | []) => {
    // Another program can have changed the text while the word was composed
    const draft = state.value === value ? typed : retype(state.value, typed, value);
    setState({ draft, value, round, isTyped: true, ...(draft !== typed && { moved: { from: writingIn(element.current!), to: draft } }) });
    commit(draft, ...extra);
  };

  return {
    draft: state.draft,
    take,
    remember,
    bind: {
      value: state.draft,
      onChange: ({ target, nativeEvent }: ChangeEvent<TextElement>) => {
        if ((nativeEvent as InputEvent).isComposing) setState({ ...state, draft: target.value, isComposing: true });
        else take(target.value);
      },
      onCompositionEnd: ({ currentTarget }: CompositionEvent<TextElement>) => take(currentTarget.value),
    },
  };
}

interface FieldProps {
  label: string;
  help?: string;
  issues?: Issue[];
  htmlFor?: string;
  /** Behind the label */
  extra?: ReactNode;
  children: ReactNode;
}

export function Help({ text }: { text: string }) {
  const id = useId();
  return (
    <span className="help">
      <button type="button" aria-describedby={id}><CircleHelp size={14} /></button>
      <span role="tooltip" id={id}>{text}</span>
    </span>
  );
}

export function Problems({ issues }: { issues?: Issue[] }) {
  const { locale, t } = useStudio();
  const shown = issues?.filter(({ code }) => code !== 'template-text') ?? [];
  if (shown.length === 0) return null;

  // Names of fields and files mean nothing here, because the message stands next to the field
  return shown.map((issue, index) => (
    <p key={index} className="problem" data-severity={issue.severity}>
      {advice({ ...issue, params: { ...(issue.path && { field: t('thisField') }), ...issue.params } }, locale)}
    </p>
  ));
}

export function Field({ label, help, issues, htmlFor, extra, children }: FieldProps) {
  const { refused } = useStudio();
  return (
    <div className="field">
      <div className="field-head">
        <label htmlFor={htmlFor}>{label}</label>
        {help && <Help text={help} />}
        {extra}
      </div>
      {children}
      {htmlFor && refused[htmlFor] && <p className="problem" role="status">{refused[htmlFor]}</p>}
      <Problems issues={issues} />
    </div>
  );
}

interface TextProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  placeholder?: string;
  type?: 'text' | 'email' | 'url' | 'number';
  list?: string;
  label?: string;
}

export function TextInput({ id = '', value, onChange, label, ...rest }: TextProps) {
  const element = useRef<HTMLInputElement>(null);
  // "url" and "email" bring the right keyboard on phones, and the check tells what is wrong
  return <input ref={element} id={id || undefined} aria-label={label} autoComplete="off" {...rest} {...useDraft(element, value, onChange).bind} />;
}

interface PercentProps {
  id: string;
  value: number;
  range: [min: number, max: number];
  onFocus?: () => void;
  onChange: (value: number) => void;
}

/** A size compared with the usual one */
export function Percent({ value, range: [min, max], onChange, ...rest }: PercentProps) {
  return (
    <div className="percent">
      <input type="range" min={min} max={max} step={5} value={value} aria-valuetext={`${value}%`} onChange={(event) => onChange(Number(event.target.value))} {...rest} />
      <output htmlFor={rest.id}>{value}%</output>
    </div>
  );
}

/** Grows with its text. */
export function LongText({ id = '', value, onChange, rows = 2, label, className, ...rest }: Omit<TextProps, 'type' | 'list'> & { rows?: number; className?: string }) {
  const element = useRef<HTMLTextAreaElement>(null);
  const { draft, bind } = useDraft(element, value, onChange);
  useGrowing(element, draft);
  return <textarea ref={element} id={id || undefined} aria-label={label} className={className} rows={rows} style={{ '--rows': rows } as CSSProperties} {...rest} {...bind} />;
}

/** Most browsers do this by themselves, with "field-sizing" in the styles. */
function useGrowing(element: RefObject<HTMLTextAreaElement | null>, text: string) {
  useLayoutEffect(() => {
    const area = element.current;
    if (!area || CSS.supports('field-sizing', 'content')) return;
    // Without its height for a moment, the area would pull everything around it to another place
    const panel = area.closest('.panel, .dialog');
    const top = panel?.scrollTop ?? 0;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
    if (panel) panel.scrollTop = top;
  }, [element, text]);
}

const toLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** A list of short texts, one per line. */
export function Lines({ value, onChange, ...rest }: Omit<TextProps, 'value' | 'onChange' | 'type' | 'list'> & { value: string[]; onChange: (value: string[]) => void }) {
  return <LongText {...rest} value={value.join('\n')} onChange={(text) => onChange(toLines(text))} />;
}

export function Switch({ id, checked, onChange, label, help }: { id?: string; checked: boolean; onChange: (checked: boolean) => void; label: string; help?: string }) {
  const element = useRef<HTMLInputElement>(null);
  return (
    <div className="switch">
      <label>
        <input ref={element} id={id} type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
        <span>{label}</span>
      </label>
      {help && <Help text={help} />}
    </div>
  );
}

export interface Choice {
  value: string;
  name: string;
}

export function Select({ id = '', value, choices, groups = [], onChange, label, onFocus }: { id?: string; value: string; choices: Choice[]; groups?: Array<{ name?: string; choices: Choice[] }>; onChange: (value: string) => void; label?: string; onFocus?: () => void }) {
  const element = useRef<HTMLSelectElement>(null);
  const known = [...choices, ...groups.flatMap((group) => group.choices)].some((choice) => choice.value === value);
  const draw = (all: Choice[]) => all.map((choice) => <option key={choice.value} value={choice.value}>{choice.name}</option>);
  return (
    <span className="select">
      <select ref={element} id={id || undefined} aria-label={label} value={value} onFocus={onFocus} onChange={(event) => onChange(event.target.value)}>
        {!known && <option value={value}>{value}</option>}
        {draw(choices)}
        {groups.map((group) => (group.name ? <optgroup key={group.name} label={group.name}>{draw(group.choices)}</optgroup> : draw(group.choices)))}
      </select>
      <ChevronDown size={16} />
    </span>
  );
}

/** A few choices next to each other */
export function Segments({ value, choices, onChange, label }: { value: string; choices: Choice[]; onChange: (value: string) => void; label: string }) {
  const name = useId();
  return (
    <fieldset className="segments" aria-label={label}>
      {choices.map((choice) => (
        <label key={choice.value}>
          <input type="radio" name={name} checked={choice.value === value} onChange={() => onChange(choice.value)} />
          <span>{choice.name}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Several of a few choices */
export function Checks({ value, choices, onChange, label }: { value: string[]; choices: Choice[]; onChange: (value: string) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {choices.map((choice) => (
        <label key={choice.value}>
          <input type="checkbox" checked={value.includes(choice.value)} onChange={() => onChange(choice.value)} />
          <span>{value.includes(choice.value) && <Check size={14} />}{choice.name}</span>
        </label>
      ))}
    </div>
  );
}

/** Settings that few people need, closed at first */
export function More({ children, label, open = false }: { children: ReactNode; label?: string; open?: boolean }) {
  const { t } = useStudio();
  return (
    <details className="more" open={open}>
      <summary><ChevronDown size={16} />{label ?? t('more')}</summary>
      <div className="fields">{children}</div>
    </details>
  );
}
