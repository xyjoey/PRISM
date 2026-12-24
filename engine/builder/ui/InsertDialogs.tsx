import { useState } from 'react';
import { getMessages } from '../../site/lib/i18n/messages.ts';
import { isVideoFile, videoAddress } from '../../site/lib/videos.ts';
import { Field, Select, Switch, TextInput } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { useStudio } from './studio.ts';

const kinds = ['note', 'tip', 'important', 'warning', 'caution', 'example', 'definition', 'theorem', 'lemma', 'proof'] as const;

/** Asks what kind of box it is. Its title is the name of the kind, unless somebody writes another one. */
export function BoxDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (head: string) => void }) {
  const { t, language } = useStudio();
  const [kind, setKind] = useState<(typeof kinds)[number]>('note');
  const [title, setTitle] = useState('');
  const [isClosed, setClosed] = useState(false);
  // Visitors read these words in the language of the text
  const names = getMessages(language.code).markdown.callouts;
  return (
    <Dialog title={t('box')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onAdd(`[!${kind.toUpperCase()}]${isClosed ? '-' : ''}${title.trim() && ` ${title.trim()}`}`);
        }}
      >
        <div className="fields">
          <Field label={t('boxKind')} htmlFor="box-kind"><Select id="box-kind" value={kind} choices={kinds.map((value) => ({ value, name: names[value] }))} onChange={(next) => setKind(next as typeof kind)} /></Field>
          <Field label={t('title')} htmlFor="box-title"><TextInput id="box-title" value={title} placeholder={names[kind]} onChange={setTitle} /></Field>
          <Switch id="box-closed" label={t('boxClosed')} checked={isClosed} onChange={setClosed} />
        </div>
        <footer><button type="submit" className="main">{t('add')}</button></footer>
      </form>
    </Dialog>
  );
}

/** Asks for the address of a video. A file on another website is written like a picture, because its address alone would be a link. */
export function VideoDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (text: string) => void }) {
  const { t } = useStudio();
  const [typed, setTyped] = useState('');
  const [isWrong, setWrong] = useState(false);
  return (
    <Dialog title={t('video')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const address = videoAddress(typed);
          if (address) onAdd(/^https?:/i.test(address) && isVideoFile(address) ? `![](${address})` : address);
          else setWrong(true);
        }}
      >
        <input
          type="text"
          inputMode="url"
          aria-label={t('linkAddress')}
          placeholder="https://"
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setWrong(false);
          }}
        />
        {isWrong && <p className="problem" role="alert">{t('noVideo')}</p>}
        <p className="note">{t('videoHelp')}</p>
        <footer><button type="submit" className="main" disabled={!typed.trim()}>{t('add')}</button></footer>
      </form>
    </Dialog>
  );
}
