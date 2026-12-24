import { ArrowRight } from 'lucide-react';
import { readPapers } from '../model/papers.ts';
import { postsOf } from '../model/posts.ts';
import { blogFolder, CONFIG, HOME, listOf, pagesOf, tableOf, textOf } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import { bibFileOf } from './PapersPanel.tsx';
import { useStudio } from './studio.ts';

/** What a new website still needs. Goes away when there is a text and a paper. */
export default function NextSteps() {
  const { files, language, t, show, goTo } = useStudio();
  const config = readTable(files, CONFIG);
  const home = readTable(files, `${language.folder}/${HOME}.toml`) ?? readTable(files, `content/${HOME}.toml`);
  const bio = [language.folder, 'content']
    .map((folder) => `${folder}/${textOf(listOf(home?.sections).find(({ type }) => type === 'markdown')?.source)}`)
    .find((file) => hasFile(files, file));
  const pages = pagesOf(files, language);
  const papers = pages.find(({ type }) => type === 'publication');
  const blog = pages.find(({ type }) => type === 'blog');

  const needsText = bio !== undefined && !files.texts[bio].trim();
  const needsPaper = papers !== undefined && readPapers(files.texts[bibFileOf(files, papers.name, language.folder)] ?? '').length === 0;
  if (!needsText && !needsPaper) return null;

  const socials = Object.entries(tableOf(config?.social)).filter(([name, value]) => name !== 'email' && textOf(value));
  const steps = [
    needsText && { word: 'stepBio' as const, go: () => goTo({ file: bio, line: 0 }) },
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
