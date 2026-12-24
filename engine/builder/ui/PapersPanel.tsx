import { useState } from 'react';
import { ArrowLeft, Search, Star } from 'lucide-react';
import type { NewBibEntry } from '../../edit/index.ts';
import { pageSchemas } from '../../schema/index.ts';
import { addPapers, byDate, plain, readPapers, setPaperField, splitAuthors, venueOf, withHomePapers, type Paper } from '../model/papers.ts';
import { textOf, type Page } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import { Field, More, Problems, TextInput } from './controls.tsx';
import ExamplesNotice from './ExamplesNotice.tsx';
import FindPapers, { type FoundPaper } from './FindPapers.tsx';
import { assetAddress, placeId, useStudio } from './studio.ts';
import PaperForm from './PaperForm.tsx';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';
import { renamePage } from '../model/site.ts';

/** The .bib file of a page. It has no translations unless somebody made one. */
export function bibFileOf(files: Parameters<typeof readTable>[0], page: string, folder: string): string {
  const table = readTable(files, `${folder}/${page}.toml`)?.source ? readTable(files, `${folder}/${page}.toml`) : readTable(files, `content/${page}.toml`);
  const source = textOf(table?.source) || 'publications.bib';
  return hasFile(files, `${folder}/${source}`) ? `${folder}/${source}` : `content/${source}`;
}

export default function PapersPanel({ page, paper }: { page: Page; paper?: number }) {
  const { files, language, t, show } = useStudio();
  const file = bibFileOf(files, page.name, language.folder);
  const papers = readPapers(files.texts[file]);
  const chosen = paper === undefined ? undefined : papers[paper];

  if (!chosen) return <PaperList page={page} file={file} papers={papers} />;
  return (
    <>
      <header className="panel-head">
        <button type="button" className="quiet" onClick={() => show({ kind: 'page', page: page.name })}><ArrowLeft size={16} />{t('papers')}</button>
      </header>
      <PaperForm key={placeId({ file, paper })} page={page.name} file={file} paper={chosen} />
    </>
  );
}

function PaperList({ page, file, papers }: { page: Page; file: string; papers: Paper[] }) {
  const { files, language, issues, t, edit, show } = useStudio();
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = papers
    .filter(({ key, fields }) => words.every((word) => [key, ...Object.values(fields)].some((text) => plain(text).toLowerCase().includes(word))))
    .sort(byDate);
  const pageFile = `${language.folder}/${page.name}.toml`;
  const general = issues.filter((issue) => issue.file === file && !papers.some(({ key }) => key === issue.entry));

  return (
    <>
      <header className="panel-head"><h2>{page.title}</h2></header>
      <AddPaper page={page.name} file={file} papers={papers} />
      <ExamplesNotice file={file} />
      <Problems issues={general} />
      {papers.length > 5 && (
        <label className="search">
          <Search size={16} />
          <input type="search" value={query} placeholder={t('searchPapers')} aria-label={t('searchPapers')} onChange={(event) => setQuery(event.target.value)} />
        </label>
      )}
      {papers.length === 0 && <p className="note">{t('noPapers')}</p>}
      {papers.length > 0 && found.length === 0 && <p className="note">{t('noMatches')}</p>}
      <ul className="papers">
        {found.map((paper) => {
          const isSelected = ['true', 'yes'].includes(paper.fields.selected);
          const picture = assetAddress(files.assets[`public/papers/${paper.fields.preview}`]);
          const bad = issues.some((issue) => issue.file === file && issue.entry === paper.key && issue.severity !== 'hint');
          return (
            <li key={paper.index}>
              <button type="button" className="paper" onClick={() => show({ kind: 'page', page: page.name, paper: paper.index })}>
                {picture && <img src={picture} alt="" />}
                <span className="paper-text">
                  <strong>{plain(paper.fields.title) || t('untitled')}</strong>
                  <small>{splitAuthors(paper.fields.author).map(({ name }) => name).join(', ')}</small>
                  <small>{[venueOf(paper), paper.fields.year].filter(Boolean).join(', ')}</small>
                </span>
                {bad && <span className="dot" data-severity="warning" />}
              </button>
              <button
                type="button"
                className="quiet square star"
                aria-pressed={isSelected}
                title={t(isSelected ? 'onHome' : 'notOnHome')}
                aria-label={t('notOnHome')}
                onClick={() => edit(t('notOnHome'), (all) => setPaperField(all, file, paper, 'selected', isSelected ? '' : 'true'))}
              >
                <Star size={18} fill={isSelected ? 'currentColor' : 'none'} />
              </button>
            </li>
          );
        })}
      </ul>
      <More label={t('paperPage')}>
        <Field label={t('menuName')} htmlFor="menu-name">
          <TextInput id="menu-name" value={page.title} onChange={(title) => edit(t('menuName'), (all) => renamePage(all, page.index, language, title), `menu/${page.index}`)} />
        </Field>
        {hasFile(files, pageFile) || !hasFile(files, `content/${page.name}.toml`) ? <SchemaForm schema={pageSchemas.publication} file={pageFile} skip={['source', 'sections']} /> : <NotTranslated names={[`${page.name}.toml`]} />}
      </More>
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
