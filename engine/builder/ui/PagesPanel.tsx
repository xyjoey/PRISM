import { useState } from 'react';
import { ArrowRight, Eye, EyeOff, Trash2 } from 'lucide-react';
import { changeEach } from '../model/outcome.ts';
import type { ProjectFiles } from '../model/project.ts';
import { postAddress, sectionsWith, usesOfPages } from '../model/rename.ts';
import { pagesOf, postsOnlyOn, removePage, setHidden, type Page } from '../model/site.ts';
import { followEntry } from '../model/view-address.ts';
import Collection from './Collection.tsx';
import { DeleteDialog } from './ManageDialogs.tsx';
import { nameAll, useStudio } from './studio.ts';
import { optionName } from './words.ts';

/** What still leads to pages that are about to go */
function usePageUses() {
  const { files } = useStudio();
  return (pages: Page[]) => {
    const names = pages.filter(({ link }) => link === undefined).map(({ name }) => name);
    const isOwn = (file: string) => names.some((name) => file.endsWith(`/${name}.toml`) || names.some((blog) => postAddress(files, file.slice(file.indexOf('/') + 1))?.startsWith(`${blog}/`)));
    return [...usesOfPages(files, names, isOwn), ...names.flatMap((name) => sectionsWith(files, name)).filter(({ file }) => !isOwn(file))];
  };
}

/** Asks before pages are deleted, and says what goes with them. */
export function DeletePages({ pages, onAnswer }: { pages: Page[]; onAnswer: (yes: boolean) => void }) {
  const { files, t } = useStudio();
  const usesOf = usePageUses();
  const posts = new Set(pages.flatMap(({ name, link }) => (link === undefined ? postsOnlyOn(files, name) : []))).size;
  return (
    <DeleteDialog
      what={nameAll(pages.map(({ title }) => title), t, 'pagesCount')}
      text={pages.every(({ link }) => link !== undefined) ? 'deletePostsText' : 'deletePagesText'}
      places={usesOf(pages)}
      warning={posts > 0 ? t('deletePostsToo', { count: posts }) : undefined}
      onAnswer={onAnswer}
    />
  );
}

/** The pages as a list, for a menu that has grown long. Their order is changed in the menu itself. */
export default function PagesPanel() {
  const { files, language, locale, readOnly, t, editMany, show } = useStudio();
  const [deleting, setDeleting] = useState<{ files: ProjectFiles; pages: Page[]; end: () => void } | null>(null);
  const pages = pagesOf(files, language);
  const kindOf = ({ type, link, isHome }: Page) => (link !== undefined ? t('menuLink') : isHome || type === 'page' ? t('sections') : type ? optionName(type, locale) : '');
  const kinds = [...new Set(pages.map(kindOf))].filter(Boolean);

  const change = (selected: Page[], hidden: boolean) =>
    editMany(t(hidden ? 'hidePage' : 'showPage'), (all) => changeEach(all, selected.filter(({ isHome }) => !isHome), ({ title }) => title, (each, { index }) => setHidden(each, index, hidden), readOnly), t('changedCount', { count: selected.filter((page) => !page.isHome && page.hidden !== hidden).length }));
  // The pages that were selected, where they are now. The home page has to be there.
  const selected = deleting?.pages.map(({ index }) => followEntry(deleting.files, files, index));
  const removable = pages.filter(({ index, isHome }) => !isHome && selected?.includes(index));

  return (
    <>
      <header className="panel-head"><h2>{t('pages')}</h2></header>
      <Collection
        id={`pages/${language.code}`}
        className="rows names"
        items={pages}
        keyOf={({ name, link }) => link ?? `/${name}`}
        nameOf={({ title }) => title}
        wordsOf={(page) => [page.title, page.name, page.link ?? '', kindOf(page)]}
        filters={[{ value: 'hidden', name: t('hiddenPages'), test: ({ hidden }) => hidden }, ...kinds.map((kind) => ({ value: `kind/${kind}`, name: kind, group: t('kinds'), test: (page: Page) => kindOf(page) === kind }))]}
        actions={(selected, end) => (
          <>
            {selected.some(({ hidden }) => hidden) && <button type="button" onClick={() => change(selected, false)}><Eye size={16} />{t('showPages')}</button>}
            {selected.some(({ hidden, isHome }) => !hidden && !isHome) && <button type="button" onClick={() => change(selected, true)}><EyeOff size={16} />{t('hidePages')}</button>}
            {selected.some(({ isHome }) => !isHome) && <button type="button" className="danger" onClick={() => setDeleting({ files, pages: selected, end })}><Trash2 size={16} />{t('delete')}</button>}
          </>
        )}
      >
        {(page) => (
          <button type="button" className="name-row" onClick={() => show(page.link === undefined ? { kind: 'page', page: page.name } : { kind: 'link', index: page.index })}>
            <span>{page.title}<small>{[page.link ?? `/${page.isHome ? '' : page.name}`, kindOf(page)].filter(Boolean).join(', ')}</small></span>
            {page.hidden ? <EyeOff size={16} aria-label={t('hiddenPage')} /> : <ArrowRight size={16} />}
          </button>
        )}
      </Collection>
      {deleting && removable.length > 0 && (
        <DeletePages
          pages={removable}
          onAnswer={(yes) => {
            setDeleting(null);
            if (!yes) return;
            const message = t('deleted', { what: nameAll(removable.map(({ title }) => title), t, 'pagesCount') });
            // From the last one to the first, so that their places in the menu stay right
            if (editMany(message, (all) => changeEach(all, removable.toReversed(), ({ title }) => title, (each, { index }) => removePage(each, index), readOnly), message)) deleting.end();
          }}
        />
      )}
    </>
  );
}
