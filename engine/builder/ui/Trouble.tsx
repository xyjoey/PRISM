import type { Clash } from '../model/session.ts';
import { EditRefused } from '../model/toml.ts';
import type { FileContent } from '../model/project.ts';
import Dialog from './Dialog.tsx';
import { assetAddress, useStudio } from './studio.ts';

/** Asks which version to keep when a file was changed here and elsewhere. */
export function ClashDialog({ clash, mine, onChoose }: { clash: Clash; mine: FileContent | undefined; onChoose: (choice: 'mine' | 'theirs') => void }) {
  const { t } = useStudio();
  const version = (content: FileContent | undefined) => {
    if (content === undefined) return <p className="note">{t('fileDeleted')}</p>;
    if (typeof content === 'string') return <pre tabIndex={0}>{content}</pre>;
    return <img src={assetAddress(content)} alt="" />;
  };
  return (
    <Dialog title={t('clashTitle')} wide>
      <p>{t('clashText', { file: clash.path })}</p>
      <div className="versions">
        <section>
          <h3>{t('mine')}</h3>
          {version(mine)}
          <button type="button" className="main" onClick={() => onChoose('mine')}>{t('keepMine')}</button>
        </section>
        <section>
          <h3>{t('theirs')}</h3>
          {version(clash.theirs)}
          <button type="button" onClick={() => onChoose('theirs')}>{t('keepTheirs')}</button>
        </section>
      </div>
    </Dialog>
  );
}

/** A file whose layout does not allow the change can be written anew. */
export function RefusedDialog({ refusal, onAnswer }: { refusal: EditRefused; onAnswer: (rewrite: boolean) => void }) {
  const { t } = useStudio();
  return (
    <Dialog title={t('refusedTitle')} onClose={() => onAnswer(false)}>
      <p>{t('refusedText', { file: refusal.file })}</p>
      <footer>
        <button type="button" onClick={() => onAnswer(false)}>{t('cancel')}</button>
        <button type="button" className="main" onClick={() => onAnswer(true)}>{t('rewrite')}</button>
      </footer>
    </Dialog>
  );
}
