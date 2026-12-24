/** Stands for the address of the finished website. */
export const SITE = 'https://site.invalid/';

/** Shown as a missing picture, without asking any website for it. */
const NOTHING = 'data:,';

const addresses = new Map<string, string>();

function addressOf(url: string): string {
  if (!url.startsWith(SITE)) return url;
  const path = url.slice(SITE.length - 1).replace(/[?#].*$/, '');
  try {
    return addresses.get(decodeURIComponent(path)) ?? NOTHING;
  } catch {
    return NOTHING;
  }
}

// Pictures ask for their file as soon as they have an address, so it has to be right from the start
const setAttribute = Element.prototype.setAttribute;
Element.prototype.setAttribute = function (name, value) {
  if (['src', 'poster', 'data'].includes(name) && String(value).startsWith(SITE)) {
    setAttribute.call(this, 'data-site-address', value);
    return setAttribute.call(this, name, addressOf(String(value)));
  }
  return setAttribute.call(this, name, value);
};

// React sets this address once more to be told when the picture is there
Object.defineProperty(HTMLImageElement.prototype, 'src', {
  ...Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'),
  set(value) {
    this.setAttribute('src', value);
  },
});

/** For pictures inside of ready-made HTML, and for those on display when a file changes. */
function refresh(root: Element) {
  for (const element of root.querySelectorAll('[src], [data-site-address]')) {
    const own = element.getAttribute('data-site-address') ?? element.getAttribute('src')!;
    if (own.startsWith(SITE) && element.getAttribute('src') !== addressOf(own)) element.setAttribute('src', own);
  }
}

/** Styles of the user, with the files of the website where they belong. */
export const withFiles = (css: string) =>
  css.replace(/url\(\s*(['"]?)(?![a-z]+:|#|\/\/)([^'")]+)\1\s*\)/gi, (_, _quote, path: string) => `url("${addressOf(new URL(path, SITE).href)}")`);

export function setFiles(files: Record<string, string | Blob>) {
  for (const address of addresses.values()) if (address.startsWith('blob:')) URL.revokeObjectURL(address);
  addresses.clear();
  for (const [path, file] of Object.entries(files)) addresses.set(path, typeof file === 'string' ? file : URL.createObjectURL(file));
  refresh(document.documentElement);
}

let posts = '';

/** The search of a blog asks for this file of the finished website. */
export const setPosts = (text: string) => void (posts = text);

const { fetch } = window;
window.fetch = async (input, init) => (String(input).startsWith(SITE) ? new Response(posts) : fetch(input, init));

new MutationObserver((changes) => {
  for (const { addedNodes } of changes) for (const node of addedNodes) if (node instanceof Element) refresh(node.parentElement ?? node);
}).observe(document, { childList: true, subtree: true });
