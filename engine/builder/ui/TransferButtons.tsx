import { useState } from 'react';
import { Download, FolderOpen, Save } from 'lucide-react';
import { BundleError, describeNote, type Manifest, type Note } from '../../bundle/index.ts';
import { downloadProject, downloadUpdate, downloadWebsite, openZip } from '../../online/transfer.ts';
import type { ProjectFiles } from '../model/project.ts';
import Dialog from './Dialog.tsx';
import { FileButton } from './files.tsx';
import PublishDialog from './PublishDialog.tsx';
import { useStudio } from './studio.ts';
import type { WordKey } from './words.ts';

/** Takes the project in and out as one file, and says what the user should know about it. */
export default function TransferButtons({ onOpen }: { onOpen: (files: ProjectFiles) => void }) {
  const { files, locale, t } = useStudio();
  // Only a website that was opened is surely online, and not the last download
  const [online, setOnline] = useState<Manifest>();
  const [message, setMessage] = useState<{ title: WordKey; notes: Note[] } | null>(null);
  const [published, setPublished] = useState<{ notes: Note[]; count: number } | null>(null);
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
    return opened.notes;
  };

  return (
    <>
      <FileButton className="quiet" accept=".zip" onFile={(file) => void run('openProject', () => open(file))}><FolderOpen size={16} />{t('openProject')}</FileButton>
      <button type="button" className="quiet" disabled={isBusy} onClick={() => void run('saveProject', () => downloadProject(files, online))}><Save size={16} />{t('saveProject')}</button>
      {online?.site && <button type="button" className="quiet" disabled={isBusy} onClick={() => void run('downloadUpdate', () => downloadUpdate(files, online))}><Download size={16} />{t('downloadUpdate')}</button>}
      <button type="button" className="main" disabled={isBusy} onClick={() => void run('downloadSite', async () => setPublished(await downloadWebsite(files)))}><Download size={16} />{t('downloadSite')}</button>
      {published && <PublishDialog {...published} onParts={() => void run('downloadSite', async () => void (await downloadWebsite(files, true)))} onClose={() => setPublished(null)} />}
      {message && (
        <Dialog title={t(message.title)} onClose={() => setMessage(null)}>
          {message.notes.map((note) => <p key={note.code}>{describeNote(note, locale)}</p>)}
        </Dialog>
      )}
    </>
  );
}
