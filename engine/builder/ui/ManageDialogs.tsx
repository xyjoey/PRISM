// The questions that come up when many things are changed at once, or something gets another name.
import { useState } from 'react';
import { Check, Minus } from 'lucide-react';
import { nameKey, namesIn, type NameKind } from '../model/names.ts';
import type { Place } from '../model/targets.ts';
import { Field } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { PlaceList } from './places.tsx';
import { useStudio } from './studio.ts';
import type { WordKey } from './words.ts';

interface DeleteDialogProps {
  /** The name of the only thing, or how many there are */
  what: string;
  text?: WordKey;
  /** What still leads to the things */
  places: Place[];
  /** Something else to think of */
  warning?: string;
  onAnswer: (yes: boolean) => void;
}

/** Says how many things go, and what will miss them. */
export function DeleteDialog({ what, text = 'deleteManyText', places, warning, onAnswer }: DeleteDialogProps) {
  const { t } = useStudio();
  return (
    <Dialog title={t('deleteWhat', { what })} onClose={() => onAnswer(false)}>
      {places.length > 0 && (
        <>
          <p>{t('stillLinked')}</p>
          <PlaceList places={places} />
        </>
      )}
      {warning && <p>{warning}</p>}
      <p className="note">{t(text)}</p>
      <footer>
        <button type="button" onClick={() => onAnswer(false)}>{t('cancel')}</button>
        <button type="button" className="danger" onClick={() => onAnswer(true)}>{t('delete')}</button>
      </footer>
    </Dialog>
  );
}

export function SkippedDialog({ names, onClose }: { names: string[]; onClose: () => void }) {
  const { t } = useStudio();
  return (
    <Dialog title={t('skippedTitle')} onClose={onClose}>
      <p>{t('skippedText')}</p>
      <ul className="places">{names.slice(0, 20).map((name) => <li key={name}><span>{name}</span></li>)}</ul>
      {names.length > 20 && <p className="note">{t('andMore', { count: names.length - 20 })}</p>}
      <footer><button type="button" className="main" onClick={onClose}>{t('close')}</button></footer>
    </Dialog>
  );
}

interface NamesDialogProps {
  kind: NameKind;
  /** The names that each of the selected things has */
  given: string[][];
  note?: string;
  onChange: (name: string, isOn: boolean) => void;
  onClose: () => void;
}

/** Gives a tag or badge to many things, or takes it from them. Each click is done at once. */
export function NamesDialog({ kind, given, note, onChange, onClose }: NamesDialogProps) {
  const { files, t } = useStudio();
  const [input, setInput] = useState('');
  const all = namesIn(files).filter((each) => each.kind === kind).map(({ name }) => name);
  // Names that are used more come first, but nothing jumps away while somebody clicks
  const [first] = useState(all);
  const known = [...first, ...all.filter((name) => !first.includes(name))];
  const countOf = (name: string) => given.filter((names) => names.some((each) => nameKey(kind, each) === nameKey(kind, name))).length;

  const add = () => {
    if (input.trim()) onChange(known.find((name) => nameKey(kind, name) === nameKey(kind, input)) ?? input.trim(), true);
    setInput('');
  };

  return (
    <Dialog title={t(kind === 'tag' ? 'editTags' : 'editBadges')} onClose={onClose}>
      {known.length === 0 && <p className="note">{t('noOthers')}</p>}
      <ul className="name-choice">
        {known.map((name) => {
          const count = countOf(name);
          const isOnAll = count === given.length;
          return (
            <li key={name}>
              <button type="button" aria-pressed={isOnAll ? true : count > 0 ? 'mixed' : false} onClick={() => onChange(name, !isOnAll)}>
                <span className="box">{isOnAll ? <Check size={14} /> : count > 0 ? <Minus size={14} /> : null}</span>
                {name}
                {count > 0 && <small>{isOnAll ? t('onAll') : t('onSome', { count })}</small>}
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="row"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <input value={input} aria-label={t('addName')} placeholder={t('addName')} onChange={(event) => setInput(event.target.value)} />
        <button type="submit" disabled={!input.trim()}>{t('add')}</button>
      </form>
      {note && <p className="note">{note}</p>}
      <footer>
        <button
          type="button"
          className="main"
          onClick={() => {
            // What still stands in the field is meant, too
            add();
            onClose();
          }}
        >
          {t('done')}
        </button>
      </footer>
    </Dialog>
  );
}

interface AddressDialogProps {
  address: string;
  /** What stands before the part that can change, such as "blog/" */
  before?: string;
  /** The address that comes out of what is typed, or nothing if that is not possible */
  addressFor: (typed: string) => string | undefined;
  onSave: (address: string) => void;
  onClose: () => void;
}

export function AddressDialog({ address, before = '', addressFor, onSave, onClose }: AddressDialogProps) {
  const { t } = useStudio();
  const [value, setValue] = useState(address);
  const typed = value.trim();
  const next = typed === address ? address : typed && addressFor(typed);
  return (
    <Dialog title={t('changeAddress')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!next || next === address) return;
          onClose();
          onSave(next);
        }}
      >
        <Field label={t('address')} htmlFor="new-address">
          <div className="address-field"><span>/{before}</span><input id="new-address" value={value} autoCapitalize="off" autoComplete="off" spellCheck={false} onChange={(event) => setValue(event.target.value)} /></div>
          {typed && !next && <p className="problem" role="alert">{t('addressLetters')}</p>}
          {next && next !== typed && <p className="note" role="status">{t(next.startsWith(`${typed}-`) ? 'addressTaken' : 'addressWill', { typed: before + typed, address: before + next })}</p>}
        </Field>
        <p className="note">{t('changeAddressText')}</p>
        <footer>
          <button type="button" onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="main" disabled={!next || next === address}>{t('changeAddress')}</button>
        </footer>
      </form>
    </Dialog>
  );
}
