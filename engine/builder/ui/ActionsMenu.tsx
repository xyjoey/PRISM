import { useRef, useState, type ComponentType, type KeyboardEvent } from 'react';
import { Ellipsis } from 'lucide-react';
import { useStudio } from './studio.ts';

export interface MenuAction {
  name: string;
  icon: ComponentType<{ size?: number }>;
  run: () => void;
}

/** Things that are done now and then, behind one small button */
export default function ActionsMenu({ actions }: { actions: MenuAction[] }) {
  const { t } = useStudio();
  const [isOpen, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const move = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      setOpen(false);
      button.current!.focus();
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...menu.current!.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    items.at((items.indexOf(document.activeElement as HTMLElement) + step) % items.length)?.focus();
  };

  return (
    <div className="menu" onKeyDown={isOpen ? move : undefined} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}>
      <button type="button" ref={button} className="quiet square" aria-haspopup="menu" aria-expanded={isOpen} aria-label={t('moreActions')} title={t('moreActions')} onClick={() => setOpen(!isOpen)}><Ellipsis size={18} /></button>
      {isOpen && (
        <div ref={menu} role="menu" tabIndex={-1}>
          {actions.map(({ name, icon: Icon, run }, index) => (
            <button
              type="button"
              role="menuitem"
              key={name}
              autoFocus={index === 0}
              onClick={() => {
                setOpen(false);
                run();
              }}
            >
              <Icon size={16} />{name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
