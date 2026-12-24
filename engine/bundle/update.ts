import { SOURCE, type Manifest } from './manifest.ts';
import { describeNote, type Locale, type Note } from './notes.ts';
import type { Site } from './site.ts';
import { writeZip } from './zip.ts';

export interface Update {
  /** The files to upload, in one folder for each upload, and the guide */
  zip: Uint8Array;
  /** Paths of the files to upload. GitHub takes 100 at a time. */
  parts: string[][];
  /** Files of the last version to delete. Whole folders end with "/". */
  remove: string[];
  /** What to do, step by step */
  guide: Record<Locale, string>;
}

const FILES_PER_UPLOAD = 100;
const GUIDE = 'HOW-TO-UPDATE.txt';

/** Visitors who come between two uploads need the scripts before the pages. The source is last, because it stands for the whole website. */
const uploadOrder = (path: string) => (path === SOURCE ? 3 : path.startsWith('prism/') ? 0 : path.endsWith('.html') ? 2 : 1);

/** Names a folder instead of its files when the new website does not have it. */
function listRemoved(old: string[], current: string[]): string[] {
  const removed = old.filter((path) => !current.includes(path)).map((path) => {
    const folders = path.split('/').slice(0, -1).map((_, index, parts) => `${parts.slice(0, index + 1).join('/')}/`);
    return folders.find((folder) => !current.some((file) => file.startsWith(folder))) ?? path;
  });
  return [...new Set(removed)].sort();
}

/** openBundle() knows these names. */
const folderName = (index: number, count: number) => (count > 1 ? `upload-${index + 1}` : 'upload');

function writeGuide(locale: Locale, parts: string[][], remove: string[], notes: Note[]): string {
  const zh = locale === 'zh';
  const first = folderName(0, parts.length);
  const others = parts.slice(1).map((_, index) => folderName(index + 1, parts.length));
  const steps = zh
    ? [
        '解压此 zip 文件。',
        '在 github.com 打开仓库，选择 Add file > Upload files。',
        `打开解压后的 ${first} 文件夹，将其中的全部内容拖入网页（不要拖动 ${first} 文件夹本身）。`,
        '上传完成后，点击 Commit changes。',
        ...(others.length > 0 ? [`GitHub 每次最多接收 100 个文件，请依次对 ${others.join('、')} 重复以上步骤。`] : []),
        ...(remove.length > 0 ? ['删除下方列出的旧文件：在 GitHub 上打开文件，选择右上角的 ... > Delete。自行添加且仍需使用的文件无需删除。'] : []),
        '几分钟后，网站更新完成。',
      ]
    : [
        'Unpack this zip file.',
        'Open your repository on github.com and choose Add file > Upload files.',
        `Open the folder ${first} of the unpacked zip, select everything in it, and drag it onto the page. Do not drag the folder ${first} itself.`,
        'Wait until all files are there, then choose Commit changes.',
        ...(others.length > 0 ? [`GitHub takes 100 files at a time, so do the same with ${others.join(', ')}, in this order.`] : []),
        ...(remove.length > 0 ? ['Delete the old files that are listed below: open each one on GitHub, then choose ... > Delete at the top right. Keep those that you put there yourself and still need.'] : []),
        'The website follows within a few minutes.',
      ];

  return [
    zh ? '在 GitHub 上更新网站' : 'How to update your website on GitHub',
    '',
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    ...(remove.length > 0 ? ['', zh ? '要删除的旧文件：' : 'Old files to delete:', ...remove.map((path) => `   ${path}`)] : []),
    ...notes.flatMap((note) => ['', `${zh ? '注意：' : 'Please note: '}${describeNote(note, locale)}`]),
    '',
    zh
      ? '使用 Cloudflare Pages 时无需此更新包，直接上传完整网站的 zip 文件。'
      : 'With Cloudflare Pages you do not need this. Upload the zip of the whole website there.',
    '',
  ].join('\n');
}

/** GitHub puts the own domain of a website into this file. Without it, the domain stops working. */
const DOMAIN = 'CNAME';

/** What is different from the website that is online. Without its manifest, everything is new, as for the first upload. */
export function packUpdate(published: Manifest | undefined, { files, manifest, notes }: Pick<Site, 'files' | 'manifest' | 'notes'>): Update {
  const old = published?.site ?? {};
  const paths = Object.keys(files);
  const changed = paths
    .filter((path) => path === SOURCE || old[path] !== manifest.site![path])
    .sort((a, b) => uploadOrder(a) - uploadOrder(b) || (a < b ? -1 : 1));
  const parts = Array.from({ length: Math.ceil(changed.length / FILES_PER_UPLOAD) }, (_, index) =>
    changed.slice(index * FILES_PER_UPLOAD, (index + 1) * FILES_PER_UPLOAD));
  const remove = listRemoved(Object.keys(old).filter((path) => path !== DOMAIN), paths);

  const tooLarge = notes.flatMap((note) => {
    const isAboutSize = note.code === 'large-files' || note.code === 'huge-files';
    const about = note.files?.filter((path) => changed.includes(path)) ?? [];
    return isAboutSize && about.length > 0 ? [{ ...note, files: about }] : [];
  });
  const guide = { en: writeGuide('en', parts, remove, tooLarge), zh: writeGuide('zh', parts, remove, tooLarge) };

  const content = Object.fromEntries(parts.flatMap((part, index) => part.map((path) => [`${folderName(index, parts.length)}/${path}`, files[path]])));
  return { zip: writeZip({ ...content, [GUIDE]: new TextEncoder().encode(`${guide.en}\n\n${guide.zh}`) }), parts, remove, guide };
}
