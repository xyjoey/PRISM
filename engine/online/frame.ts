// Shows one page of a website. The browser keeps this frame apart from the page around it, because the website can contain any code.
export interface PageMessage {
  html: string;
  /** Such as "publications/index.html" */
  path: string;
  /** Files in public/ by address, such as "/photo.jpg" */
  files: Record<string, Blob>;
}

// Without a storage of its own, the website would stop. This one is empty and forgets everything.
Object.defineProperty(window, 'localStorage', { value: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });

window.addEventListener('message', ({ data, source }: MessageEvent<PageMessage>) => {
  if (source !== window.parent) return;

  const base = new URL(`engine/${data.path}`, document.baseURI).href;
  let html = data.html.replace('<head>', `<head><base href="${base}">`);
  const root = '../'.repeat(data.path.split('/').length - 1) || './';
  for (const [address, file] of Object.entries(data.files)) {
    const url = JSON.stringify(URL.createObjectURL(file));
    // Once in the page, and once in its data
    for (const written of [address, root + address.slice(1)]) html = html.replaceAll(JSON.stringify(written), url);
  }
  document.open();
  document.write(html);
  document.close();
  document.addEventListener('click', openLink, true);
});

/** The page around the frame knows the other pages. */
function openLink(event: MouseEvent) {
  const link = (event.target as Element).closest('a');
  if (!link) return;

  event.preventDefault();
  event.stopPropagation();
  window.parent.postMessage(link.getAttribute('href'), '*');
}

window.parent.postMessage('ready', '*');
