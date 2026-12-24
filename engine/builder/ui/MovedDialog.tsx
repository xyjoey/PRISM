import type { ReactNode } from 'react';
import { describeNote, type Note } from '../../bundle/index.ts';
import type { Moved } from '../../online/transfer.ts';
import Dialog from './Dialog.tsx';
import { useStudio } from './studio.ts';

const withCode = (text: string): ReactNode[] => text.split(/`([^`]+)`/).map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part));

/** Draws the few signs of Markdown that the report uses: headings, lists and code. */
function drawReport(report: string): ReactNode[] {
  // The dialog has the title already
  const blocks = report.trim().split('\n\n').filter((block) => !block.startsWith('# '));
  return blocks.map((block, index) => {
    if (block.startsWith('## ')) return <h3 key={index}>{block.slice(3)}</h3>;
    if (!block.startsWith('- ')) return <p key={index} className="note">{withCode(block)}</p>;
    return (
      <ul key={index}>
        {block.split('\n').map((line, place) => <li key={place} data-inner={line.startsWith(' ') || undefined}>{withCode(line.replace(/^\s*- (\[ \] )?/, ''))}</li>)}
      </ul>
    );
  });
}

/** What became of a website that was made with PRISM 1. */
export default function MovedDialog({ moved, notes, about, onClose }: { moved: Moved; notes: Note[]; about: string[]; onClose: () => void }) {
  const { locale, t } = useStudio();

  return (
    <Dialog title={t('siteMoved')} onClose={onClose} wide>
      <p>{t('siteMovedText')}</p>
      <p><button type="button" onClick={moved.saveReport}>{t('saveReport')}</button></p>
      {notes.map((note) => <p key={note.code}>{describeNote(note, locale)}</p>)}
      {about.map((text) => <p key={text}>{text}</p>)}
      <div className="report">{drawReport(moved.report[locale])}</div>
    </Dialog>
  );
}
