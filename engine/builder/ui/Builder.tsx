import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Redo2, Search, Undo2 } from 'lucide-react';
import { useStore } from 'zustand';
import { bibFileOf } from '../model/papers.ts';
import { changedPaths, getFile, nameIn, type ProjectFiles } from '../model/project.ts';
import type { Session } from '../model/session.ts';
import { blogFolder, CONFIG, HOME, languagesOf, listOf, pageAt, pagesOf, textOf } from '../model/site.ts';
import { postOn } from '../model/posts.ts';
import { postAddress } from '../model/rename.ts';
import { isLarge } from '../model/search.ts';
import { isTemplate } from '../model/starter.ts';
import { followId, type Place } from '../model/places.ts';
import { EditRefused, hasFile, readTable, rewriteFile } from '../model/toml.ts';
import { followOpened, fromAddress, toAddress } from '../model/view-address.ts';
import icon from '../icon.svg';
import logo from '../logo.svg';
import ActionsMenu from './ActionsMenu.tsx';
import FilesPanel from './FilesPanel.tsx';
import { LanguagesPanel, ProblemsPanel, ProfilePanel, SettingsPanel } from './OtherPanels.tsx';
import { SkippedDialog } from './ManageDialogs.tsx';
import NamesPanel from './NamesPanel.tsx';
import PagePanel, { LinkPanel } from './PagePanel.tsx';
import PagesPanel from './PagesPanel.tsx';
import PapersPanel from './PapersPanel.tsx';
import PeoplePanel from './PeoplePanel.tsx';
import LookPanel from './LookPanel.tsx';
import Preview, { type Revealed } from './Preview.tsx';
import QuickStart from './QuickStart.tsx';
import Rail from './Rail.tsx';
import SearchDialog from './SearchDialog.tsx';
import { useCursor } from './cursor.ts';
import { StudioContext, useTop, type Studio, type View } from './studio.ts';
import TransferButtons, { type Opener } from './TransferButtons.tsx';
import { ClashDialog, RefusedDialog } from './Trouble.tsx';
import { useRender } from './useRender.ts';
import { firstLocale, LOCALE_KEY, translator, type WordKey } from './words.ts';

const PREVIEW_KEY = 'prism-builder-preview';

interface OpenPlace {
  view: View;
  /** The files in which a paper or link has this position */
  files: ProjectFiles;
  /** Another one with everything that is opened, but not when what is open gets another address */
  count: number;
  /** The open post after it got another address */
  moved?: string;
}

/** Steps of the browser differ in more than the language. */
const withoutLanguage = (address: string) => address.replace(/&language=.*$/, '');
const postIn = (address: string) => nameIn(new URLSearchParams(address.slice(1)).get('post') ?? '');

interface BuilderProps {
  session: Session;
  /** The project is kept in the browser and not in a folder */
  inBrowser: boolean;
}

