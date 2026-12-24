import { useState } from 'react';
import { ArrowLeft, CopyPlus, Eye, Star, Tag, Trash2 } from 'lucide-react';
import type { NewBibEntry } from '../../edit/index.ts';
import { linkFields } from '../../schema/bibtex.ts';
import { newestFirst } from '../../schema/bibtex-reader.ts';
import { pageSchemas } from '../../schema/index.ts';
import { hasBadge, joinBadges, splitBadges, toggleBadge } from '../model/badges.ts';
import { namesIn } from '../model/names.ts';
import { addPapers, appearedIn, authorNames, changePapers, duplicatePaper, fullSection, isSelected, listedPapers, paperAt, plain, readPapers, removePapers, setPaperField, withHomePapers, type Paper } from '../model/papers.ts';
import { paperAddressesOf, usesOfPapers } from '../model/rename.ts';
import { renamePage, textOf, type Page } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import ActionsMenu from './ActionsMenu.tsx';
import Collection, { type Filter } from './Collection.tsx';
import { Field, More, Problems, TextInput } from './controls.tsx';
import ExamplesNotice from './ExamplesNotice.tsx';
import FindPapers, { type FoundPaper } from './FindPapers.tsx';
import HomeLimit from './HomeLimit.tsx';
import { DeleteDialog, NamesDialog } from './ManageDialogs.tsx';
import { assetAddress, nameAll, useStudio, useTop } from './studio.ts';
import PaperForm from './PaperForm.tsx';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';

/** The .bib file of a page. It has no translations unless somebody made one. */
export function bibFileOf(files: Parameters<typeof readTable>[0], page: string, folder: string): string {
  const table = readTable(files, `${folder}/${page}.toml`)?.source ? readTable(files, `${folder}/${page}.toml`) : readTable(files, `content/${page}.toml`);
  const source = textOf(table?.source) || 'publications.bib';
  return hasFile(files, `${folder}/${source}`) ? `${folder}/${source}` : `content/${source}`;
}

/** `count` is another one for each paper that is opened. */
export default function PapersPanel({ page, paper, count }: { page: Page; paper?: number; count: number }) {
  const { files, language } = useStudio();
  const file = bibFileOf(files, page.name, language.folder);
  const chosen = paper === undefined ? undefined : readPapers(files.texts[file])[paper];

  if (!chosen) return <PaperList page={page} file={file} />;
  return <OpenPaper key={count} page={page} file={file} paper={chosen} />;
}

function OpenPaper({ page, file, paper }: { page: Page; file: string; paper: Paper }) {
  const { files, t, edit, show, tell, preview } = useStudio();
  const address = paperAddressesOf(files, page.name, file).get(paper.index);
  useTop();
  const duplicate = () => {
    const message = t('duplicated', { what: plain(paper.fields.title) });
    if (!edit(message, (all) => duplicatePaper(all, file, paper.index))) return;
    show({ kind: 'page', page: page.name, paper: paper.index + 1 });
    tell(message);
  };

  return (
    <>
      <header className="panel-head">
        <button type="button" className="quiet" onClick={() => show({ kind: 'page', page: page.name })}><ArrowLeft size={16} />{t('papers')}</button>
        <div className="row end">
          {readTable(files, `content/${page.name}.toml`)?.paper_pages === true && address && <button type="button" className="quiet" onClick={() => preview(address)}><Eye size={16} />{t('showPaperPage')}</button>}
          <ActionsMenu actions={[{ name: t('duplicate'), icon: CopyPlus, run: duplicate }]} />
        </div>
      </header>
      <PaperForm page={page.name} file={file} paper={paper} />
    </>
  );
}

const hasLink = ({ fields }: Paper) => [...linkFields, 'eprint'].some((field) => fields[field]);

