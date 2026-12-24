import type { Clash } from '../model/session.ts';
import { EditRefused } from '../model/toml.ts';
import type { FileContent } from '../model/project.ts';
import { changedLines, withBoth } from '../model/text-change.ts';
import Dialog from './Dialog.tsx';
import { assetAddress, useStudio } from './studio.ts';

/** Lines to show above and below a change */
const AROUND = 3;

/** What one of the two has changed in a text */
function Changes({ before, after }: { before: string; after: string }) {
  const { now, above, below } = changedLines(before, after);
  const [start, end] = [Math.max(0, above - AROUND), now.length - Math.max(0, below - AROUND)];
  const draw = (from: number, to: number) => now.slice(from, to).map((line) => `${line}\n`).join('');
  return <pre tabIndex={0}>{start > 0 && '…\n'}{draw(start, above)}<mark>{draw(above, now.length - below)}</mark>{draw(now.length - below, end)}{end < now.length && '…'}</pre>;
}

/** Asks which version to keep when a file was changed here and elsewhere. */
export function ClashDialog({ clash: { path, before, theirs }, mine, onChoose }: { clash: Clash; mine: FileContent | undefined; onChoose: (choice: 'mine' | 'theirs' | { both: string }) => void }) {
  const { t } = useStudio();
  const both = typeof before === 'string' && typeof mine === 'string' && typeof theirs === 'string' ? withBoth(before, mine, theirs) : undefined;
  const version = (content: FileContent | undefined) => {
    if (content === undefined) return <p className="note">{t('fileDeleted')}</p>;
    if (typeof content === 'string') return <Changes before={typeof before === 'string' ? before : ''} after={content} />;
    return <img src={assetAddress(content)} alt="" />;
  };
  return (
    <Dialog title={t('clashTitle')} wide>
      <p>{t('clashText', { file: path })}</p>
      <div className="versions">
        <section>
          <h3>{t('mine')}</h3>
          {version(mine)}
          <button type="button" className={both === undefined ? 'main' : undefined} onClick={() => onChoose('mine')}>{t('keepMine')}</button>
        </section>
        <section>
          <h3>{t('theirs')}</h3>
          {version(theirs)}
          <button type="button" onClick={() => onChoose('theirs')}>{t('keepTheirs')}</button>
        </section>
      </div>
      {both !== undefined && <footer><button type="button" className="main" onClick={() => onChoose({ both })}>{t('keepBoth')}</button></footer>}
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
