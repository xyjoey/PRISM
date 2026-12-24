import { useState } from 'react';
import { ArrowLeft, Search, Star } from 'lucide-react';
import type { NewBibEntry } from '../../edit/index.ts';
import { pageSchemas } from '../../schema/index.ts';
import { lookUp, LookupError, readReference, type LookupProblem } from '../model/lookup.ts';
import { addPapers, byDate, plain, readPapers, setPaperField, splitAuthors, venueOf, type Paper } from '../model/papers.ts';
import { listOf, textOf, type Page } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import { Field, LongText, More, Problems, TextInput } from './controls.tsx';
import ExamplesNotice from './ExamplesNotice.tsx';
import { assetAddress, placeId, useStudio } from './studio.ts';
import PaperForm from './PaperForm.tsx';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';
import type { WordKey } from './words.ts';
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

const problemWords: Record<LookupProblem, WordKey> = { 'not-understood': 'lookupUnknown', 'not-found': 'lookupMissing', 'no-data': 'lookupNoData', offline: 'lookupOffline', busy: 'lookupBusy' };

const isSame = (paper: Paper, entry: NewBibEntry) =>
  (entry.fields.doi && paper.fields.doi?.toLowerCase().endsWith(entry.fields.doi.toLowerCase())) || plain(paper.fields.title).toLowerCase() === plain(entry.fields.title).toLowerCase();

function AddPaper({ page, file, papers }: { page: string; file: string; papers: Paper[] }) {
  const { t, edit, show, tell } = useStudio();
  const [input, setInput] = useState('');
  const [state, setState] = useState<'ready' | 'looking' | LookupProblem>('ready');
  const [found, setFound] = useState<NewBibEntry[]>([]);

  const look = async (text = input) => {
    setFound([]);
    setState('looking');
    try {
      setFound(await lookUp(text));
      setState('ready');
    } catch (error) {
      if (!(error instanceof LookupError)) throw error;
      setState(error.problem);
    }
  };

  const add = (entries: NewBibEntry[]) => {
    // Few papers are worth showing at once. With many, the user chooses.
    const isFew = listOf(papers).length + entries.length <= 3;
    const chosen = isFew ? entries.map((entry) => ({ ...entry, fields: { ...entry.fields, selected: 'true' } })) : entries;
    if (!edit(t('addedPaper'), (all) => addPapers(all, file, chosen))) return;
    setInput('');
    setFound([]);
    setState('ready');
    tell(t('addedPaper'));
    if (entries.length === 1) show({ kind: 'page', page, paper: papers.length });
  };

  return (
    <form
      className="add-paper"
      onSubmit={(event) => {
        event.preventDefault();
        if (input.trim()) void look();
      }}
    >
      <label htmlFor="add-paper">{t('addPaper')}</label>
      <div className="row">
        <LongText
          id="add-paper"
          rows={1}
          value={input}
          placeholder={t('pasteReference')}
          onChange={(text) => {
            setInput(text);
            setState('ready');
            setFound([]);
            // Whoever pastes a whole reference wants to see it
            if (text.length - input.length > 6 && readReference(text)) void look(text);
          }}
        />
        <button type="submit" className="main" disabled={state === 'looking' || !input.trim()}>{t('find')}</button>
      </div>
      {state === 'looking' && <p className="note" role="status">{t('finding')}</p>}
      {state !== 'looking' && state !== 'ready' && <p className="problem" role="alert">{t(problemWords[state])}</p>}
      {found.length > 0 && (
        <div className="found">
          <ul>
            {found.map((entry, index) => (
              <li key={index}>
                <strong>{plain(entry.fields.title)}</strong>
                <small>{splitAuthors(entry.fields.author).map(({ name }) => name).join(', ')}</small>
                <small>{[plain(entry.fields.journal || entry.fields.booktitle || entry.fields.archiveprefix), entry.fields.year].filter(Boolean).join(', ')}</small>
                {papers.some((paper) => isSame(paper, entry)) && <small className="problem">{t('alreadyThere')}</small>}
              </li>
            ))}
          </ul>
          <button type="button" className="main" autoFocus onClick={() => add(found)}>{found.length === 1 ? t('addThis') : t('addThese', { count: found.length })}</button>
        </div>
      )}
      <button type="button" className="link" onClick={() => add([{ type: 'article', key: '', fields: { title: '', author: '', year: String(new Date().getFullYear()) } }])}>{t('byHand')}</button>
    </form>
  );
}
