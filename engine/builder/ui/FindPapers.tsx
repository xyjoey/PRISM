// Finds papers by DOI or arXiv number, or takes them from BibTeX that was pasted or is in a file.
import { useLayoutEffect, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';
import { decodeText } from '../../bundle/encoding.ts';
import { readDate } from '../../schema/bibtex-reader.ts';
import { lookUpAll, readReference, type FoundEntry, type LookupProblem } from '../model/lookup.ts';
import { appearedIn, authorNames, isSamePaper, plain, venueIn, type Paper } from '../model/papers.ts';
import { changeBetween } from '../model/text-change.ts';
import { LongText } from './controls.tsx';
import { DropZone, FileButton } from './files.tsx';
import { useStudio } from './studio.ts';
import type { WordKey } from './words.ts';

export interface FoundPaper {
  entry: FoundEntry;
  isWanted: boolean;
  /** It is in the list already */
  isKnown: boolean;
}

const problemWords: Record<LookupProblem | 'empty-file', WordKey> = { 'not-understood': 'lookupUnknown', 'not-found': 'lookupMissing', 'no-data': 'lookupNoData', offline: 'lookupOffline', busy: 'lookupBusy', 'empty-file': 'bibFileEmpty' };

interface Props {
  id: string;
  /** Papers of the website */
  papers: Paper[];
  found: FoundPaper[];
  onFound: (change: (found: FoundPaper[]) => FoundPaper[]) => void;
  /** Keeps what was found before, to add it all at once later */
  collect?: boolean;
}

export default function FindPapers({ id, papers, found, onFound, collect }: Props) {
  const { t } = useStudio();
  const [input, setInput] = useState('');
  const [state, setState] = useState<'ready' | 'looking' | keyof typeof problemWords>('ready');
  const [unreadable, setUnreadable] = useState<number[]>([]);

  /** The text that was looked up last. Without a collection, only its answer is wanted. */
  const asked = useRef('');

  /** The papers of the website at this moment, because others can come while some are looked up */
  const present = useRef(papers);
  useLayoutEffect(() => void (present.current = papers));

  const take = (entries: FoundEntry[]) => onFound((before) => {
    const all = collect ? [...before] : [];
    for (const entry of entries) {
      const same = all.findIndex((other) => isSamePaper(other.entry.fields, entry.fields));
      const isKnown = same >= 0 || present.current.some(({ fields }) => isSamePaper(fields, entry.fields));
      if (collect && same >= 0) all[same] = { ...all[same], isKnown };
      if (!isKnown || !collect) all.push({ entry, isKnown, isWanted: (!isKnown || entries.length === 1) && !entry.isVolume });
    }
    return all;
  });
  const startAgain = () => {
    setUnreadable([]);
    if (collect) return setState((now) => (now === 'looking' ? now : 'ready'));
    asked.current = '';
    onFound(() => []);
    setState('ready');
  };
  const takeBibtex = (reference: ReturnType<typeof readReference>) => {
    if (reference?.kind !== 'bibtex') return false;
    take(reference.entries);
    setUnreadable(reference.unreadable);
    return true;
  };

  const look = async (text = input) => {
    startAgain();
    // Room for the next one
    if (collect) setInput('');
    if (takeBibtex(readReference(text))) return;

    asked.current = text;
    setState('looking');
    const { entries, left, problem } = await lookUpAll(text);
    const isLast = asked.current === text;
    if (!collect && !isLast) return;
    take(entries);
    if (problem) setState(problem);
    else if (isLast) setState((now) => (now === 'looking' ? 'ready' : now));
    if (collect && left) setInput((now) => (now ? `${now}\n${left}` : left));
  };
  const readFile = async (file: File) => {
    const reference = readReference(decodeText(new Uint8Array(await file.arrayBuffer())).text);
    startAgain();
    if (!takeBibtex(reference)) setState('empty-file');
  };

  const wanted = found.filter(({ isWanted }) => isWanted).length;
  const tick = (index: number, isWanted: boolean) => onFound((before) => before.map((paper, i) => (i === index ? { ...paper, isWanted } : paper)));

  return (
    <DropZone className="find-papers" onFile={(file) => void readFile(file)}>
      <div className="row">
        <LongText
          id={id}
          rows={1}
          value={input}
          placeholder={t('pasteReference')}
          onChange={(text) => {
            setInput(text);
            startAgain();
            // Whoever pastes a whole reference wants to see it. The field has to show the text before it can be emptied.
            if (changeBetween(input, text).added.length > 2 && readReference(text)) setTimeout(() => void look(text));
          }}
        />
        <button type="button" className="main" disabled={state === 'looking' || !input.trim()} onClick={() => void look()}>{t('find')}</button>
      </div>
      <FileButton accept=".bib,.bibtex,.txt" onFile={(file) => void readFile(file)}><FileUp size={16} />{t('importBibtex')}</FileButton>
      {state === 'looking' && <p className="note" role="status">{t('finding')}</p>}
      {state !== 'looking' && state !== 'ready' && <p className="problem" role="alert">{t(problemWords[state])}</p>}
      {unreadable.length > 0 && <p className="problem" role="alert">{t('bibUnreadable', { lines: unreadable.join(', ') })}</p>}
      {found.length > 0 && (
        <div className="found">
          {found.length > 1 && (
            <label className="found-all">
              <input type="checkbox" checked={wanted === found.length} onChange={({ target: { checked } }) => onFound((before) => before.map((paper) => ({ ...paper, isWanted: checked })))} />
              {t('foundPapers', { count: found.length, wanted })}
            </label>
          )}
          <ul>
            {found.map(({ entry: { fields }, isWanted, isKnown }, index) => (
              <li key={index}>
                <label>
                  {(found.length > 1 || collect) && <input type="checkbox" checked={isWanted} onChange={(event) => tick(index, event.target.checked)} />}
                  <span>
                    <strong>{plain(fields.title) || t('untitled')}</strong>
                    <small>{authorNames(fields.author).join(', ')}</small>
                    <small>{appearedIn({ venue: venueIn(fields) || plain(fields.archiveprefix), ...readDate(fields) })}</small>
                    {isKnown && <small className={collect ? undefined : 'problem'}>{t(collect ? 'foundTwice' : 'alreadyThere')}</small>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </DropZone>
  );
}
