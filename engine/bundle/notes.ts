// What the user is told when a website is opened or packed.
export type Locale = 'en' | 'zh';

const texts = {
  // What was found
  'site': {
    en: 'This is a website made by PRISM {version}. Its pages are made again from the content that comes with it.',
    zh: '这是 PRISM {version} 生成的网站。页面会用里面带的内容重新生成。',
  },
  'project': {
    en: 'This is a PRISM project with your content.',
    zh: '这是一份 PRISM 工程，里面是你的内容。',
  },
  'repository': {
    en: 'This is a copy of a PRISM 2 repository. Only your content is used: the folders content, public and custom.',
    zh: '这是一份 PRISM 2 仓库。只会读取你的内容，也就是 content、public 和 custom 文件夹。',
  },
  'old-repository': {
    en: 'This is a copy of a PRISM 1 repository. Your content is used. Changes that were made in the code, such as colours or own components, are not taken over.',
    zh: '这是一份 PRISM 1 仓库。会读取你的内容，但代码里的改动（比如颜色、自己写的组件）不会带过来。',
  },

  // Why nothing can be opened
  'not-zip': {
    en: 'This file is not a zip file that can be read. If it is a .rar, .7z or .tar.gz file, unpack it first and choose the folder.',
    zh: '读不了这个文件，它不是有效的 zip。如果是 .rar、.7z 或 .tar.gz，请先解压，再选择解压出来的文件夹。',
  },
  'empty': {
    en: 'There are no files in here.',
    zh: '里面没有文件。',
  },
  'damaged': {
    en: 'This zip file is damaged at “{file}”. Download or copy it once more and try again.',
    zh: '这个 zip 文件坏了，出错的地方是“{file}”。请重新下载或复制一份再试。',
  },
  'encrypted': {
    en: 'This zip file is protected with a password. Make one without a password and try again.',
    zh: '这个 zip 文件有密码。请重新压缩一份不带密码的再试。',
  },
  'compression': {
    en: '“{file}” is packed in a way that cannot be read here. Unpack the file and zip it again with your computer’s own zip function.',
    zh: '“{file}”的压缩方式这里读不了。请先解压，再用电脑自带的压缩功能重新压成 zip。',
  },
  'too-large': {
    en: 'This is too much to open: at most {files} files and {size} MB.',
    zh: '内容太多，打不开：最多 {files} 个文件、{size} MB。',
  },
  'bomb': {
    en: 'This zip file unpacks to far more data than a website has, so it was not opened.',
    zh: '这个 zip 解压后的大小远远超过正常的网站，所以没有打开。',
  },
  'newer': {
    en: 'This was made with a newer PRISM ({version}). Reload the Builder, or update PRISM, and try again.',
    zh: '这是用更新的 PRISM（{version}）做的。请刷新 Builder 或升级 PRISM 后再试。',
  },
  'old-site': {
    en: 'This is a finished PRISM 1 website, which does not contain the content it was made from. Open a zip of its repository instead: on GitHub, choose Code > Download ZIP.',
    zh: '这是 PRISM 1 生成好的网站，里面没有原始内容。请改用仓库的 zip：在 GitHub 上点 Code > Download ZIP。',
  },
  'no-source': {
    en: 'These are pages made by PRISM, but the content they were made from (prism/source.zip) is missing or damaged. Open the zip that you downloaded from the Builder instead.',
    zh: '这些是 PRISM 生成的页面，但原始内容（prism/source.zip）缺失或损坏。请改用当时从 Builder 下载的 zip。',
  },
  'other-website': {
    en: 'This is a website, but it was not made by PRISM.',
    zh: '这是一个网站，但不是用 PRISM 做的。',
  },
  'unknown': {
    en: 'There is no PRISM website in here. Choose the zip that you downloaded from the Builder, or a zip of your PRISM repository.',
    zh: '里面没有找到 PRISM 网站。请选择从 Builder 下载的 zip，或 PRISM 仓库的 zip。',
  },

  // Worth knowing after a website was opened
  'also-found': {
    en: 'There is more than one PRISM website in here. The one in “{used}” was opened, and not the one in {files}.',
    zh: '里面有不止一个 PRISM 网站。打开的是“{used}”里的，没有打开的是：{files}。',
  },
  'project-beside': {
    en: 'There is also a PRISM project next to this website. The website was opened, and these were left out: {files}.',
    zh: '这个网站旁边还有一份 PRISM 工程。打开的是网站，没有读取这些：{files}。',
  },
  'unsafe-names': {
    en: 'These files were left out, because their names lead out of the website: {files}.',
    zh: '这些文件的名字指向网站外面，没有读取：{files}。',
  },
  'links': {
    en: 'These are links to other files and not files, so they were left out: {files}.',
    zh: '这些是指向别处的链接，不是文件，没有读取：{files}。',
  },
  'duplicates': {
    en: 'These files were in there twice. The last one of each was used: {files}.',
    zh: '这些文件重复出现，用的是最后一份：{files}。',
  },
  'converted': {
    en: 'These files were not saved as UTF-8 and were converted. Please check the text: {files}.',
    zh: '这些文件不是 UTF-8 编码，已经转换。请检查文字是否正确：{files}。',
  },
  'own-code': {
    en: 'There is program code in here: {files}. PRISM runs it on your computer when you preview or build the website, so only do that if you trust the person who wrote it.',
    zh: '里面有程序代码：{files}。你在自己电脑上预览或生成网站时，PRISM 会运行它，所以请先确认你信任写它的人。',
  },
  'drafts-missing': {
    en: 'When this website was made, it had drafts ({count}). They are not in it, only in the project file that was saved at that time.',
    zh: '生成这个网站时还有草稿（{count} 篇）。草稿不在网站里，只在当时保存的工程文件里。',
  },
  'files-missing': {
    en: 'These files belong to the website but are not in here: {files}. Add them again, or open the zip of the whole website.',
    zh: '这些文件属于网站，但这里没有：{files}。请重新添加，或改用整个网站的 zip。',
  },
  'files-changed': {
    en: 'These files were replaced after the website was made. The new ones are used: {files}.',
    zh: '这些文件在网站生成之后被换过，用的是新的：{files}。',
  },
  'files-added': {
    en: 'These files were added after the website was made. They are kept: {files}.',
    zh: '这些文件是网站生成之后加进来的，已经保留：{files}。',
  },
  'pages-edited': {
    en: 'These pages were edited by hand: {files}. Pages are made again from the content, so make the same changes there.',
    zh: '这些页面被手动改过：{files}。页面会用内容重新生成，所以请在内容里再改一次。',
  },

  // Why nothing can be packed
  'broken-content': {
    en: 'The pages could not be made, because something in the content is wrong. Correct the problems that PRISM found in the content, and try again. ({reason})',
    zh: '内容里有错误，生成不了页面。请先改正检查出来的问题，再试一次。（{reason}）',
  },
  'engine-missing': {
    en: 'A part of the Builder could not be loaded. Check your internet connection. If that does not help, reload the page, because there may be a new version.',
    zh: 'Builder 有一部分没有加载成功。请检查网络；如果还不行，可能是 Builder 更新了，请刷新页面。',
  },
  'page-address': {
    en: 'The page address “{file}” leads out of the website. Change it in the menu.',
    zh: '页面地址“{file}”指向网站外面，请在菜单里改掉。',
  },
  'page-is-file': {
    en: 'A file has the same name as the page “{file}”. Rename the file or the page.',
    zh: '有文件和页面“{file}”重名，请给文件或页面改个名字。',
  },

  // Worth knowing before a website is published
  'file-is-page': {
    en: 'PRISM makes files with the same names, so yours are not on the website: {files}.',
    zh: 'PRISM 会生成同名的文件，所以你的这些文件不会出现在网站上：{files}。',
  },
  'public-source': {
    en: 'Anyone can download the content of this website together with it, including comments in your files and pages that are switched off. PRISM needs the content there to open the website again.',
    zh: '网站里带有原始内容，以后才能重新打开修改。任何人都能下载它，包括文件里的注释和没有显示的页面。',
  },
  'sections-left-out': {
    en: 'Sections with these components of your own are not on the website: {files}. Only PRISM on your computer can draw them, with “npm run build”. They stay in your content.',
    zh: '用到这些自己写的组件的区块不会出现在网站上：{files}。只有你电脑上的 PRISM 能显示它们，请在那里运行“npm run build”。它们会保留在你的内容里。',
  },
  'unused-files': {
    en: 'No page shows these files, but anyone can download them with the content: {files}. If they are private, take them out before you publish the website.',
    zh: '没有页面用到这些文件，但它们会随原始内容一起公开：{files}。如果不想让别人看到，请在发布前移走。',
  },
  'drafts': {
    en: 'Drafts are not in the website ({count}). Save the project as well, so that you do not lose them.',
    zh: '草稿不会放进网站（{count} 篇）。请另外保存一份工程，以免丢失。',
  },
  'windows-names': {
    en: 'Windows cannot store files with these names, so rename them: {files}.',
    zh: 'Windows 不能保存这样的文件名，请改名：{files}。',
  },
  'same-names': {
    en: 'These names differ only in upper and lower case. Windows and macOS keep only one of them, so rename the others: {files}.',
    zh: '这些名字只有大小写不同，在 Windows 和 macOS 上只会留下一个，请改名：{files}。',
  },
  'hidden-names': {
    en: 'GitHub Pages can leave out files and folders that start with “_”, so rename them: {files}.',
    zh: 'GitHub Pages 可能会忽略以“_”开头的文件和文件夹，请改名：{files}。',
  },
  'large-files': {
    en: 'The upload page of GitHub takes files up to 25 MB only. Make these smaller, put them elsewhere and link to them, or upload them with GitHub Desktop: {files}.',
    zh: 'GitHub 网页上传的单个文件不能超过 25 MB。请把这些文件压小，或放到别处再加链接，或用 GitHub Desktop 上传：{files}。',
  },
  'huge-files': {
    en: 'GitHub does not store files over 100 MB. Make these smaller, or put them elsewhere and link to them: {files}.',
    zh: 'GitHub 不保存超过 100 MB 的文件。请把这些文件压小，或放到别处再加链接：{files}。',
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
