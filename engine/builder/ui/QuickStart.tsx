import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { socialPresets } from '../../site/lib/socialLinks.ts';
import type { Locale } from '../../bundle/index.ts';
import type { Asset } from '../model/project.ts';
import { CONFIG, HOME, languagesOf, tableOf, textOf, usualPages } from '../model/site.ts';
import { isTemplate, ownSettings, startClean } from '../model/starter.ts';
import { authorNames } from '../model/papers.ts';
import { allNameKeys, nameKeys } from '../../site/lib/names.ts';
import { Field, LongText, Segments } from './controls.tsx';
import CropDialog from './CropDialog.tsx';
import Dialog from './Dialog.tsx';
import { FileButton } from './files.tsx';
import FindPapers, { type FoundPaper } from './FindPapers.tsx';
import { AccentChoice, ThemeChoice } from './LookPanel.tsx';
import { assetAddress, useStudio } from './studio.ts';
import { exampleFor, type WordKey } from './words.ts';

const steps = ['startLanguages', 'startAbout', 'startContact', 'startPages', 'startLook'] as const satisfies WordKey[];
const accounts = ['google_scholar', 'github', 'orcid', 'linkedin'].map((field) => socialPresets.find((preset) => preset.field === field)!);

type Texts = Record<string, string>;

/** The authors of some papers, who wrote most of them first, if none of them has one of the given names. */
function otherAuthors(papers: FoundPaper[], names: string[]): string[] {
  const counts = new Map<string, number>();
  for (const { entry } of papers) for (const name of authorNames(entry.fields.author)) counts.set(name, (counts.get(name) ?? 0) + 1);

  const own = new Set(names.flatMap((name) => allNameKeys({ name })));
  if ([...counts.keys()].some((name) => nameKeys(name).some((key) => own.has(key)))) return [];
  return [...counts].sort(([, a], [, b]) => b - a).map(([name]) => name).slice(0, 12);
}
const isGiven = (texts: Texts, code: string) => Boolean(texts[code]?.trim());

interface Props {
  isOpen: boolean;
  /** The website is kept in the browser and not in a folder */
  inBrowser: boolean;
  onClose: () => void;
  onLocale: (locale: Locale) => void;
  onOpen: (zip: File) => void;
  /** Asks before the change, because the website is no longer the example */
  onReplace: (change: () => void) => void;
}

