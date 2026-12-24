import { useEffect, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type CompositionEvent, type ReactNode, type RefObject } from 'react';
import { ChevronDown, CircleHelp } from 'lucide-react';
import type { Issue } from '../../schema/index.ts';
import { describeIssue } from '../../schema/index.ts';
import { placeId, useStudio } from './studio.ts';

/**
 * What stands in an input: exactly what was typed, even if the content keeps it without the space at its end, or cannot
 * take it yet. Changes from elsewhere replace it, such as undo.
 */
export function useDraft(value: string, commit: (value: string) => void) {
  const { round } = useStudio();
  const [state, setState] = useState({ draft: value, value, round, isTyped: false });
  if (state.isTyped || state.value !== value || state.round !== round) {
    setState({ draft: state.isTyped && state.round === round ? state.draft : value, value, round, isTyped: false });
  }

  const take = (draft: string) => {
    // The next value is the answer to this change
    setState({ draft, value, round, isTyped: true });
    commit(draft);
  };

  return {
    draft: state.draft,
    take,
    bind: {
      value: state.draft,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        // Chinese characters are made of several letters, and count when they are complete
        if ((event.nativeEvent as InputEvent).isComposing) setState({ ...state, draft: event.target.value });
        else take(event.target.value);
      },
      onCompositionEnd: (event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>) => take(event.currentTarget.value),
    },
  };
}

/** Puts the cursor into an element, and opens what is folded around it. */
export function focusOn(element: HTMLElement) {
  for (let part = element.closest('details'); part; part = part.parentElement!.closest('details')) part.open = true;
  element.scrollIntoView({ block: 'center' });
  element.focus({ preventScroll: true });
}

/** Puts the cursor into the field that was asked for. */
export function useWanted(id: string, element: RefObject<HTMLElement | null>) {
  const { wanted } = useStudio();
  const isWanted = wanted !== undefined && placeId(wanted) === id;

  useEffect(() => {
    if (isWanted && element.current) focusOn(element.current);
  }, [isWanted, wanted, element]);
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
      {describeIssue({ ...issue, params: { ...(issue.path && { field: t('thisField') }), ...issue.params } }, locale)}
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
  placeholder?: string;
  type?: 'text' | 'email' | 'url' | 'number';
  list?: string;
  label?: string;
}

export function TextInput({ id = '', value, onChange, label, ...rest }: TextProps) {
  const element = useRef<HTMLInputElement>(null);
  useWanted(id, element);
  // "url" and "email" bring the right keyboard on phones, and the check tells what is wrong
  return <input ref={element} id={id || undefined} aria-label={label} autoComplete="off" {...rest} {...useDraft(value, onChange).bind} />;
}

/** Grows with its text. */
export function LongText({ id = '', value, onChange, rows = 2, label, className, ...rest }: Omit<TextProps, 'type' | 'list'> & { rows?: number; className?: string }) {
  const element = useRef<HTMLTextAreaElement>(null);
  const { draft, bind } = useDraft(value, onChange);
  useWanted(id, element);
  useGrowing(element, draft);
  return <textarea ref={element} id={id || undefined} aria-label={label} className={className} rows={rows} {...rest} {...bind} />;
}

export function useGrowing(element: RefObject<HTMLTextAreaElement | null>, text: string) {
  useLayoutEffect(() => {
    const area = element.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  }, [element, text]);
}

const toLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** A list of short texts, one per line. */
export function Lines({ value, onChange, ...rest }: Omit<TextProps, 'value' | 'onChange' | 'type' | 'list'> & { value: string[]; onChange: (value: string[]) => void }) {
  return <LongText {...rest} value={value.join('\n')} onChange={(text) => onChange(toLines(text))} />;
}

export function Switch({ id, checked, onChange, label, help }: { id?: string; checked: boolean; onChange: (checked: boolean) => void; label: string; help?: string }) {
  const element = useRef<HTMLInputElement>(null);
  useWanted(id ?? '', element);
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
  useWanted(id, element);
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