function PaperList({ page, file }: { page: Page; file: string }) {
  const { files, language, issues, t, edit, editMany, show, tell } = useStudio();
  const [asking, setAsking] = useState<{ what: 'badges' | 'delete'; papers: Paper[]; end: () => void } | null>(null);
  const pageFile = `${language.folder}/${page.name}.toml`;
  const all = readPapers(files.texts[file]);
  const papers = listedPapers(files, file);
  const about = issues.filter((issue) => issue.file === file).map((issue) => ({ issue, paper: paperAt(all, issue) }));
  const general = about.filter(({ paper }) => !paper).map(({ issue }) => issue);
  const bad = new Set(about.filter(({ issue }) => issue.severity !== 'hint').map(({ paper }) => paper));
  const titleOf = (paper: Paper) => plain(paper.fields.title) || t('untitled');
  // Badges are in the settings of the website, unless somebody has put some here
  const elsewhere = ['source', 'sections', ...(readTable(files, pageFile)?.badges ? [] : ['badges'])];

  const years = [...new Set(papers.flatMap(({ year }) => year ?? []))].sort((a, b) => b - a);
  const badges = namesIn(files).filter(({ kind, places }) => kind === 'badge' && places.some((place) => place.file === file));
  const filters: Array<Filter<Paper>> = [
    { value: 'home', name: t('onHome'), test: isSelected },
    { value: 'problem', name: t('hasProblem'), test: (paper) => bad.has(paper) },
    { value: 'link', name: t('noLink'), test: (paper) => !hasLink(paper) },
    { value: 'picture', name: t('noPicture'), test: ({ fields }) => !fields.preview },
    ...years.map((year) => ({ value: `year/${year}`, name: String(year), group: t('years'), test: (paper: Paper) => paper.year === year })),
    ...badges.map(({ name }) => ({ value: `badge/${name}`, name, group: t('badges'), test: ({ fields }: Paper) => hasBadge(splitBadges(fields.badges), name) })),
  ];

  const setHome = (selected: Paper[], isOn: boolean) => {
    const changed = selected.filter((paper) => isSelected(paper) !== isOn);
    editMany(t(isOn ? 'showOnHome' : 'hideOnHome'), (all) => changePapers(all, file, changed.map((paper) => ({ paper, field: 'selected', value: isOn ? 'true' : '' }))), t('changedCount', { count: changed.length }));
  };
  const toggleHome = (paper: Paper) => {
    const isOn = !isSelected(paper);
    let full: ReturnType<typeof fullSection>;
    edit(t('notOnHome'), (before) => {
      const next = setPaperField(before, file, paper, 'selected', isOn ? 'true' : '');
      full = isOn ? fullSection(next, language.folder, file) : undefined;
      return next;
    });
    if (full) tell(t('homeLimit', { count: full.count, limit: full.limit }));
  };
  // The papers that were selected, as they are now
  const asked = asking?.papers.flatMap(({ index, key }) => (all[index]?.key === key ? [all[index]] : [])) ?? [];
  const setBadge = (name: string, isOn: boolean) =>
    editMany(t('editBadges'), (all) => changePapers(all, file, asked.flatMap((paper) => {
      const badges = splitBadges(paper.fields.badges);
      return hasBadge(badges, name) === isOn ? [] : [{ paper, field: 'badges', value: joinBadges(toggleBadge(badges, name)) }];
    })));

  return (
    <>
      <header className="panel-head"><h2>{page.title}</h2></header>
      <AddPaper page={page.name} file={file} papers={all} />
      <ExamplesNotice file={file} />
      <Problems issues={general} />
      {papers.length === 0 && <p className="note">{t('noPapers')}</p>}
      <HomeLimit file={file} />
      <Collection
        id={`papers/${file}`}
        className="papers"
        items={[...papers].sort(newestFirst)}
        keyOf={({ index, key }) => `${index}/${key}`}
        nameOf={titleOf}
        wordsOf={({ key, fields, venue, year }) => [key, venue, String(year ?? ''), ...Object.entries(fields).map(([name, text]) => (name === 'author' ? authorNames(text).join('\n') : plain(text)))]}
        filters={filters}
        sortings={[{ value: '', name: t('newestFirst') }, { value: 'oldest', name: t('oldestFirst'), compare: (a, b) => newestFirst(b, a) }, { value: 'title', name: t('byTitle'), compare: (a, b) => titleOf(a).localeCompare(titleOf(b)) }]}
        actions={(selected, end) => (
          <>
            {selected.some((paper) => !isSelected(paper)) && <button type="button" onClick={() => setHome(selected, true)}><Star size={16} fill="currentColor" />{t('showOnHome')}</button>}
            {selected.some(isSelected) && <button type="button" onClick={() => setHome(selected, false)}><Star size={16} />{t('hideOnHome')}</button>}
            <button type="button" onClick={() => setAsking({ what: 'badges', papers: selected, end })}><Tag size={16} />{t('editBadges')}</button>
            <button type="button" className="danger" onClick={() => setAsking({ what: 'delete', papers: selected, end })}><Trash2 size={16} />{t('delete')}</button>
          </>
        )}
      >
        {(paper) => {
          const picture = assetAddress(files.assets[`public/papers/${paper.fields.preview}`]);
          return (
            <>
              <button type="button" className="paper" onClick={() => show({ kind: 'page', page: page.name, paper: paper.index })}>
                {picture && <img src={picture} alt="" loading="lazy" />}
                <span className="paper-text">
                  <strong>{titleOf(paper)}</strong>
                  <small>{authorNames(paper.fields.author).join(', ')}</small>
                  <small>{appearedIn(paper)}</small>
                </span>
                {bad.has(paper) && <span className="dot" data-severity="warning" />}
              </button>
              <button
                type="button"
                className="quiet square star"
                aria-pressed={isSelected(paper)}
                title={t(isSelected(paper) ? 'onHome' : 'notOnHome')}
                aria-label={t('notOnHome')}
                onClick={() => toggleHome(paper)}
              >
                <Star size={18} fill={isSelected(paper) ? 'currentColor' : 'none'} />
              </button>
            </>
          );
        }}
      </Collection>
      <More label={t('paperPage')}>
        <Field label={t('menuName')} htmlFor="menu-name">
          <TextInput id="menu-name" value={page.title} onChange={(title) => edit(t('menuName'), (all) => renamePage(all, page.index, language, title), `menu/${page.index}`)} />
        </Field>
        {hasFile(files, pageFile) || !hasFile(files, `content/${page.name}.toml`) ? <SchemaForm schema={pageSchemas.publication} file={pageFile} skip={elsewhere} /> : <NotTranslated names={[`${page.name}.toml`]} />}
      </More>
      {asking?.what === 'badges' && <NamesDialog kind="badge" given={asked.map(({ fields }) => splitBadges(fields.badges))} onChange={setBadge} onClose={() => setAsking(null)} />}
      {asking?.what === 'delete' && (
        <DeleteDialog
          what={nameAll(asked.map(titleOf), t, 'papersMany')}
          places={usesOfPapers(files, page.name, file, asked)}
          onAnswer={(yes) => {
            setAsking(null);
            const message = t('deleted', { what: nameAll(asked.map(titleOf), t, 'papersMany') });
            if (!yes || !edit(message, (all) => removePapers(all, file, asked.map(({ index }) => index)))) return;
            asking.end();
            tell(message);
          }}
        />
      )}
    </>
  );
}

