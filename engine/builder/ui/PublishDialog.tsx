import { useState } from 'react';
import { describeNote, type Note } from '../../bundle/index.ts';
import { CONFIG, setField, tableOf, textOf } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import { Field, More, Segments, TextInput } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { useStudio } from './studio.ts';

const GITHUB_LIMIT = 100;
const CLOUDFLARE_LIMIT = 1000;
const hosts = ['GitHub', 'Cloudflare', 'other'] as const;

/** How the website that was just downloaded gets online. */
export default function PublishDialog({ notes, count, onParts, onClose }: { notes: Note[]; count: number; onParts: () => void; onClose: () => void }) {
  const { files, locale, t, edit } = useStudio();
  const [host, setHost] = useState<string>('GitHub');
  const site = tableOf(readTable(files, CONFIG)?.site);
  const inParts = host === 'GitHub' && count > GITHUB_LIMIT;
  // True for every website, while the others say what is special about this one
  const [usual, special] = [true, false].map((isUsual) => notes.filter(({ code }) => (code === 'public-source') === isUsual));
  const steps = t(host === 'GitHub' ? 'publishGitHub' : host === 'Cloudflare' ? 'publishCloudflare' : 'publishOther').split('\n');

  return (
    <Dialog title={t('downloaded')} onClose={onClose}>
      <div className="fields">
        {special.length > 0 && <div className="notice">{special.map((note) => <p key={note.code}>{describeNote(note, locale)}</p>)}</div>}
        <Segments label={t('publishWhere')} value={host} onChange={setHost} choices={hosts.map((value) => ({ value, name: value === 'other' ? t('otherHost') : `${value} Pages` }))} />
        {inParts && (
          <div className="notice">
            <p>{t('inPartsText', { count: String(count) })}</p>
            <button type="button" onClick={onParts}>{t('inParts')}</button>
          </div>
        )}
        {host === 'Cloudflare' && count > CLOUDFLARE_LIMIT && <div className="notice"><p>{t('tooManyFiles', { count: String(count) })}</p></div>}
        <ol className="publish">
          {steps.map((step, index) => <li key={`${host}${index}`}>{inParts && index === 1 ? t('publishParts') : step}</li>)}
        </ol>
        <Field label={t('publishAddress')} help={t('publishAddressHelp')} htmlFor="publish-address">
          <TextInput id="publish-address" type="url" value={textOf(site.url)} placeholder="https://username.github.io" onChange={(url) => edit(t('publishAddress'), (all) => setField(all, CONFIG, ['site', 'url'], url.trim() || undefined), 'site/url')} />
        </Field>
        <More label={t('goodToKnow')}>{usual.map((note) => <p key={note.code} className="note">{describeNote(note, locale)}</p>)}</More>
      </div>
    </Dialog>
  );
}
