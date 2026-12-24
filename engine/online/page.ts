// Opens, shows and packs a website, as long as there is no Builder in engine/builder/.
import { BundleError, describeNote, type Note } from '../bundle/index.ts';
import { listZip } from '../bundle/unzip.ts';
import type { PageMessage } from './frame.ts';
import { downloadProject, downloadUpdate, downloadWebsite, openZip, packWebsite, type OpenedFiles } from './transfer.ts';

const locale = navigator.language.startsWith('zh') ? 'zh' : 'en';
const texts = {
  en: {
    title: 'Open a PRISM website',
    drop: 'Choose the zip of a PRISM website, project or repository. It stays on this computer.',
    busy: 'One moment…',
    site: 'Download the website',
    project: 'Download the project',
    update: 'Download what changed',
    failed: 'Something went wrong. Please reload the page and try again.',
  },
  zh: {
    title: '打开 PRISM 网站',
    drop: '选择 PRISM 网站、工程或仓库的 zip。文件不会离开这台电脑。',
    busy: '请稍等……',
    site: '下载整个网站',
    project: '下载工程',
    update: '下载更新包',
    failed: '出错了，请刷新页面再试。',
  },
}[locale];

const page = document.getElementById('page')!;
const status = document.createElement('section');
const actions = document.createElement('div');
const list = document.createElement('div');
const frame = document.createElement('iframe');

function button(text: string, onClick: () => void): HTMLButtonElement {
  const element = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
  element.addEventListener('click', onClick);
  return element;
}

const say = (...lines: string[]) => status.replaceChildren(...lines.map((line) => Object.assign(document.createElement('p'), { textContent: line })));
const describe = (notes: Note[]) => notes.map((note) => describeNote(note, locale));

const explain = (error: unknown) => {
  if (!(error instanceof BundleError)) console.error(error);
  return error instanceof BundleError ? describeNote(error.note, locale) : texts.failed;
};

async function show({ files: project, online, notes }: OpenedFiles) {
  // Saving the project works also when no pages can be made from it
  const saveProject = button(texts.project, () => void downloadProject(project, online));
  actions.replaceChildren(saveProject);
  say(...describe(notes), texts.busy);

  const { zip, notes: more } = await packWebsite(project).catch((error) => {
    say(...describe(notes), explain(error));
    return { zip: undefined, notes: [] };
  });
  if (!zip) return;
  say(...describe([...notes, ...more]));
  actions.replaceChildren(
    button(texts.site, () => void downloadWebsite(project)),
    saveProject,
    ...(online?.site ? [button(texts.update, () => void downloadUpdate(project, online))] : []),
  );

  const site = Object.fromEntries(listZip(zip).map((file) => [file.path, file]));
  const files = Object.fromEntries(Object.entries(project.assets).filter(([path]) => path.startsWith('public/')).map(([path, { blob }]) => [path.slice('public'.length), blob!]));
  const pages = Object.keys(site).filter((path) => path.endsWith('.html') && !path.startsWith('404'));
  let shown = '';
  const open = (path: string) => {
    shown = path;
    // Loads the frame anew, and once it is ready it gets the page
    frame.src = new URL('frame.html', document.baseURI).href;
  };

  window.onmessage = ({ data, source }: MessageEvent<string>) => {
    if (source !== frame.contentWindow) return;
    if (data === 'ready') {
      frame.contentWindow!.postMessage({ html: new TextDecoder().decode(site[shown].read() as Uint8Array), path: shown, files } satisfies PageMessage, '*');
      return;
    }
    const { pathname } = new URL(data, `https://site.invalid/${shown}`);
    const path = `${decodeURIComponent(pathname).slice(1)}index.html`;
    if (pages.includes(path)) open(path);
  };
  list.replaceChildren(...pages.map((path) => button(`/${path.replace(/index\.html$/, '')}`, () => open(path))));
  frame.hidden = false;
  open('index.html');
}

async function read(file: File) {
  actions.replaceChildren();
  list.replaceChildren();
  frame.hidden = true;
  say(texts.busy);
  await openZip(file).then(show, (error) => say(explain(error)));
}

document.documentElement.lang = locale;
document.title = texts.title;
actions.className = 'buttons';
list.className = 'buttons';
frame.hidden = true;
frame.title = texts.title;
frame.setAttribute('sandbox', 'allow-scripts');

const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.zip' });
input.addEventListener('change', () => input.files?.[0] && void read(input.files[0]));
const drop = Object.assign(document.createElement('label'), { className: 'drop', textContent: texts.drop });
drop.append(input);
page.append(Object.assign(document.createElement('h1'), { textContent: texts.title }), drop, status, actions, list, frame);