export default function Builder({ session, inBrowser }: BuilderProps) {
  const { files, past, future, status, clashes, updated, failed: unsaved, legacy } = useStore(session.store);
  const [locale, setLocale] = useState(firstLocale);
  const [opened] = useState(() => fromAddress(files, window.location.hash));
  const [code, setCode] = useState(opened?.language ?? '');
  const [placed, setPlaced] = useState<OpenPlace>(() => ({ view: opened?.view ?? { kind: 'page', page: HOME }, files, count: 0 }));
  const { view } = placed;
  const [shownPage, setShownPage] = useState(() => (opened?.post && postAddress(files, nameIn(opened.post))) || (opened?.view.kind === 'page' ? opened.view.page : HOME));
  const [wanted, setWanted] = useState<Place | undefined>(() => (opened?.post ? { file: opened.post } : undefined));
  const [revealed, setRevealed] = useState<Revealed>();
  const [isPreviewHidden, setPreviewHidden] = useState(() => localStorage.getItem(PREVIEW_KEY) === 'hidden');
  const [refusal, setRefusal] = useState<{ error: EditRefused; label: string; merge?: string } | null>(null);
  const [refused, setRefused] = useState<Record<string, string>>({});
  /** The form that the refused texts belong to */
  const [noted, setNoted] = useState('');
  const [round, setRound] = useState(0);
  const [message, setMessage] = useState<{ text: string; key: number } | null>(null);
  const [pane, setPane] = useState<'contents' | 'edit' | 'preview'>('edit');
  const [skipped, setSkipped] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [welcome, setWelcome] = useState(() => isTemplate(files));
  const opener = useRef<Opener>(null);
  /** The field that somebody types in, as long as its text does not belong to the website, such as a search */
  const ownText = useRef<EventTarget | null>(null);

  const t = useMemo(() => translator(locale), [locale]);
  const languages = useMemo(() => languagesOf(files), [files]);
  const language = languages.find((other) => other.code === code) ?? languages.find((other) => other.code === locale && !code) ?? languages[0];
  // A language can have a file of its own, with the papers in another order
  const hasOtherBib = view.kind === 'page' && view.paper !== undefined && view.bib !== bibFileOf(files, view.page, language.folder);
  if (placed.files !== files || hasOtherBib) {
    const post = view.kind === 'page' && wanted?.file.endsWith('.md') ? nameIn(wanted.file) : undefined;
    const next = followOpened(placed.files, files, { view, post, shown: shownPage }, language.folder);
    const hasMoved = next.post !== undefined && next.post !== post;
    setPlaced({ ...placed, files, view: next.view, ...(hasMoved && { moved: next.post }) });
    setShownPage(next.shown);
    if (hasMoved) setWanted({ file: `${language.folder}/${next.post}` });
    // Its new text was made before another program has written there
    if (refusal && files.texts[refusal.error.file] !== placed.files.texts[refusal.error.file]) setRefusal(null);
    setRefused(Object.fromEntries(Object.entries(refused).flatMap(([id, reason]) => {
      const now = followId(placed.files, files, id);
      return now === undefined ? [] : [[now, reason]];
    })));
  }
  const setLanguage = useCallback((next: string) => {
    setCode(next);
    // A place in a list is only right until the list changes. An open post stays open.
    setWanted((before) => (before?.path && !before.file.endsWith('.md') ? undefined : before));
  }, []);
  const { pages, issues, onPage, failed } = useRender(files, languages, shownPage, language);
  const menu = pagesOf(files, language);
  const tell = useCallback((text: string) => setMessage({ text, key: Date.now() }), []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
    localStorage.setItem(LOCALE_KEY, locale);
  }, [locale]);

  const setView = useCallback((wanted: View) => {
    const { files } = session.store.getState();
    const next = wanted.kind === 'page' && wanted.paper !== undefined ? { bib: bibFileOf(files, wanted.page, language.folder), ...wanted } : wanted;
    setPlaced((before) => {
      const isSame = before.view.kind === 'page' && next.kind === 'page'
        ? before.view.page === next.page && before.view.paper === next.paper && before.view.bib === next.bib
        : next.kind !== 'link' && JSON.stringify(before.view) === JSON.stringify(next);
      return { view: next, files, count: before.count + (isSame ? 0 : 1) };
    });
  }, [session, language.folder]);
  const show = useCallback((next: View) => {
    setView(next);
    setWanted(undefined);
    setPane('edit');
    if (next.kind === 'page') setShownPage(next.page);
    if (next.kind === 'profile') setShownPage(HOME);
  }, [setView]);

  const goTo = useCallback<Studio['goTo']>((place, follows) => {
    const { file, path, paper } = place;
    const name = file.slice(file.indexOf('/') + 1);
    const current = session.store.getState().files;
    const all = pagesOf(current, languagesOf(current)[0]);
    const usesFile = (page: string) => {
      const table = readTable(current, `content/${page}.toml`);
      return name.startsWith(`${textOf(table?.source) || page}/`) || [table, ...listOf(table?.sections)].some((part) => textOf(part?.source) === name);
    };

    if (file.endsWith('.bib')) {
      const page = all.find((other) => other.type === 'publication' && nameIn(bibFileOf(current, other.name, 'content')) === name);
      // The papers of a single section have no form, only their text
      setView(page ? { kind: 'page', page: page.name, ...(paper !== undefined && { paper, bib: file }) } : { kind: 'problems' });
      if (follows && page) setShownPage(page.name);
    } else if (name === 'config.toml') {
      const [part, index] = path ?? [];
      const entry = part === 'navigation' && typeof index === 'number' ? pageAt(current, file, index) : undefined;
      if (entry) setView(entry.link === undefined ? { kind: 'page', page: entry.name } : { kind: 'link', index: entry.index });
      else setView({ kind: ['author', 'social', 'links'].includes(String(part)) ? 'profile' : part === 'i18n' ? 'languages' : part === 'theme' ? 'look' : 'settings' });
    } else if (name === 'collaborators.toml') {
      setView({ kind: 'people' });
    } else if (name.endsWith('.css')) {
      setView({ kind: 'look' });
    } else if (name === `${HOME}.toml` && path?.[0] === 'profile') {
      setView({ kind: 'profile' });
    } else {
      const page = all.find((other) => `${other.name}.toml` === name) ?? all.find((other) => other.link === undefined && usesFile(other.name));
      setView(page ? { kind: 'page', page: page.name } : { kind: 'problems' });
      if (follows && page) setShownPage(postAddress(current, name) ?? page.name);
    }
    const language = languagesOf(current).find(({ folder }) => file.startsWith(`${folder}/`));
    // Some settings are in content/config.toml for all languages, and most papers are in one file
    const isBib = file.endsWith('.bib');
    if (language && (isBib ? language.folder !== 'content' : follows && file !== CONFIG)) setCode(language.code);
    setWanted(place);
    setPane('edit');
  }, [session, setView]);

  const accept = useCallback((id: string) => setRefused((before) => (id in before ? Object.fromEntries(Object.entries(before).filter(([other]) => other !== id)) : before)), []);
  const edit = useCallback<Studio['edit']>((label, change, merge) => {
    ownText.current = null;
    const refuse = (text: string) => {
      if (merge) setRefused((before) => ({ ...before, [merge]: text }));
      return false;
    };
    const current = session.store.getState().files;
    try {
      const next = change(current);
      const locked = changedPaths(current, next).find((path) => session.readOnly.includes(path));
      if (locked) {
        const reason = t('readOnly', { file: locked });
        tell(reason);
        return refuse(reason);
      }
      session.change(label, next, merge);
    } catch (error) {
      if (!(error instanceof EditRefused)) throw error;
      const reasons: Partial<Record<string, WordKey>> = { 'unbalanced-value': 'bracesBroken', 'incomplete-entry': 'bibtexBroken' };
      const reason = reasons[error.reason];
      if (error.next) setRefusal({ error, label, merge });
      // What is only unfinished needs no message at every letter
      else if (!reason || !merge) tell(t(reason ?? 'refusedPlain', { file: error.file }));
      return refuse(t(reason ?? 'notSaved'));
    }
    if (merge) accept(merge);
    return true;
  }, [session, t, tell, accept]);

  const editMany = useCallback<Studio['editMany']>((label, change, done) => {
    let left: string[] = [];
    const isDone = edit(label, (all) => {
      const outcome = change(all);
      left = outcome.skipped;
      return outcome.files;
    });
    if (!isDone) return false;
    if (left.length > 0) setSkipped(left);
    else if (done) tell(typeof done === 'string' ? done : done());
    return true;
  }, [edit, tell]);

  const undo = useCallback(() => {
    setRound((before) => before + 1);
    // The last thing that was typed is not part of the content yet
    if (Object.keys(refused).length > 0) return setRefused({});
    const what = session.undo();
    if (what) tell(t('undone', { what }));
  }, [session, t, tell, refused]);
  const redo = useCallback(() => {
    setRound((before) => before + 1);
    const what = session.redo();
    if (what) tell(t('redone', { what }));
  }, [session, t, tell]);

  useEffect(() => {
    // The website behind a dialog stays as it is
    const step = (isRedo: boolean) => !document.querySelector('dialog[open]') && (isRedo ? redo : undo)();
    const press = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.isComposing) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        // In a text, the same keys make a link
        if (event.target instanceof HTMLTextAreaElement && event.target.closest('.markdown')) return;
        event.stopPropagation();
        setSearching((before) => !before && !document.querySelector('dialog[open]'));
      } else if (key === 's') void session.save();
      else if (key === 'z' || (key === 'y' && !event.metaKey)) {
        // The browser takes back what was typed there
        if (event.target === ownText.current) return;
        step(key === 'y' || event.shiftKey);
      } else return;
      event.preventDefault();
    };
    // This comes before the answer of the field, so a change of the website has the last word. A Chinese word counts when it is complete.
    const type = (event: Event) => {
      const { inputType = '' } = event as InputEvent;
      if (event.type === 'compositionend' || (inputType && !inputType.includes('Composition'))) ownText.current = event.target;
    };
    // Many browsers have one history for all fields. It never goes on in another field than the one with the cursor.
    const takeBack = (event: InputEvent) => {
      if (!event.inputType.startsWith('history')) return;
      const isOwn = document.activeElement === ownText.current;
      if (isOwn && event.target === ownText.current) return;
      event.preventDefault();
      // It can come from the menu of the browser, too
      if (!isOwn) step(event.inputType === 'historyRedo');
    };
    const leave = (event: BeforeUnloadEvent) => {
      if (!session.hasUnsaved()) return;
      void session.save();
      event.preventDefault();
    };
    window.addEventListener('keydown', press, true);
    window.addEventListener('input', type, true);
    window.addEventListener('compositionend', type, true);
    window.addEventListener('beforeinput', takeBack, true);
    window.addEventListener('beforeunload', leave);
    return () => {
      window.removeEventListener('keydown', press, true);
      window.removeEventListener('input', type, true);
      window.removeEventListener('compositionend', type, true);
      window.removeEventListener('beforeinput', takeBack, true);
      window.removeEventListener('beforeunload', leave);
    };
  }, [session, undo, redo]);

  useEffect(() => {
    const look = () => void session.refresh().catch(() => {});
    const timer = setInterval(look, 2000);
    window.addEventListener('focus', look);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', look);
    };
  }, [session]);

  useEffect(() => {
    if (updated.length > 0) tell(t('updatedOutside', { what: updated.join(', ') }));
  }, [updated, t, tell]);

  useEffect(() => {
    // A file that misses its place would open instead of the Builder
    const stop = (event: DragEvent) => event.dataTransfer?.types.includes('Files') && event.preventDefault();
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => {
      window.removeEventListener('dragover', stop);
      window.removeEventListener('drop', stop);
    };
  }, []);

  useCursor(wanted);

  const reveal = useCallback((place: Place, isTyping = false) => setRevealed({ ...place, isTyping }), []);
  const togglePreview = () => {
    localStorage.setItem(PREVIEW_KEY, isPreviewHidden ? 'shown' : 'hidden');
    setPreviewHidden(!isPreviewHidden);
  };
  const studio: Studio = { files, latestFiles: () => session.store.getState().files, languages, language, setLanguage, locale, t, view, show, edit, editMany, endStep: session.endStep, refused, accept, round, readOnly: session.readOnly, issues, isChecked: pages !== undefined || failed, wanted, goTo, reveal, isPreviewHidden, togglePreview, preview: setShownPage, tell };
  const page = view.kind === 'page' ? menu.find((other) => other.name === view.page && other.link === undefined) ?? menu.find(({ isHome }) => isHome) : undefined;
  const isPost = page?.type === 'blog' && wanted?.file.endsWith('.md') && nameIn(wanted.file).startsWith(`${blogFolder(files, page.name)}/`) && languages.some(({ folder }) => [folder, 'content'].some((each) => hasFile(files, `${each}/${nameIn(wanted.file)}`)));
  const post = isPost ? `${language.folder}/${nameIn(wanted!.file)}` : undefined;

  // What a field could not save goes with its form
  const form = `${placed.count} ${language.code} ${post}`;
  if (form !== noted) {
    setNoted(form);
    setRefused({});
  }

  const address = toAddress(files, { view, post, language: languages.length > 1 ? language.code : undefined });
  const last = useRef({ count: placed.count, isBack: false });
  useEffect(() => {
    const { count, isBack } = last.current;
    last.current = { count: placed.count, isBack: false };
    const { hash } = window.location;
    if (hash === address) return;
    // The first address, what somebody goes back to, another language and another address of what is open are no steps to go back to
    const isOther = placed.count === count ? ![postIn(hash), placed.moved].includes(postIn(address)) : withoutLanguage(hash) !== withoutLanguage(address);
    window.history[hash && !isBack && isOther ? 'pushState' : 'replaceState'](null, '', address);
  }, [address, placed]);
  useEffect(() => {
    const goBack = () => {
      const before = fromAddress(session.store.getState().files, window.location.hash);
      if (!before) return;
      last.current.isBack = true;
      setView(before.view);
      setWanted(before.post ? { file: before.post } : undefined);
      if (before.language) setCode(before.language);
      const current = session.store.getState().files;
      if (before.view.kind === 'page') setShownPage((before.post && postAddress(current, nameIn(before.post))) || before.view.page);
    };
    window.addEventListener('popstate', goBack);
    return () => window.removeEventListener('popstate', goBack);
  }, [session, setView]);

  const readOnlyHere = session.readOnly.find((path) => path === (page?.type === 'publication' ? bibFileOf(files, page.name, language.folder) : `${language.folder}/${page ? `${page.name}.toml` : 'config.toml'}`));
  // A file that has to be decided on is not saved
  const shownStatus = status === 'saved' && clashes.length > 0 ? 'waiting' : status;
  const statusWord: WordKey = shownStatus === 'saved' && inBrowser ? 'savedBrowser' : shownStatus;
  const hasLanguages = languages.length > 1 && !['files', 'look', 'people', 'names', 'problems', 'languages'].includes(view.kind) && !(view.kind === 'page' && view.paper !== undefined);

  return (
    <StudioContext.Provider value={studio}>
      <div className="builder" data-pane={pane} data-writing={post ? '' : undefined} data-preview={post && isPreviewHidden ? 'hidden' : undefined}>
        <header className="top">
          <picture className="logo">
            <source media="(max-width: 900px)" srcSet={icon} />
            <img src={logo} alt="PRISM Builder" />
          </picture>
          <span className="status" role="status">{t(statusWord)}</span>
          {/* The cursor stays where it is */}
          <div className="row" onMouseDown={(event) => event.preventDefault()}>
            <button type="button" className="quiet square" disabled={past.length === 0} title={t('undo')} aria-label={t('undo')} onClick={undo}><Undo2 size={18} /></button>
            <button type="button" className="quiet square" disabled={future.length === 0} title={t('redo')} aria-label={t('redo')} onClick={redo}><Redo2 size={18} /></button>
          </div>
          {isLarge(files) && <button type="button" className="find-all" onClick={() => setSearching(true)}><Search size={16} /><span>{t('searchAll')}</span><kbd>{/Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd></button>}
          <div className="row end">
            <TransferButtons ref={opener} session={session} inBrowser={inBrowser} />
            <ActionsMenu
              label={t('builderLanguage')}
              icon={Globe}
              size={18}
              actions={[{ name: 'English', lang: 'en', isChosen: locale === 'en', run: () => setLocale('en') }, { name: '中文', lang: 'zh', isChosen: locale === 'zh', run: () => setLocale('zh') }]}
            />
          </div>
        </header>
        <Rail />
        <main className="panel" tabIndex={-1}>
          {isTemplate(files) && !welcome && (
            <div className="notice">
              <p>{t('exampleBanner')}</p>
              <button type="button" className="main" onClick={() => setWelcome(true)}>{t('startOwn')}</button>
            </div>
          )}
          {status === 'disconnected' && <div className="notice" data-severity="error"><p><strong>{t('disconnected')}</strong> {t('disconnectedText')}</p></div>}
          {unsaved.length > 0 && <div className="notice" data-severity="error"><p>{t(inBrowser ? 'failedBrowser' : 'failedFiles', { files: unsaved.join(', ') })}</p></div>}
          {legacy.length > 0 && (
            <div className="notice">
              <p>{t('legacyFiles', { files: legacy.join(', ') })}</p>
              <button type="button" onClick={session.convert}>{t('convert')}</button>
            </div>
          )}
          {readOnlyHere && <div className="notice"><p>{t('readOnly', { file: readOnlyHere })}</p></div>}
          {hasLanguages && <LanguageTabs studio={studio} />}
          <Panel key={`${view.kind === 'page' ? 'page' : view.kind === 'link' ? `link-${placed.count}` : JSON.stringify(view)}-${page?.name ?? ''}-${language.code}`} view={view} count={placed.count} page={page} />
        </main>
        <Preview
          pages={pages}
          texts={onPage}
          failed={failed}
          page={shownPage}
          revealed={revealed}
          post={post}
          onPage={(name, { folder }) => {
            const wantedPost = postOn(files, name);
            if (menu.some((other) => other.name === name)) show({ kind: 'page', page: name });
            else if (wantedPost) goTo({ file: `${folder}/${wantedPost}` }, true);
            else setShownPage(name);
          }}
          onSearch={() => setSearching(true)}
        />
        <nav className="panes" aria-label={t('contents')}>
          {(['contents', 'edit', 'preview'] as const).map((name) => <button type="button" key={name} aria-pressed={pane === name} onClick={() => setPane(name)}>{t(name)}</button>)}
        </nav>

        <QuickStart
          isOpen={welcome}
          inBrowser={inBrowser}
          onClose={() => setWelcome(false)}
          onLocale={setLocale}
          onOpen={(file) => {
            setWelcome(false);
            opener.current?.open(file);
          }}
          onReplace={(change) => opener.current?.replace('quickStart', change)}
        />
        {clashes.length > 0 && <ClashDialog key={clashes[0].path} clash={clashes[0]} mine={getFile(files, clashes[0].path)} onChoose={(choice) => session.resolve(clashes[0].path, choice)} />}
        {refusal && (
          <RefusedDialog
            refusal={refusal.error}
            onAnswer={(rewrite) => {
              setRefusal(null);
              if (rewrite) edit(refusal.label, (all) => rewriteFile(all, refusal.error.file, refusal.error.next!), refusal.merge);
            }}
          />
        )}
        {searching && <SearchDialog onClose={() => setSearching(false)} />}
        {skipped.length > 0 && <SkippedDialog names={skipped} onClose={() => setSkipped([])} />}
        <div className="toast" role="status">{message && <span key={message.key}>{message.text}</span>}</div>
      </div>
    </StudioContext.Provider>
  );
}

