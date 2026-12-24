import { useState } from 'react';
import { BookUser, CircleAlert, ExternalLink, EyeOff, FileText, House, Images, Languages, ListChecks, Palette, Plus, ScrollText, Settings, StickyNote, Tag, UserRound } from 'lucide-react';
import { isLarge } from '../model/search.ts';
import { CONFIG, listOf, movePage, pagesOf, type Page } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import AddPage from './AddPage.tsx';
import { MANY } from './Collection.tsx';
import Sortable from './Sortable.tsx';
import { useStudio, type View } from './studio.ts';

const isSameView = (a: View, b: View) => a.kind === b.kind && (a.kind !== 'page' || (b.kind === 'page' && a.page === b.page)) && (a.kind !== 'link' || (b.kind === 'link' && a.index === b.index));

const pageIcon = ({ isHome, type, link }: Page) => (isHome ? House : link !== undefined ? ExternalLink : type === 'publication' ? ScrollText : type === 'text' ? FileText : StickyNote);

/** The contents of the website: only what is there, in the order of its menu. */
export default function Rail() {
  const { files, language, issues, t, view, show, edit } = useStudio();
  const [adding, setAdding] = useState(false);
  const pages = pagesOf(files, language);
  const hasExamples = (name: string) => issues.some(({ code, file }) => code === 'template-text' && [`${name}.toml`, `${name}.md`, `${name}.bib`].some((ending) => file.endsWith(`/${ending}`)));
  const count = issues.filter(({ severity }) => severity !== 'hint').length;

  const entry = (target: View, Icon: typeof House, label: string, note?: React.ReactNode) => (
    <button type="button" className="place" aria-current={isSameView(view, target) ? 'page' : undefined} onClick={() => show(target)}>
      <Icon size={17} />
      <span>{label}</span>
      {note}
    </button>
  );

  return (
    <nav className="rail" aria-label={t('contents')}>
      {entry({ kind: 'profile' }, UserRound, t('profile'))}

      <div className="rail-head">
        <h2>{t('pages')}</h2>
        {pages.length > MANY && <button type="button" className="quiet square" aria-label={t('managePages')} title={t('managePages')} onClick={() => show({ kind: 'pages' })}><ListChecks size={17} /></button>}
        <button type="button" className="quiet square" aria-label={t('addPage')} title={t('addPage')} onClick={() => setAdding(true)}><Plus size={17} /></button>
      </div>
      {listOf(readTable(files, CONFIG)?.navigation).length > 0 && (
        <Sortable names={pages.map(({ title }) => title)} onMove={(from, to) => edit(t('pages'), (all) => movePage(all, from, to))}>
          {(index, handle) => {
            const page = pages[index];
            const target: View = page.link === undefined ? { kind: 'page', page: page.name } : { kind: 'link', index };
            return (
              <div className="place-row" data-hidden={page.hidden ? '' : undefined}>
                {entry(target, pageIcon(page), page.title, page.hidden ? <EyeOff size={15} aria-label={t('hiddenPage')} /> : hasExamples(page.name) ? <span className="dot" data-severity="hint" title={t('hasExamples')} /> : null)}
                {handle}
              </div>
            );
          }}
        </Sortable>
      )}

      <div className="rail-foot">
        {entry({ kind: 'look' }, Palette, t('look'))}
        {entry({ kind: 'people' }, BookUser, t('coauthors'))}
        {(isLarge(files) || view.kind === 'names') && entry({ kind: 'names' }, Tag, t('names'))}
        {entry({ kind: 'files' }, Images, t('library'))}
        {entry({ kind: 'languages' }, Languages, t('languages'))}
        {entry({ kind: 'settings' }, Settings, t('settings'))}
        {entry({ kind: 'problems' }, CircleAlert, t('problems'), count > 0 ? <span className="count">{count}</span> : null)}
      </div>
      {adding && <AddPage onClose={() => setAdding(false)} />}
    </nav>
  );
}
