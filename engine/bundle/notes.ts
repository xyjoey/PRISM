// What the user is told when a website is opened or packed.
export type Locale = 'en' | 'zh';

const texts = {
  // What was found
  'site': {
    en: 'This is a website made by PRISM {version}. Its pages are made again from the content that comes with it.',
    zh: '由 PRISM {version} 生成的网站，页面将根据其中的内容重新生成。',
  },
  'project': {
    en: 'This is a PRISM project with your content.',
    zh: 'PRISM 网站副本，包含全部内容。',
  },
  'repository': {
    en: 'This is a copy of a PRISM 2 repository. Only your content is used: the folders content, public and custom.',
    zh: 'PRISM 2 仓库。仅读取 content、public 和 custom 文件夹中的内容。',
  },
  'old-repository': {
    en: 'This is a copy of a PRISM 1 repository. Your content is used. Changes that were made in the code, such as colours or own components, are not taken over.',
    zh: 'PRISM 1 仓库。内容会被读取，代码改动（例如颜色和自定义组件）不会迁移。',
  },

  // Why nothing can be opened
  'not-zip': {
    en: 'This file is not a zip file that can be read. If it is a .rar, .7z or .tar.gz file, unpack it first and make a .zip file of the folder.',
    zh: '文件无法读取，不是有效的 zip。如为 .rar、.7z 或 .tar.gz，请先解压，再将文件夹压缩为 .zip。',
  },
  'empty': {
    en: 'There are no files in here.',
    zh: '没有可读取的文件。',
  },
  'damaged': {
    en: 'This zip file is damaged at “{file}”. Download or copy it once more and try again.',
    zh: 'zip 文件已损坏，错误位置：“{file}”。请重新下载或复制后重试。',
  },
  'encrypted': {
    en: 'This zip file is protected with a password. Make one without a password and try again.',
    zh: 'zip 文件已加密，请重新压缩为不带密码的文件后重试。',
  },
  'compression': {
    en: '“{file}” is packed in a way that cannot be read here. Unpack the file and zip it again with your computer’s own zip function.',
    zh: '“{file}”的压缩方式不受支持。请先解压，再使用系统自带的压缩功能重新创建 zip。',
  },
  'too-large': {
    en: 'This is too much to open: at most {files} files and {size} MB.',
    zh: '内容超出限制：最多支持 {files} 个文件，共 {size} MB。',
  },
  'bomb': {
    en: 'This zip file unpacks to far more data than a website has, so it was not opened.',
    zh: 'zip 解压后的大小异常，未打开。',
  },
  'newer': {
    en: 'This was made with a newer PRISM ({version}). Reload the Builder, or update PRISM, and try again.',
    zh: '此文件由更高版本的 PRISM（{version}）创建。请刷新 PRISM Builder 或升级 PRISM 后重试。',
  },
  'old-site': {
    en: 'This is a finished PRISM 1 website, which does not contain the content it was made from. Open a zip of its repository instead: on GitHub, choose Code > Download ZIP.',
    zh: '由 PRISM 1 生成的网站，不包含原始内容。请使用仓库的 zip 文件：在 GitHub 上选择 Code > Download ZIP。',
  },
  'no-source': {
    en: 'These are pages made by PRISM, but the content they were made from (prism/source.zip) is missing or damaged. Open the zip that you downloaded from the Builder instead.',
    zh: '由 PRISM 生成的页面，但原始内容（prism/source.zip）缺失或损坏。请使用从 PRISM Builder 下载的 zip 文件。',
  },
  'other-website': {
    en: 'This is a website, but it was not made by PRISM.',
    zh: '此网站不是由 PRISM 创建。',
  },
  'unknown': {
    en: 'There is no PRISM website in here. Choose the zip that you downloaded from the Builder, or a zip of your PRISM repository.',
    zh: '未找到 PRISM 网站。请选择从 PRISM Builder 下载的 zip 文件，或 PRISM 仓库的 zip 文件。',
  },

  // Worth knowing after a website was opened
  'also-found': {
    en: 'There is more than one PRISM website in here. The one in “{used}” was opened, and not the one in {files}.',
    zh: '包含多个 PRISM 网站。已打开“{used}”，未打开：{files}。',
  },
  'project-beside': {
    en: 'There is also a PRISM project next to this website. The website was opened, and these were left out: {files}.',
    zh: '除网站外还包含一份 PRISM 网站副本。已打开网站，未读取：{files}。',
  },
  'unsafe-names': {
    en: 'These files were left out, because their names lead out of the website: {files}.',
    zh: '以下文件名指向网站外部，未读取：{files}。',
  },
  'links': {
    en: 'These are links to other files and not files, so they were left out: {files}.',
    zh: '以下项目为链接而非文件，未读取：{files}。',
  },
  'duplicates': {
    en: 'These files were in there twice. The last one of each was used: {files}.',
    zh: '以下文件重复，已使用最后一份：{files}。',
  },
  'converted': {
    en: 'These files were not saved as UTF-8 and were converted. Please check the text: {files}.',
    zh: '以下文件不是 UTF-8 编码，已自动转换，请检查文字是否正确：{files}。',
  },
  'own-code': {
    en: 'There is program code in here: {files}. PRISM runs it on your computer when you preview or build the website, so only do that if you trust the person who wrote it.',
    zh: '包含程序代码：{files}。在本机预览或生成网站时，PRISM 会运行这些代码，请先确认来源可信。',
  },
  'drafts-missing': {
    en: 'When this website was made, it had drafts ({count}). They are not in it, only in the project file that was saved at that time.',
    zh: '生成网站时有 {count} 篇草稿。草稿不包含在网站中，仅保存在当时的网站副本中。',
  },
  'files-missing': {
    en: 'These files belong to the website but are not in here: {files}. Add them again, or open the zip of the whole website.',
    zh: '以下文件属于网站但未找到：{files}。请重新添加，或使用完整网站的 zip 文件。',
  },
  'files-changed': {
    en: 'These files were replaced after the website was made. The new ones are used: {files}.',
    zh: '以下文件在网站生成后被替换，已使用新文件：{files}。',
  },
  'files-added': {
    en: 'These files were added after the website was made. They are kept: {files}.',
    zh: '以下文件在网站生成后添加，已保留：{files}。',
  },
  'pages-edited': {
    en: 'These pages were edited by hand: {files}. Pages are made again from the content, so make the same changes there.',
    zh: '以下页面曾被手动修改：{files}。页面将根据内容重新生成，请在内容中重新修改。',
  },

  // Why nothing can be packed
  'broken-content': {
    en: 'The pages could not be made, because something in the content is wrong. Correct the problems that PRISM found in the content, and try again. ({reason})',
    zh: '内容存在错误，无法生成页面。请先修正检查结果中的问题，然后重试。（{reason}）',
  },
  'engine-missing': {
    en: 'A part of the Builder could not be loaded. Check your internet connection. If that does not help, reload the page, because there may be a new version.',
    zh: 'PRISM Builder 部分内容加载失败。请检查网络；如问题仍然存在，请刷新页面以加载新版本。',
  },
  'page-address': {
    en: 'The page address “{file}” leads out of the website. Change it in the menu.',
    zh: '页面网址“{file}”指向网站外部，请在菜单中修改。',
  },
  'page-is-file': {
    en: 'A file has the same name as the page “{file}”. Rename the file or the page.',
    zh: '文件与页面“{file}”重名，请重命名其中一个。',
  },

  // Worth knowing before a website is published
  'file-is-page': {
    en: 'PRISM makes files with the same names, so yours are not on the website: {files}.',
    zh: '以下文件与 PRISM 生成的文件同名，不会出现在网站上：{files}。',
  },
  'public-source': {
    en: 'Anyone can download the content of this website together with it, including comments in your files and pages that are switched off. PRISM needs the content there to open the website again.',
    zh: '网站包含原始内容，以便日后重新打开和编辑。任何人均可下载，包括文件中的注释和未显示的页面。',
  },
  'sections-left-out': {
    en: 'Sections with these components of your own are not on the website: {files}. Only PRISM on your computer can draw them, with “npm run build”. They stay in your content.',
    zh: '使用以下自定义组件的区块不会出现在网站上：{files}。自定义组件仅在本机的 PRISM 中显示，请在本机运行“npm run build”。区块会保留在内容中。',
  },
  'unused-files': {
    en: 'No page shows these files, but anyone can download them with the content: {files}. If they are private, take them out before you publish the website.',
    zh: '以下文件未被任何页面使用，但会随原始内容公开：{files}。如不希望公开，请在发布前移除。',
  },
  'drafts': {
    en: 'Drafts are not in the website ({count}). Choose “Save a copy” as well, so that you do not lose them.',
    zh: '{count} 篇草稿不包含在网站中，请同时点击“保存副本”，以免丢失。',
  },
  'windows-names': {
    en: 'Windows cannot store files with these names, so rename them: {files}.',
    zh: '以下文件名不受 Windows 支持，请重命名：{files}。',
  },
  'same-names': {
    en: 'These names differ only in upper and lower case. Windows and macOS keep only one of them, so rename the others: {files}.',
    zh: '以下名称仅大小写不同，在 Windows 和 macOS 上只能保留一个，请重命名：{files}。',
  },
  'hidden-names': {
    en: 'GitHub Pages can leave out files and folders that start with “_”, so rename them: {files}.',
    zh: 'GitHub Pages 可能忽略以“_”开头的文件和文件夹，请重命名：{files}。',
  },
  'large-files': {
    en: 'The upload page of GitHub takes files up to 25 MB only. Make these smaller, put them elsewhere and link to them, or upload them with GitHub Desktop: {files}.',
    zh: 'GitHub 网页上传的单个文件上限为 25 MB。请压缩以下文件、存放在其他位置并添加链接，或使用 GitHub Desktop 上传：{files}。',
  },
  'huge-files': {
    en: 'GitHub does not store files over 100 MB. Make these smaller, or put them elsewhere and link to them: {files}.',
    zh: 'GitHub 不支持超过 100 MB 的文件。请压缩以下文件，或存放在其他位置并添加链接：{files}。',
  },
} as const satisfies Record<string, Record<Locale, string>>;

