import { useState } from 'react';
import type { Asset } from '../model/project.ts';
import { CONFIG, languagesOf, tableOf, textOf } from '../model/site.ts';
import { ownSettings, startClean } from '../model/starter.ts';
import { Field, Segments } from './controls.tsx';
import CropDialog from './CropDialog.tsx';
import Dialog from './Dialog.tsx';
import { FileButton } from './files.tsx';
import { assetAddress, useStudio } from './studio.ts';
import { exampleFor } from './words.ts';

/** Asks for the few things that a first website needs, and takes out the example content. */
export default function Welcome({ onClose, onLocale, onOpen }: { onClose: () => void; onLocale: () => void; onOpen: (zip: File) => void }) {
  const { files, locale, t, edit, setLanguage, show } = useStudio();
  const [chosen, setMode] = useState<string>();
  const mode = chosen ?? locale;
  // Somebody may have started in the files already
  const [names, setNames] = useState(() => {
    const nameIn = (code: string) => textOf(tableOf(ownSettings(files, `${languagesOf(files).find((language) => language.code === code)?.folder ?? 'content'}/config.toml`).author).name);
    return { en: nameIn('en'), zh: nameIn('zh') };
  });
  const [answers, setAnswers] = useState(() => {
    const { author, social } = ownSettings(files, CONFIG);
    return { position: textOf(tableOf(author).title), institution: textOf(tableOf(author).institution), email: textOf(tableOf(social).email) };
  });
  const [photo, setPhoto] = useState<Asset>();
  const [cropping, setCropping] = useState<File | null>(null);

  const codes = mode === 'both' ? (locale === 'zh' ? (['zh', 'en'] as const) : (['en', 'zh'] as const)) : ([mode] as Array<'en' | 'zh'>);
  const isComplete = codes.every((code) => names[code].trim());
  const example = (path: string[]) => exampleFor(path, codes[0]);
  const input = (name: keyof typeof answers, label: string, path: string[], type = 'text') => (
    <Field label={label} htmlFor={`welcome-${name}`}>
      <input id={`welcome-${name}`} type={type} value={answers[name]} placeholder={example(path)} onChange={(event) => setAnswers({ ...answers, [name]: event.target.value })} />
    </Field>
  );

  const create = () => {
    const given = Object.fromEntries(codes.map((code) => [code, names[code].trim()]));
    if (!edit(t('createdSite'), (all) => startClean(all, { names: given, ...answers, photo }))) return;
    setLanguage(codes[0]);
    show({ kind: 'page', page: 'about' });
    onClose();
  };

  return (
    <Dialog title={t('welcomeTitle')} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (isComplete) create();
        }}
      >
        <p className="note">{t('welcomeText')} <button type="button" className="link" onClick={onLocale}>{t('interfaceLanguage')}</button></p>
        <p className="note">{t('haveSite')} <FileButton className="link" accept=".zip" onFile={onOpen}>{t('openSite')}</FileButton></p>
        <div className="fields">
          <Field label={t('siteLanguage')}>
            <Segments label={t('siteLanguage')} value={mode} onChange={setMode} choices={[{ value: 'en', name: t('onlyEnglish') }, { value: 'zh', name: t('onlyChinese') }, { value: 'both', name: t('bothLanguages') }]} />
          </Field>
          <div className="columns">
            {codes.map((code) => (
              <Field key={code} label={mode === 'both' ? t(code === 'en' ? 'nameEnglish' : 'nameChinese') : t('yourName')} htmlFor={`welcome-name-${code}`}>
                <input id={`welcome-name-${code}`} required value={names[code]} placeholder={exampleFor(['author', 'name'], code)} onChange={(event) => setNames({ ...names, [code]: event.target.value })} />
              </Field>
            ))}
          </div>
          <div className="columns">
            {input('position', t('position'), ['author', 'title'])}
            {input('institution', t('affiliation'), ['author', 'institution'])}
          </div>
          {input('email', t('email'), ['social', 'email'], 'email')}
          <Field label={t('photo')}>
            <div className="row">
              {photo && <img className="welcome-photo" src={assetAddress(photo)} alt="" />}
              <FileButton accept="image/*" onFile={setCropping}>{photo ? t('changePhoto') : t('choosePhoto')}</FileButton>
            </div>
          </Field>
        </div>
        <p className="note">{t('welcomeRemoves')}</p>
        <footer>
          <button type="button" className="quiet" onClick={onClose}>{t('lookAround')}</button>
          <button type="submit" className="main" disabled={!isComplete}>{t('createSite')}</button>
        </footer>
      </form>
      {cropping && (
        <CropDialog
          file={cropping}
          onClose={() => setCropping(null)}
          onDone={(asset) => {
            setPhoto(asset);
            setCropping(null);
          }}
        />
      )}
    </Dialog>
  );
}
