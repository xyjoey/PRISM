import { ArrowRight } from 'lucide-react';
import { readPapers } from '../model/papers.ts';
import { postsOf } from '../model/posts.ts';
import { blogFolder, CONFIG, HOME, listOf, pagesOf, tableOf, textOf } from '../model/site.ts';
import { hasFile, isEmpty, readTable, shownFile, shownTable } from '../model/toml.ts';
import { bibFileOf } from './PapersPanel.tsx';
import { useStudio } from './studio.ts';

/** What a new website still needs. Goes away when there is a text and a paper. */
export default function NextSteps() {
  const { files, language, t, show, goTo } = useStudio();
  const config = readTable(files, CONFIG);
  const bio = textOf(listOf(shownTable(files, language.folder, `${HOME}.toml`).sections).find(({ type }) => type === 'markdown')?.source);
  const shown = shownFile(files, language.folder, bio);
  const pages = pagesOf(files, language);
  const papers = pages.find(({ type }) => type === 'publication');
  const blog = pages.find(({ type }) => type === 'blog');

  const needsText = hasFile(files, shown) && isEmpty(files, shown);
  const needsPaper = papers !== undefined && readPapers(files.texts[bibFileOf(files, papers.name, language.folder)] ?? '').length === 0;
  if (!needsText && !needsPaper) return null;

  const socials = Object.entries(tableOf(config?.social)).filter(([name, value]) => name !== 'email' && textOf(value));
  const steps = [
    needsText && { word: 'stepBio' as const, go: () => goTo({ file: `${language.folder}/${bio}`, line: 0 }) },
    needsPaper && { word: 'stepPaper' as const, go: () => show({ kind: 'page', page: papers.name }) },
    blog && postsOf(files, blogFolder(files, blog.name), language).length === 0 && { word: 'firstPost' as const, go: () => show({ kind: 'page', page: blog.name }) },
    !textOf(tableOf(config?.author).avatar) && { word: 'stepPhoto' as const, go: () => goTo({ file: CONFIG, path: ['author', 'avatar'] }) },
    socials.length === 0 && { word: 'stepLinks' as const, go: () => goTo({ file: CONFIG, path: ['social', 'google_scholar'] }) },
  ].filter((step) => typeof step === 'object');

  return (
    <section className="steps">
      <h3>{t('nextSteps')}</h3>
      <ul>
        {steps.map(({ word, go }) => <li key={word}><button type="button" onClick={go}>{t(word)}<ArrowRight size={16} /></button></li>)}
      </ul>
    </section>
  );
}