export type NoteCode = keyof typeof texts;

export interface Note {
  code: NoteCode;
  /** Values for the text, such as a version or a number */
  params?: Record<string, string | number>;
  /** The files that it is about */
  files?: string[];
}

const SHOWN_FILES = 5;

function listNames(files: string[], locale: Locale): string {
  const more = files.length - SHOWN_FILES;
  const names = files.slice(0, SHOWN_FILES).join(locale === 'zh' ? '、' : ', ');
  if (more <= 0) return names;
  return locale === 'zh' ? `${names} 等 ${files.length} 个` : `${names} and ${more} more`;
}

export function describeNote({ code, params = {}, files }: Note, locale: Locale): string {
  const values: Record<string, string | number> = { ...params, ...(files && { files: listNames(files, locale) }) };

  return texts[code][locale].replace(/\{(\w+)\}/g, (placeholder, name: string) => String(values[name] ?? placeholder));
}

/** Notes about files, without the ones that are about none. */
export const notesAbout = (lists: Partial<Record<NoteCode, string[]>>): Note[] =>
  Object.entries(lists).filter(([, files]) => files.length > 0).map(([code, files]) => ({ code: code as NoteCode, files }));

/** Nothing can be opened or packed. Show `describeNote(error.note, locale)`. */
export class BundleError extends Error {
  override name = 'BundleError';
  note: Note;

  constructor(code: NoteCode, params?: Note['params'], options?: ErrorOptions) {
    super(describeNote({ code, params }, 'en'), options);
    this.note = { code, params };
  }
}
