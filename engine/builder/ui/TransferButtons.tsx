import { useImperativeHandle, useState, type Ref } from 'react';
import { Download, FolderOpen, Save } from 'lucide-react';
import { BundleError, describeNote, type Manifest, type Note } from '../../bundle/index.ts';
import { downloadProject, downloadUpdate, downloadWebsite, openZip, type Moved } from '../../online/transfer.ts';
import type { ProjectFiles } from '../model/project.ts';
import Dialog from './Dialog.tsx';
import { FileButton } from './files.tsx';
import MovedDialog from './MovedDialog.tsx';
import PublishDialog from './PublishDialog.tsx';
import { useStudio } from './studio.ts';
import type { WordKey } from './words.ts';

/** Opens a zip file that was chosen somewhere else. */
export interface Opener {
  open: (file: File) => void;
}

/** Takes the project in and out as one file, and says what the user should know about it. */
export default function TransferButtons({ ref, onOpen }: { ref: Ref<Opener>; onOpen: (files: ProjectFiles) => void }) {
  const { files, locale, t } = useStudio();
  // Only a website that was opened is surely online, and not the last download
  const [online, setOnline] = useState<Manifest>();
  const [message, setMessage] = useState<{ title: WordKey; notes: Note[] } | null>(null);
  const [published, setPublished] = useState<{ notes: Note[]; count: number } | null>(null);
  const [moved, setMoved] = useState<{ moved: Moved; notes: Note[] } | null>(null);
  const [isBusy, setBusy] = useState(false);

  const run = async (title: WordKey, task: () => Promise<Note[] | void>) => {
    setBusy(true);
    try {
      const notes = await task();
      if (notes) setMessage({ title, notes });
    } catch (error) {
      if (!(error instanceof BundleError)) throw error;
      setMessage({ title, notes: [error.note] });
    } finally {
      setBusy(false);
    }
  };
  const open = async (file: File) => {
    const opened = await openZip(file);
    onOpen(opened.files);
    setOnline(opened.online);
    if (!opened.moved) return opened.notes;
    setMoved({ moved: opened.moved, notes: opened.notes });
  };

  const openFile = (file: File) => void run('openProject', () => open(file));
  useImperativeHandle(ref, () => ({ open: openFile }));

  return (
    <>
      <FileButton className="quiet" accept=".zip" onFile={openFile}><FolderOpen size={16} />{t('openProject')}</FileButton>
      <button type="button" className="quiet" disabled={isBusy} onClick={() => void run('saveProject', () => downloadProject(files, online))}><Save size={16} />{t('saveProject')}</button>
      {online?.site && <button type="button" className="quiet" disabled={isBusy} onClick={() => void run('downloadUpdate', () => downloadUpdate(files, online))}><Download size={16} />{t('downloadUpdate')}</button>}
      <button type="button" className="main" disabled={isBusy} onClick={() => void run('downloadSite', async () => setPublished(await downloadWebsite(files)))}><Download size={16} />{t('downloadSite')}</button>
      {published && <PublishDialog {...published} onParts={() => void run('downloadSite', async () => void (await downloadWebsite(files, true)))} onClose={() => setPublished(null)} />}
      {moved && <MovedDialog {...moved} onClose={() => setMoved(null)} />}
      {message && (
        <Dialog title={t(message.title)} onClose={() => setMessage(null)}>
          {message.notes.map((note) => <p key={note.code}>{describeNote(note, locale)}</p>)}
        </Dialog>
      )}
    </>
  );
}