function Panel({ view, count, page }: { view: View; count: number; page?: ReturnType<typeof pagesOf>[number] }) {
  useTop();
  switch (view.kind) {
    case 'profile':
      return <ProfilePanel />;
    case 'people':
      return <PeoplePanel person={view.person} />;
    case 'files':
      return <FilesPanel file={view.file} />;
    case 'names':
      return <NamesPanel wanted={view.name} />;
    case 'pages':
      return <PagesPanel />;
    case 'look':
      return <LookPanel />;
    case 'settings':
      return <SettingsPanel />;
    case 'languages':
      return <LanguagesPanel />;
    case 'problems':
      return <ProblemsPanel />;
    case 'link':
      return <LinkPanel index={view.index} />;
    case 'page':
      if (!page) return <ProblemsPanel />;
      return page.type === 'publication' ? <PapersPanel page={page} paper={view.paper} count={count} /> : <PagePanel page={page} />;
  }
}

function LanguageTabs({ studio: { languages, language, setLanguage, t } }: { studio: Studio }) {
  return (
    <div className="tabs" role="group" aria-label={t('editingIn')}>
      {languages.map(({ code, name }) => <button type="button" key={code} aria-pressed={code === language.code} onClick={() => setLanguage(code)}>{name}</button>)}
    </div>
  );
}
