import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useStudio } from './studio.ts';

interface DialogProps {
  title: string;
  /** Without it, one of the answers has to be chosen */
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}

export default function Dialog({ title, onClose, children, wide, className = '' }: DialogProps) {
  const { t } = useStudio();
  const element = useRef<HTMLDialogElement>(null);
  const [before] = useState(() => document.activeElement);
  useEffect(() => {
    const dialog = element.current!;
    if (!dialog.open) dialog.showModal();
    // The browser would choose the button that closes it
    dialog.querySelector<HTMLElement>('input:not([type="radio"], [type="file"], [type="range"]), footer .main, footer .danger')?.focus();
    return () => {
      dialog.close();
      // Back to where somebody was writing, unless the answer has led somewhere else
      if (document.activeElement === document.body && before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [before]);

  return (
    <dialog
      ref={element}
      aria-label={title}
      className={`dialog ${wide ? 'wide' : ''} ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
    >
      <header>
        <h2>{title}</h2>
        {onClose && <button type="button" className="quiet square" onClick={onClose} aria-label={t('close')}><X size={18} /></button>}
      </header>
      {children}
    </dialog>
  );
}

export function Confirm({ title, text, action, onAnswer }: { title: string; text: string; action: string; onAnswer: (yes: boolean) => void }) {
  const { t } = useStudio();
  return (
    <Dialog title={title} onClose={() => onAnswer(false)}>
      <p>{text}</p>
      <footer>
        <button type="button" onClick={() => onAnswer(false)}>{t('cancel')}</button>
        <button type="button" className="danger" onClick={() => onAnswer(true)}>{action}</button>
      </footer>
    </Dialog>
  );
}
