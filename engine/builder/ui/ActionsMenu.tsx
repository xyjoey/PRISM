import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type KeyboardEvent } from 'react';
import { Check, Ellipsis } from 'lucide-react';
import { useStudio } from './studio.ts';

export interface MenuAction {
  name: string;
  icon?: ComponentType<{ size?: number }>;
  /** For one of several choices, whether it is the current one */
  isChosen?: boolean;
  /** Of the name, if it is not that of the interface */
  lang?: string;
  run: () => void;
}

interface ActionsMenuProps {
  actions: MenuAction[];
  label?: string;
  icon?: ComponentType<{ size?: number }>;
  size?: number;
}

/** Things that are done now and then, behind one small button */
export default function ActionsMenu({ actions, label, icon: Sign = Ellipsis, size = label ? 16 : 18 }: ActionsMenuProps) {
  const { t } = useStudio();
  const [place, setPlace] = useState<CSSProperties | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Where somebody was, such as in the text below a toolbar */
  const before = useRef<HTMLElement>(null);
  const name = label ?? t('moreActions');

  // It hangs below its button on the screen, so that nothing around it cuts it off
  useEffect(() => {
    if (!place) return;
    const close = (event: Event) => {
      // On a low screen, the menu itself scrolls
      if (event.target !== menu.current) setPlace(null);
    };
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [place]);

  const open = () => {
    const { left, right, bottom } = button.current!.getBoundingClientRect();
    const isLeft = left + 250 < window.innerWidth;
    before.current = document.activeElement === document.body ? button.current : (document.activeElement as HTMLElement);
    setPlace({ top: bottom + 3, maxHeight: `calc(100dvh - ${bottom + 12}px)`, ...(isLeft ? { left } : { right: window.innerWidth - right }) });
  };

  const leave = () => {
    setPlace(null);
    before.current!.focus({ preventScroll: true });
  };

  const move = (event: KeyboardEvent) => {
    if (event.key === 'Escape') leave();
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...menu.current!.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    items.at((items.indexOf(document.activeElement as HTMLElement) + step) % items.length)?.focus();
  };

  return (
    <div className="menu" onKeyDown={place ? move : undefined} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setPlace(null)}>
      <button type="button" ref={button} className="quiet square" aria-haspopup="menu" aria-expanded={place !== null} aria-label={name} title={name} onClick={() => (place ? setPlace(null) : open())}><Sign size={size} /></button>
      {place && (
        <div ref={menu} role="menu" tabIndex={-1} style={place}>
          {actions.map(({ name: action, icon: Icon, isChosen, lang, run }, index) => (
            <button
              type="button"
              role={isChosen === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={isChosen}
              lang={lang}
              key={action}
              autoFocus={isChosen ?? index === 0}
              onClick={() => {
                leave();
                run();
              }}
            >
              {Icon && <Icon size={16} />}{action}{isChosen && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
