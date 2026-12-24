import './styles.css';
// For the samples of the themes. Browsers load a font only when it is shown.
import '../site/styles/fonts.css';
import { createRoot } from 'react-dom/client';
import { browserStorage } from './model/browser-storage.ts';
import { serverStorage, type ServerStorage } from './model/server-storage.ts';
import { createSession, type Session } from './model/session.ts';
import { DisconnectedError, type Storage } from './model/storage.ts';
import Builder from './ui/Builder.tsx';
import Rescue from './ui/Rescue.tsx';
import { firstLocale, translator } from './ui/words.ts';

const KEY = 'prism-builder-key';

/** The key stays in this tab, so that it can be reloaded, and is not left in the address. */
function readKey(): string | null {
  const given = new URLSearchParams(window.location.hash.slice(1)).get('key');
  if (given) {
    sessionStorage.setItem(KEY, given);
    window.history.replaceState(null, '', window.location.pathname);
  }
  return sessionStorage.getItem(KEY);
}

/** The example website, which lies next to the online Builder */
async function fetchTemplate(): Promise<Record<string, string | Blob>> {
  const { texts, assets } = (await (await fetch('./template.json')).json()) as { texts: Record<string, string>; assets: string[] };
  const files = await Promise.all(assets.map(async (path) => [path, await (await fetch(`./template/${path}`)).blob()] as const));
  return { ...texts, ...Object.fromEntries(files) };
}

const root = createRoot(document.getElementById('builder')!);
const t = translator(firstLocale());
const say = (title: string, text = '') => root.render(<div className="message"><h1>{title}</h1><p>{text}</p></div>);

async function start() {
  const inFolder = document.querySelector<HTMLMetaElement>('meta[name="prism-storage"]')?.content === 'folder';
  const key = inFolder ? readKey() : null;
  // An address with another key does not load the page again by itself
  const onNewKey = (run: () => void) => window.addEventListener('hashchange', () => new URLSearchParams(window.location.hash.slice(1)).has('key') && run());
  if (!key) onNewKey(() => window.location.reload());
  if (inFolder && !key) return say(t('noKeyTitle'), t('noKeyText'));

  say(t('loading'));
  const folder = key ? serverStorage(key) : undefined;
  const storage: Storage = folder ?? browserStorage(fetchTemplate, () => say(t('otherTabTitle'), t('otherTabText')));
  try {
    const session = createSession(storage, await storage.open());
    if (folder) onNewKey(() => void goOn(folder, session));
    root.render(<Rescue session={session}><Builder session={session} inBrowser={storage.inBrowser} /></Rescue>);
  } catch (error) {
    if (error instanceof DisconnectedError) return say(t('noKeyTitle'), t('noKeyText'));
    say(t('openFailedTitle'), t('openFailedText'));
    throw error;
  }
}

/** The server was started anew, and its new address was opened in this tab: saves what is open, and loads the page again. */
async function goOn(storage: ServerStorage, session: Session) {
  const key = readKey();
  if (!key) return;
  storage.setKey(key);
  await session.refresh().catch(() => {});
  await session.save();
  if (!session.hasUnsaved()) window.location.reload();
}

void start();
