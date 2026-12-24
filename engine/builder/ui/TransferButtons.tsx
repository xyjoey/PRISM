import { useImperativeHandle, useMemo, useState, type Ref } from 'react';
import { Download, FolderOpen, Save } from 'lucide-react';
import { BundleError, describeNote, type Note } from '../../bundle/index.ts';
import { downloadProject, downloadUpdate, downloadWebsite, onlineOf, openZip, type Moved, type OpenedFiles } from '../../online/transfer.ts';
import { getFile, isBuilderFile, isPortable, withFile, withoutFiles } from '../model/project.ts';
import type { Session } from '../model/session.ts';
import { isUntouched } from '../model/starter.ts';
import Dialog from './Dialog.tsx';
import { FileButton } from './files.tsx';
import MovedDialog from './MovedDialog.tsx';
import PublishDialog from './PublishDialog.tsx';
import { useStudio } from './studio.ts';
import type { WordKey } from './words.ts';

/** What other parts of the Builder ask for */
export interface Opener {
  /** Opens a zip file that was chosen somewhere else. */
  open: (file: File) => void;
  /** Asks before a change that takes the place of the whole website. */
  replace: (title: WordKey, change: () => void) => void;
}

/** Takes the project in and out as one file, and says what the user should know about it. */
export default function TransferButtons({ ref, session, inBrowser }: { ref: Ref<Opener>; session: Session; inBrowser: boolean }) {
  const { files, latestFiles, locale, t } = useStudio();
  const { manifest } = files;
  const isOnline = useMemo(() => onlineOf({ manifest }) !== undefined, [manifest]);
  const [question, setQuestion] = useState<{ title: WordKey; change: (about: string) => void } | null>(null);
  const [message, setMessage] = useState<{ title: WordKey; notes: Note[]; about: string[] } | null>(null);
  const [published, setPublished] = useState<{ notes: Note[]; count: number } | null>(null);
  const [moved, setMoved] = useState<{ moved: Moved; notes: Note[]; about: string[] } | null>(null);
  const [isBusy, setBusy] = useState(false);

  const run = async (title: WordKey, task: () => Promise<Note[] | void>) => {
    setBusy(true);
    try {
      const notes = await task();
      if (notes) setMessage({ title, notes, about: [] });
    } catch (error) {
      if (error instanceof BundleError) return setMessage({ title, notes: [error.note], about: [] });
      setMessage({ title, notes: [], about: [t('notDone')] });
      throw error;
    } finally {
      setBusy(false);
    }
  };
  const show = ({ files: next, notes, moved: report }: OpenedFiles, ...about: string[]) => {
    // Such as the code of own components, which nobody should get into a folder without knowing
    const isPossible = (path: string) => isBuilderFile(path) && (isPortable(path) || !/^Win/.test(navigator.platform));
    const leftOut = inBrowser ? [] : [...Object.keys(next.texts), ...Object.keys(next.assets)].filter((path) => !isPossible(path));
    if (leftOut.length > 0) about.push(t('leftOut', { files: leftOut.join(', ') }));
    if (session.readOnly.length > 0) about.push(t('readOnly', { file: session.readOnly.join(', ') }));
    const current = session.store.getState().files;
    session.change(t('openProject'), session.readOnly.reduce((all, path) => withFile(all, path, getFile(current, path)), withoutFiles(next, leftOut)));
    if (report) setMoved({ moved: report, notes, about });
    else setMessage({ title: 'openProject', notes, about });
  };
  const open = async (file: File) => {
    const opened = await openZip(file);
    // Somebody can have started to write in the meantime
    if (isUntouched(latestFiles())) show(opened);
    else setQuestion({ title: 'openProject', change: (about) => show(opened, about) });
  };
  const replace = async ({ title, change }: NonNullable<typeof question>) => {
    setQuestion(null);
    let folder: string | undefined;
    try {
      folder = await session.keep();
    } catch {
      return setMessage({ title, notes: [], about: [t('notReplaced')] });
    }
    change(folder ? t('replacedFolder', { folder }) : t('replacedBrowser'));
  };

  const openFile = (file: File) => void run('openProject', () => open(file));
  useImperativeHandle(ref, () => ({
    open: openFile,
    replace: (title, change) => setQuestion({
      title,
      change: (about) => {
        change();
        setMessage({ title, notes: [], about: [about] });
      },
    }),
  }));

  return (
    <>
      <FileButton className="quiet" accept=".zip" onFile={openFile}><FolderOpen size={16} />{t('openProject')}</FileButton>
      <button type="button" className="quiet" disabled={isBusy} onClick={() => void run('saveProject', () => downloadProject(files))}><Save size={16} />{t('saveProject')}</button>
      {isOnline && <button type="button" className="quiet" disabled={isBusy} onClick={() => void run('downloadUpdate', () => downloadUpdate(files))}><Download size={16} />{t('downloadUpdate')}</button>}
      <button type="button" className="main" disabled={isBusy} onClick={() => void run('downloadSite', async () => setPublished(await downloadWebsite(files)))}><Download size={16} />{t('downloadSite')}</button>
      {published && <PublishDialog {...published} onParts={() => void run('downloadSite', async () => void (await downloadWebsite(files, true)))} onClose={() => setPublished(null)} />}
      {moved && <MovedDialog {...moved} onClose={() => setMoved(null)} />}
      {question && (
        <Dialog title={t('replaceSite')} onClose={() => setQuestion(null)}>
          <p>{t(inBrowser ? 'replaceBrowser' : 'replaceFolder')}</p>
          <footer>
            <button type="button" className="aside" disabled={isBusy} onClick={() => void run('saveProject', () => downloadProject(files))}><Save size={16} />{t('saveProject')}</button>
            <button type="button" onClick={() => setQuestion(null)}>{t('cancel')}</button>
            <button type="button" className="main" onClick={() => void replace(question)}>{t('replace')}</button>
          </footer>
        </Dialog>
      )}
      {message && (
        <Dialog title={t(message.title)} onClose={() => setMessage(null)}>
          {message.notes.map((note) => <p key={note.code}>{describeNote(note, locale)}</p>)}
          {message.about.map((text) => <p key={text}>{text}</p>)}
        </Dialog>
      )}
    </>
  );
}
