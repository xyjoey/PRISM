// Says where something is used, in the words of the website and not in names of files.
import { plain, readPapers } from '../model/papers.ts';
import { postsOf } from '../model/posts.ts';
import type { ProjectFiles } from '../model/project.ts';
import { blogFolder, HOME, languagesOf, listOf, pageAt, pagesOf, sourcesOf, textOf } from '../model/site.ts';
import type { Place } from '../model/places.ts';
import { readTable, valueAt } from '../model/toml.ts';
import { useStudio } from './studio.ts';
import type { Translate } from './words.ts';

interface Described {
  title: string;
  detail: string;
}

export function describePlace(files: ProjectFiles, place: Place, t: Translate): Described {
  const { file, path = [], paper } = place;
  const languages = languagesOf(files);
  const language = languages.find(({ folder }) => file.startsWith(`${folder}/`)) ?? languages[0];
  const name = file.slice(file.indexOf('/') + 1);
  const pages = pagesOf(files, language);
  const inLanguage = (detail: string) => [detail, languages.length > 1 && !file.endsWith('.bib') && language.name].filter(Boolean).join(', ');

  if (paper !== undefined) return { title: plain(readPapers(files.texts[file])[paper]?.fields.title) || t('untitled'), detail: t('foundPaper') };
  if (name === 'config.toml') {
    const [part, index] = path;
    if (part === 'navigation') return { title: pages[pageAt(files, file, Number(index))?.index ?? -1]?.title ?? '', detail: inLanguage(t('menuName')) };
    return { title: t(['author', 'social', 'links'].includes(String(part)) ? 'profile' : part === 'theme' ? 'look' : 'settings'), detail: languages.length > 1 ? language.name : '' };
  }
  if (name === 'collaborators.toml') return { title: t('coauthors'), detail: textOf(valueAt(readTable(files, file), [...path.slice(0, 2), 'name'])) };
  if (name.endsWith('.css')) return { title: t('ownStyles'), detail: '' };

  for (const page of pages.filter(({ type }) => type === 'blog')) {
    const post = name.startsWith(`${blogFolder(files, page.name)}/`) && postsOf(files, blogFolder(files, page.name), language).find((each) => each.name === name);
    if (post) return { title: post.title, detail: inLanguage(page.title) };
  }

  const page = pages.find((each) => `${each.name}.toml` === name || sourcesOf(readTable(files, `content/${each.name}.toml`)).includes(name));
  const table = readTable(files, file);
  // The section or card, whichever is closest
  const titles = path.flatMap((part, index) => (typeof part === 'number' ? [textOf(listOf(valueAt(table, path.slice(0, index)))[part]?.title)] : []));
  const title = titles.findLast(Boolean);
  const pageTitle = page?.title || (name === `${HOME}.toml` ? t('profile') : name);
  return title ? { title, detail: inLanguage(pageTitle) } : { title: pageTitle, detail: inLanguage('') };
}

/** Places as a list. Each leads to its editor if there is something to do when one is chosen. */
export function PlaceList({ places, limit = 8, onChoose }: { places: Place[]; limit?: number; onChoose?: () => void }) {
  const { files, t, goTo } = useStudio();
  // A paper or post can lead to the same file several times
  const different = [...new Map(places.map((place) => [[place.file, place.paper ?? place.path?.slice(0, 4).join('.') ?? ''].join('#'), place])).values()];
  return (
    <ul className="places">
      {different.slice(0, limit).map((place, index) => {
        const { title, detail } = describePlace(files, place, t);
        const text = <><span>{title}</span><small>{detail}</small></>;
        const open = () => {
          onChoose?.();
          goTo(place, true);
        };
        return <li key={index}>{onChoose ? <button type="button" className="place-link" onClick={open}>{text}</button> : text}</li>;
      })}
      {different.length > limit && <li><small>{t('andMore', { count: different.length - limit })}</small></li>}
    </ul>
  );
}
