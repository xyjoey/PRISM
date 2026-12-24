import { useEffect, useRef } from 'react';

const hidden =
  'position:absolute;border:0;height:1px;margin:-1px;padding:0;width:1px;clip:rect(0 0 0 0);overflow:hidden;white-space:nowrap;word-wrap:normal';

/** Adds a text to the page that nobody sees, and that screen readers read out whenever it changes. */
function createAnnouncer(): HTMLElement {
  const host = document.createElement('prism-route-announcer');
  host.style.cssText = 'position:absolute';
  // In a shadow root, the styles of the site do not reach it
  host.attachShadow({ mode: 'open' }).innerHTML = `<div role="alert" aria-live="assertive" style="${hidden}"></div>`;
  document.body.append(host);

  return host.shadowRoot!.firstElementChild as HTMLElement;
}

/** Tells people who use a screen reader the title of each page that opens without a reload. */
export function useAnnouncer(page: unknown) {
  const announcer = useRef<HTMLElement>(null);
  const lastTitle = useRef<string>(null);

  useEffect(() => {
    announcer.current ??= createAnnouncer();
    const title = document.title || document.querySelector('h1')?.innerText || '';
    // Screen readers read the first title by themselves
    if (lastTitle.current !== null && title !== lastTitle.current) announcer.current.textContent = title;
    lastTitle.current = title;
  }, [page]);
}
