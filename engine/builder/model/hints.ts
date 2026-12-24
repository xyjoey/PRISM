import { readPapers } from './papers.ts';
import { CONFIG, listOf, pagesOf, tableOf, textOf, type Language } from './site.ts';
import { withFile, type ProjectFiles } from './project.ts';
import { hasFile, readTable, setValue } from './toml.ts';

/** An invisible sign at the start of hints. The preview shows such texts in grey. */
export const HINT_MARK = '\u2060';
export const HINT_PHOTO = '/prism-hint-photo.svg';

const texts = {
  en: { bio: 'A few sentences about you and your research will be here.', name: 'Your name', paper: 'Your papers will be here' },
  zh: { bio: '这里会显示你的自我介绍和研究方向。', name: '你的名字', paper: '这里会显示你的论文' },
};

/** The files with grey hints where a new site is still empty. Only the preview sees them. */
export function withHints(files: ProjectFiles, languages: Language[]): Record<string, string> {
  let next = files;
  const config = tableOf(readTable(files, CONFIG));
  const author = tableOf(config.author);

  try {
    if (!textOf(author.avatar)) next = setValue(next, CONFIG, ['author', 'avatar'], HINT_PHOTO);
    for (const { code, folder } of languages) {
      const words = code === 'zh' ? texts.zh : texts.en;
      if (folder === 'content' && !textOf(author.name)) next = setValue(next, CONFIG, ['author', 'name'], HINT_MARK + words.name);
      const about = hasFile(files, `${folder}/about.toml`) ? `${folder}/about.toml` : 'content/about.toml';
      const [first] = listOf(readTable(files, about)?.sections).filter(({ type }) => type === 'markdown');
      const source = textOf(first?.source);
      const file = [`${folder}/${source}`, `content/${source}`].find((path) => hasFile(files, path));
      if (file && !files.texts[file].trim()) next = { ...next, texts: { ...next.texts, [file]: HINT_MARK + words.bio } };
    }

    // Papers have no languages of their own, so their hint is in the first one
    const { code, folder } = languages[0];
    const paper = (code === 'zh' ? texts.zh : texts.en).paper;
    for (const { source } of pagesOf(files, languages[0]).filter(({ type }) => type === 'publication').map(({ name }) => tableOf(readTable(files, `${folder}/${name}.toml`)))) {
      const file = `${folder}/${textOf(source) || 'publications.bib'}`;
      if (hasFile(files, file) && readPapers(files.texts[file]).length === 0) next = withFile(next, file, `@misc{hint, title = {${HINT_MARK}${paper}}, selected = {true}}`);
    }
  } catch {
    // A file that cannot be edited is shown as it is
  }
  return next.texts;
}
