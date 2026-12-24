import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { labelsOf, nameKey, nameKinds, namesIn, renameInLabel, renameName, type KnownName, type NameKind } from '../model/names.ts';
import Collection from './Collection.tsx';
import { Field, Segments } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { PlaceList } from './places.tsx';
import { useStudio } from './studio.ts';
import type { WordKey } from './words.ts';

const words: Record<NameKind, WordKey> = { tag: 'tags', badge: 'badges', keyword: 'keywords' };

/** All tags, badges and keywords, to rename and merge them everywhere. */
export default function NamesPanel({ wanted }: { wanted?: { kind: NameKind; name: string } }) {
  const { files, t } = useStudio();
  const all = namesIn(files);
  const kinds = nameKinds.filter((kind) => all.some((each) => each.kind === kind));
  const [chosen, setKind] = useState(wanted?.kind);
  const kind = chosen && kinds.includes(chosen) ? chosen : kinds[0];
  const [open, setOpen] = useState(wanted?.name);
  const names = all.filter((each) => each.kind === kind);
  const opened = open === undefined ? undefined : names.find(({ name }) => nameKey(kind, name) === nameKey(kind, open));

  return (
    <>
      <header className="panel-head"><h2>{t('names')}</h2></header>
      <p className="note">{t(kinds.length > 0 ? 'namesHelp' : 'noNames')}</p>
      {kinds.length > 1 && <Segments label={t('names')} value={kind} onChange={(next) => setKind(next as NameKind)} choices={kinds.map((value) => ({ value, name: t(words[value]) }))} />}
      <Collection
        key={kind}
        id={`names/${kind}`}
        className="rows names"
        items={names}
        keyOf={({ name }) => name}
        nameOf={({ name }) => name}
        wordsOf={({ name }) => [name, ...(kind === 'badge' ? labelsOf(files, name).map(({ label }) => label) : [])]}
        sortings={[{ value: '', name: t('mostUsed') }, { value: 'name', name: t('byName'), compare: (a, b) => a.name.localeCompare(b.name) }]}
      >
        {({ name, count }) => <button type="button" className="name-row" onClick={() => setOpen(name)}><span>{name}</span><small>{t('usedTimes', { count })}</small></button>}
      </Collection>
      {opened && <NameDialog key={opened.name} known={opened} others={names.filter((each) => each !== opened)} onClose={() => setOpen(undefined)} />}
    </>
  );
}

function NameDialog({ known: { kind, name, places }, others, onClose }: { known: KnownName; others: KnownName[]; onClose: () => void }) {
  const { files, readOnly, t, editMany, goTo } = useStudio();
  const [input, setInput] = useState(name);
  const next = input.trim();
  const same = others.find((other) => nameKey(kind, other.name) === nameKey(kind, next));
  const labels = kind === 'badge' && !same ? labelsOf(files, name) : [];

  const save = (to: string | undefined) => {
    const message = to ? t('renamed', { what: to }) : t('removedName', { what: name });
    onClose();
    editMany(message, (all) => renameName(all, kind, name, to, readOnly), message);
  };

  return (
    <Dialog title={name} onClose={onClose}>
      <form
        className="fields"
        onSubmit={(event) => {
          event.preventDefault();
          if (next && next !== name) save(same?.name ?? next);
        }}
      >
        <Field label={t('newName')} htmlFor="new-name">
          <div className="row">
            <input id="new-name" value={input} list="other-names" autoComplete="off" onChange={(event) => setInput(event.target.value)} />
            <datalist id="other-names">{others.map((other) => <option key={other.name} value={other.name} />)}</datalist>
            <button type="submit" className="main" disabled={!next || next === name}>{t(same ? 'merge' : 'rename')}</button>
          </div>
          {same && <p className="note" role="status">{t('mergeText', { what: same.name })}</p>}
          {labels.map(({ place, label }) => (
            <p key={place.file} className="note" role="status">
              {t('visitorsRead', { what: next ? renameInLabel(label, name, next) : label })}{' '}
              <button
                type="button"
                className="link"
                onClick={() => {
                  onClose();
                  goTo(place, true);
                }}
              >
                {t('changeText')}
              </button>
            </p>
          ))}
        </Field>
        <section>
          <h3>{t('usedIn')}</h3>
          {places.length > 0 ? <PlaceList places={places} limit={6} onChoose={onClose} /> : <p className="note">{t('usedNowhere')}</p>}
        </section>
      </form>
      <footer><button type="button" className="quiet danger" onClick={() => save(undefined)}><Trash2 size={16} />{t('removeName')}</button></footer>
    </Dialog>
  );
}
