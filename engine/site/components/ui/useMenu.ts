import { useEffect, useRef } from 'react';

/** For a menu made of <details>, which opens without scripts, too. Closes it once something is chosen, on Escape, on the way back, and when visitors turn to something else. */
export function useMenu() {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    const close = () => {
      const element = menu.current;
      if (!element?.open) return;
      // The focus would be lost with the link that has it
      if (element.contains(document.activeElement)) element.querySelector('summary')!.focus({ preventScroll: true });
      element.open = false;
    };
    const closeOutside = ({ target }: Event) => {
      if (!menu.current?.contains(target as Node)) close();
    };

    document.addEventListener('pointerdown', closeOutside, { signal });
    document.addEventListener('focusin', closeOutside, { signal });
    document.addEventListener('click', ({ target }) => (target as Element).closest('a') && close(), { signal });
    document.addEventListener('keydown', ({ key }) => key === 'Escape' && close(), { signal });
    window.addEventListener('popstate', close, { signal });
    return () => listeners.abort();
  }, []);

  return menu;
}
