import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addressWith, everything, readChoice, type PaperChoice, type PaperFilter } from '@/lib/paperList';

/** What visitors chose above a list of papers. The address keeps it, so that they can share it and come back to it. */
export function usePaperChoice(filters: PaperFilter[], inAddress: boolean): [PaperChoice, (change: Partial<PaperChoice>) => void] {
  const [choice, setChoice] = useState(everything);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useLayoutEffect(() => {
    if (!inAddress) return;
    const readAddress = () => {
      clearTimeout(timer.current);
      setChoice(readChoice(window.location.search, filters));
    };

    if (window.location.search) readAddress();
    // Another click on the menu entry, or the way back to an earlier search
    window.addEventListener('prism:address', readAddress);
    return () => window.removeEventListener('prism:address', readAddress);
  }, [filters, inAddress]);

  // A page that is gone must not change the address of the next one
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (part: Partial<PaperChoice>) => {
    const next = { ...choice, ...part };
    setChoice(next);
    if (!inAddress) return;
    // Safari allows only some changes of the address in a short time
    clearTimeout(timer.current);
    timer.current = setTimeout(() => window.history.replaceState(window.history.state, '', addressWith(window.location.href, next)), 300);
  };

  return [choice, change];
}