function AddPaper({ page, file, papers }: { page: string; file: string; papers: Paper[] }) {
  const { t, edit, show, tell } = useStudio();
  const [found, setFound] = useState<FoundPaper[]>([]);
  // Starts the search field afresh after papers were added
  const [round, setRound] = useState(0);
  const wanted = found.filter(({ isWanted }) => isWanted).map(({ entry }) => entry);

  const add = (entries: NewBibEntry[]) => {
    const message = entries.length === 1 ? t('addedPaper') : t('addedPapers', { count: entries.length });
    if (!edit(message, (all) => addPapers(all, file, withHomePapers(papers.length, entries)))) return;
    setFound([]);
    setRound(round + 1);
    tell(message);
    if (entries.length === 1) show({ kind: 'page', page, paper: papers.length });
  };

  return (
    <div className="add-paper">
      <label htmlFor="add-paper">{t('addPaper')}</label>
      <FindPapers key={round} id="add-paper" papers={papers} found={found} onFound={setFound} />
      {found.length > 0 && <button type="button" className="main" autoFocus disabled={wanted.length === 0} onClick={() => add(wanted)}>{wanted.length === 1 ? t('addThis') : t('addThese', { count: wanted.length })}</button>}
      <button type="button" className="link" onClick={() => add([{ type: 'article', key: '', fields: { title: '', author: '', year: String(new Date().getFullYear()) } }])}>{t('byHand')}</button>
    </div>
  );
}