/** Asks step by step for what a first website needs, and puts it in the place of the example. */
export default function QuickStart({ isOpen, inBrowser, onClose, onLocale, onOpen, onReplace }: Props) {
  const { files, locale, t, edit, setLanguage, show, tell } = useStudio();
  const [step, setStep] = useState(0);
  const [chosen, setMode] = useState<string>();
  const [first, setFirst] = useState<string>();
  // Somebody may have started in the files already
  const [texts, setTexts] = useState<Record<'names' | 'position' | 'institution' | 'bio' | 'interests', Texts>>(() => {
    const authors = languagesOf(files).map(({ code, folder }) => ({ code, author: tableOf(ownSettings(files, `${folder}/config.toml`).author) }));
    const from = (field: string) => Object.fromEntries(authors.map(({ code, author }) => [code, textOf(author[field])]));
    return { names: from('name'), position: from('title'), institution: from('institution'), bio: {}, interests: {} };
  });
  const [social, setSocial] = useState<Texts>(() => Object.fromEntries(Object.entries(tableOf(ownSettings(files, CONFIG).social)).filter((entry): entry is [string, string] => typeof entry[1] === 'string')));
  const [photo, setPhoto] = useState<Asset>();
  const [cropping, setCropping] = useState<File | null>(null);
  const [pages, setPages] = useState(['publications']);
  const [found, setFound] = useState<FoundPaper[]>([]);
  const [alias, setAlias] = useState<string>();
  const [theme, setTheme] = useState<{ name?: string; accent?: string }>({});

  // The answers are only here until the website is made from them
  const [start] = useState({ texts, social });
  const isAnswered = texts !== start.texts || social !== start.social || photo !== undefined || found.length > 0;
  // Another program or tab can have written in the website in the meantime
  const isExample = isTemplate(files);
  const wouldLose = isAnswered && (isOpen || isExample);
  useEffect(() => {
    if (!wouldLose) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [wouldLose]);

  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (step > 0) form.current?.querySelector<HTMLElement>('.fields input:not([type="radio"], [type="file"], [type="checkbox"]), .fields textarea')?.focus();
  }, [step]);
  if (!isOpen || (!isAnswered && !isExample)) return null;

  const mode = chosen ?? locale;
  const main = mode === 'both' ? first ?? locale : mode;
  const codes = mode === 'both' ? [main, main === 'zh' ? 'en' : 'zh'] : [mode];
  const isComplete = codes.some((code) => isGiven(texts.names, code));
  const wanted = pages.includes('publications') ? found.filter(({ isWanted }) => isWanted) : [];
  const authors = otherAuthors(wanted, codes.map((code) => texts.names[code] ?? ''));
  const isLast = step === steps.length - 1;

  /** The same field for each language of the website */
  const inEach = (name: keyof typeof texts, word: WordKey, draw: (id: string, value: string, change: (value: string) => void, code: string) => ReactNode) =>
    codes.map((code) => {
      const id = `start-${name}-${code}`;
      const label = codes.length > 1 ? t('inLanguage', { what: t(word), language: t(code === 'zh' ? 'chinese' : 'english') }) : t(word);
      return <Field key={id} label={label} htmlFor={id}>{draw(id, texts[name][code] ?? '', (value) => setTexts((before) => ({ ...before, [name]: { ...before[name], [code]: value } })), code)}</Field>;
    });
  // The browser says what is missing. Spaces are no name.
  const line = (field: string, isMissing = false) => (id: string, value: string, change: (value: string) => void, code: string) =>
    <input id={id} required={isMissing} pattern={isMissing ? '.*\\S.*' : undefined} autoComplete="off" value={value} placeholder={exampleFor(['author', field], code === 'zh' ? 'zh' : 'en')} onChange={(event) => change(event.target.value)} />;

  const create = () => {
    const answers = {
      ...texts,
      names: Object.fromEntries(codes.map((code) => [code, texts.names[code]?.trim() ?? ''])),
      interests: Object.fromEntries(codes.map((code) => [code, (texts.interests[code] ?? '').split(/[,，、;；\n]/).map((word) => word.trim()).filter(Boolean)])),
      social,
      photo,
      pages,
      papers: wanted.map(({ entry }) => entry),
      aliases: alias && authors.includes(alias) ? [alias] : [],
      theme,
    };
    const make = () => {
      if (!edit(t(isExample ? 'createdSite' : 'quickStart'), (all) => startClean(all, answers))) return;
      setLanguage(codes[0]);
      show({ kind: 'page', page: HOME });
      onClose();
      tell(t('siteReady'));
    };
    if (isExample) make();
    else onReplace(make);
  };

  const choose = (name: string, title: string) => (
    <label key={name}>
      <input type="checkbox" checked={pages.includes(name)} onChange={(event) => setPages(event.target.checked ? [...pages, name] : pages.filter((page) => page !== name))} />
      <span>{pages.includes(name) && <Check size={14} />}{title}</span>
    </label>
  );

  return (
    <Dialog title={t('quickStart')} onClose={onClose} className="quick-start">
      <ol className="stages">
        {steps.map((name, index) => (
          <li key={name} aria-current={index === step ? 'step' : undefined} data-done={index < step || undefined}>
            <button type="button" disabled={index > 1 && !isComplete} onClick={() => setStep(index)}><span>{index < step ? <Check size={13} /> : index + 1}</span>{t(name)}</button>
          </li>
        ))}
      </ol>
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          if (isLast) create();
          else setStep(step + 1);
        }}
      >
        {step === 0 && (
          <div className="fields">
            <p className="note">{t('quickStartText')}</p>
            <p className="privacy"><ShieldCheck size={20} /><span><strong>{t(inBrowser ? 'privateBrowser' : 'privateFolder')}</strong> {t('privateLookup')}</span></p>
            <Field label={t('builderLanguage')}>
              <Segments label={t('builderLanguage')} value={locale} onChange={(value) => onLocale(value as Locale)} choices={[{ value: 'en', name: 'English' }, { value: 'zh', name: '中文' }]} />
            </Field>
            <Field label={t('siteLanguage')}>
              <Segments label={t('siteLanguage')} value={mode} onChange={setMode} choices={[{ value: 'en', name: 'English' }, { value: 'zh', name: '中文' }, { value: 'both', name: t('bothLanguages') }]} />
            </Field>
            {mode === 'both' && (
              <Field label={t('firstLanguage')} help={t('firstLanguageHelp')}>
                <Segments label={t('firstLanguage')} value={main} onChange={setFirst} choices={[{ value: 'en', name: 'English' }, { value: 'zh', name: '中文' }]} />
              </Field>
            )}
            <p className="note">{t('haveSite')} <FileButton className="link" accept=".zip" onFile={onOpen}>{t('openSite')}</FileButton></p>
          </div>
        )}
        {step === 1 && (
          <div className="fields">
            <div className="columns">{inEach('names', 'yourName', line('name', !isComplete))}</div>
            <div className="columns">{inEach('position', 'position', line('title'))}{codes.length === 1 && inEach('institution', 'affiliation', line('institution'))}</div>
            {codes.length > 1 && <div className="columns">{inEach('institution', 'affiliation', line('institution'))}</div>}
            <Field label={t('photo')}>
              <div className="row">
                {photo && <img className="welcome-photo" src={assetAddress(photo)} alt="" />}
                <FileButton accept="image/*" onFile={setCropping}>{photo ? t('changePhoto') : t('choosePhoto')}</FileButton>
              </div>
            </Field>
            <div className="columns">{inEach('bio', 'shortBio', (id, value, change) => <LongText id={id} rows={3} value={value} onChange={change} />)}</div>
            <div className="columns">
              {inEach('interests', 'researchInterests', (id, value, change, code) => <input id={id} autoComplete="off" value={value} placeholder={t(code === 'zh' ? 'interestsChinese' : 'interestsEnglish')} onChange={(event) => change(event.target.value)} />)}
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="fields">
            <p className="note">{t('contactText')}</p>
            <Field label={t('email')} htmlFor="start-email">
              <input id="start-email" type="email" value={social.email ?? ''} placeholder={exampleFor(['social', 'email'], locale)} onChange={(event) => setSocial({ ...social, email: event.target.value })} />
            </Field>
            {accounts.map(({ field, name, nameZh = name }) => (
              <Field key={field} label={locale === 'zh' ? nameZh : name} htmlFor={`start-${field}`}>
                <input id={`start-${field}`} autoComplete="off" value={social[field] ?? ''} placeholder={exampleFor(['social', field], locale)} onChange={(event) => setSocial({ ...social, [field]: event.target.value })} />
              </Field>
            ))}
          </div>
        )}
        {step === 3 && (
          <div className="fields">
            <Field label={t('whichPages')} help={t('whichPagesHelp')}>
              <div className="chips" role="group" aria-label={t('whichPages')}>
                {usualPages.map(({ name, titles }) => choose(name, titles[locale]))}
                {choose('news', t('newsOnHome'))}
              </div>
            </Field>
            {pages.includes('publications') && (
              <Field label={t('yourPapers')} htmlFor="start-papers">
                <FindPapers id="start-papers" papers={[]} found={found} onFound={setFound} collect />
                <p className="note">{t('papersOnHome')}</p>
              </Field>
            )}
            {authors.length > 0 && (
              <Field label={t('nameInPapers')} help={t('nameInPapersHelp')}>
                <div className="chips" role="radiogroup" aria-label={t('nameInPapers')}>
                  {authors.map((name) => (
                    <label key={name}>
                      <input type="radio" name="start-alias" checked={alias === name} onChange={() => setAlias(name)} />
                      <span>{alias === name && <Check size={14} />}{name}</span>
                    </label>
                  ))}
                </div>
              </Field>
            )}
          </div>
        )}
        {isLast && (
          <div className="fields">
            <Field label={t('theme')}><ThemeChoice value={theme.name ?? ''} onChange={(name) => setTheme({ ...theme, name })} /></Field>
            <Field label={t('ownColour')}><AccentChoice value={theme.accent ?? ''} onChange={(accent) => setTheme({ ...theme, accent })} /></Field>
            <p className="note">{t('lookLater')}</p>
          </div>
        )}
        <footer>
          {step === 0 && <button type="button" className="quiet aside" onClick={onClose}>{t('lookAround')}</button>}
          {step > 0 && <button type="button" className="quiet aside" onClick={() => setStep(step - 1)}>{t('back')}</button>}
          {step > 0 && !isLast && <button type="button" className="quiet" onClick={() => form.current!.reportValidity() && create()}>{t('finishNow')}</button>}
          <button type="submit" className="main">{t(isLast ? 'createSite' : 'next')}</button>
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
