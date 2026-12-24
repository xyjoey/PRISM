import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';
import { Bold, Code, Film, Heading2, Heading3, Heading4, ImagePlus, Images, Italic, Link, List, ListOrdered, Minus, Plus, Quote, Sigma, SquareCode, StickyNote, Table, TextQuote } from 'lucide-react';
import { fromHtml } from '../model/from-html.ts';
import { isInCode } from '../model/highlight.ts';
import type { Place } from '../model/places.ts';
import { isVideoFile } from '../../site/lib/videos.ts';
import { freePath, withFile, type ProjectFiles } from '../model/project.ts';
import { changeBetween, placeAfter } from '../model/text-change.ts';
import { addBox, addFootnote, addFormula, addLink, addSource, changeIndent, continueBlock, endCode, insertBlock, insertFormatted, insertText, isAddress, linkTo, pictureAt, toggleBlock, toggleMark, writePicture, type PictureLine, type Writing } from '../model/writing.ts';
import ActionsMenu from './ActionsMenu.tsx';
import { TextInput, useDraft, writingIn } from './controls.tsx';
import { findWord } from './cursor.ts';
import { FileButton, LibraryDialog, toAssetPath, toSiteAddress, useUpload } from './files.tsx';
import { BoxDialog, VideoDialog } from './InsertDialogs.tsx';
import { isPicture } from './pictures.ts';
import { assetAddress, useStudio } from './studio.ts';
import WritingArea, { type Places } from './WritingArea.tsx';

/** A line of a text that was asked for, and which of its words */
export type WantedLine = Place & { line: number };

interface MarkdownEditorProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string, withPicture?: (files: ProjectFiles) => ProjectFiles) => void;
  onFocus?: () => void;
  /** Lines above the text in its file */
  linesAbove?: number;
  /** Called with the line of the cursor in the file, when it rests or something is typed */
  onLine?: (line: number, isTyping: boolean) => void;
  placeholder?: string;
  rows?: number;
  wanted?: WantedLine;
  /** For the text of a post, which has a page of its own */
  isPage?: boolean;
}

const ICON = 16;
const isMac = /Mac|iP/.test(navigator.platform);

/** A text with a few buttons for people who do not know Markdown. */
export default function MarkdownEditor({ id, label, value, onChange, onFocus, onLine, placeholder, rows = 6, wanted, linesAbove = 0, isPage }: MarkdownEditorProps) {
  const { latestFiles, round, t, endStep, tell } = useStudio();
  const area = useRef<HTMLTextAreaElement>(null);
  const places = useRef<Places>(null);
  const bar = useRef<HTMLDivElement>(null);
  const { draft, take, remember, bind } = useDraft(area, value, onChange);
  const [cursor, setCursor] = useState(0);
  const [preparing, setPreparing] = useState(0);
  const [asking, setAsking] = useState<'video' | 'box' | 'library' | null>(null);
  const prepare = useUpload();
  const latest = useRef({ onLine, linesAbove });
  const isPlainPaste = useRef(false);
  const isTyping = useRef(false);
  const isComposing = useRef(false);
  /** After Escape, Tab goes to the next field and not deeper into a list */
  const isLeaving = useRef(false);

  useLayoutEffect(() => {
    latest.current = { onLine, linesAbove };
  });

  /** Scrolls only if the place is out of sight, or to where it is easy to read if somebody asked for it. */
  const show = (offset: number, isAsked = false) => {
    const box = places.current?.at(offset);
    const panel = area.current!.closest('.panel, .item-body, .dialog')?.closest('.panel, .dialog');
    if (!box || !panel) return;
    const frame = panel.getBoundingClientRect();
    const top = Math.max(frame.top, bar.current!.getBoundingClientRect().bottom);
    if (!isAsked && box.top >= top + 4 && box.bottom <= frame.bottom - 24) return;
    panel.scrollTop += box.top - (isAsked ? frame.top + frame.height / 3 : box.top < top + 4 ? top + 40 : frame.bottom - 100);
  };

  const writing = () => writingIn(area.current!);

  /** Takes over what a button or key has made of the text, as a step of its own for undo. */
  const apply = (next: Writing | undefined, isOwnStep = true) => {
    if (!next) return;
    if (isOwnStep) endStep();
    if (next.text !== area.current!.value) {
      remember();
      flushSync(() => take(next.text));
    }
    if (isOwnStep) endStep();
    area.current!.focus({ preventScroll: true });
    area.current!.setSelectionRange(next.start, next.end);
    show(next.end);
  };

  // Whoever takes something back wants to see it
  const seen = useRef({ round, draft });
  useEffect(() => {
    const before = seen.current;
    seen.current = { round, draft };
    if (before.round !== round && before.draft !== draft) show(area.current!.selectionEnd);
  }, [round, draft]);

  useEffect(() => {
    if (!wanted || !area.current) return;
    const lines = area.current.value.split('\n');
    const line = Math.max(0, wanted.line - latest.current.linesAbove);
    const start = lines.slice(0, line).join('\n').length + (line > 0 ? 1 : 0);
    const block = lines.slice(line, (wanted.end ?? wanted.line) - latest.current.linesAbove + 1).join('\n');
    // Without a word, such as in a formula, the cursor goes to the end, but not behind the signs that end the block
    const at = start + (findWord(block, wanted) ?? block.replace(/\n[ \t>]*(?:\$\$|`{3,}|~{3,})\s*$/, '').length);
    area.current.focus({ preventScroll: true });
    area.current.setSelectionRange(at, at);
    show(at, true);
  }, [wanted]);

  // React does not tell when a click in the preview or a button has put the cursor somewhere
  useEffect(() => {
    const look = () => document.activeElement === area.current && setCursor(area.current!.selectionEnd);
    document.addEventListener('selectionchange', look);
    return () => document.removeEventListener('selectionchange', look);
  }, []);

  useEffect(() => {
    if (document.activeElement !== area.current) return;
    const wasTyping = isTyping.current;
    isTyping.current = false;
    const line = draft.slice(0, cursor).split('\n').length - 1;
    const timer = setTimeout(() => latest.current.onLine?.(line + latest.current.linesAbove, wasTyping), wasTyping ? 60 : 300);
    return () => clearTimeout(timer);
  }, [draft, cursor]);

  const addFiles = async (added: File[], place?: number) => {
    const before = writing();
    const at = place ?? before.end;
    setPreparing((count) => count + 1);
    const ready = [];
    // Every screenshot is called image.png, and says more with the name of its text
    const stem = /([^/]+?)(?:\/index)?\.(?:md|toml|bib)(?:\/|$)/.exec(id)?.[1] ?? 'picture';
    for (const file of added) ready.push(await prepare(/^image\.\w+$/.test(file.name) ? new File([file], file.name.replace('image', stem), { type: file.type }) : file));
    // A Chinese word that is being written would be cut in two
    while (isComposing.current && area.current) await new Promise((done) => setTimeout(done, 50));
    setPreparing((count) => count - 1);
    if (!area.current) return ready.some(Boolean) ? tell(t('pictureLeft')) : undefined;

    let all = latestFiles();
    const blocks = ready.flatMap((file) => {
      if (!file) return [];
      const path = freePath(all, isPicture(file.name) ? 'public/images' : 'public/files', file.name);
      all = withFile(all, path, file.asset);
      const address = toSiteAddress(path);
      return [{ path, asset: file.asset, text: isPicture(path) ? `![](${address})` : isVideoFile(address) ? address : `[${file.name.replace(/\.[^.]*$/, '')}](${address})` }];
    });
    if (blocks.length === 0) return;
    const other = added.find((file) => file.type.startsWith('video/') && !isVideoFile(file.name));
    if (other) tell(t('videoAsLink', { what: other.name }));

    // Whoever went on writing in the meantime stays where they are
    const now = writing();
    const isWaiting = now.text === before.text && now.end === before.end;
    const from = placeAfter(changeBetween(before.text, now.text), at);
    const next = insertBlock({ text: now.text, start: from, end: from }, blocks.map(({ text }) => text).join('\n\n'));
    const change = changeBetween(now.text, next.text);
    endStep();
    flushSync(() => {
      take(next.text, (each) => blocks.reduce((every, { path, asset }) => withFile(every, path, asset), each));
    });
    endStep();
    if (isWaiting || place !== undefined) {
      area.current.focus({ preventScroll: true });
      area.current.setSelectionRange(next.start, next.end);
      show(next.end);
    } else area.current.setSelectionRange(placeAfter(change, now.start), placeAfter(change, now.end));
  };

  const paste = (event: ClipboardEvent) => {
    const { clipboardData: data } = event;
    const isPlain = isPlainPaste.current;
    isPlainPaste.current = false;
    const text = data.getData('text/plain').replace(/\r\n?/g, '\n');
    if (data.files.length > 0 && !text) {
      event.preventDefault();
      return void addFiles([...data.files]);
    }
    if (!text) return;
    event.preventDefault();
    const here = writing();
    const asItIs = insertText(here, isAddress(text) ? text.trim() : text);
    if (isPlain || isInCode(here.text, here.start)) return apply(asItIs);
    const formatted = fromHtml(data.getData('text/html'));
    apply(linkTo(here, text) ?? (formatted ? insertFormatted(here, formatted) : asItIs));
  };

  const drop = (event: DragEvent) => {
    if (event.dataTransfer.files.length === 0) return;
    event.preventDefault();
    void addFiles([...event.dataTransfer.files], places.current?.from(event.clientX, event.clientY));
  };

  /** Marks and links mean nothing in code. */
  const outsideCode = (change: (here: Writing) => Writing) => () => {
    const here = writing();
    if (!isInCode(here.text, here.start)) apply(change(here));
  };
  const mark = (sign: '**' | '*' | '`', example: string) => outsideCode((here) => toggleMark(here, sign, example));
  const block = (sign: string) => outsideCode((here) => toggleBlock(here, sign));
  const link = outsideCode((here) => addLink(here, t('linkText')));
  const insertTable = () => {
    const [head, cell] = [t('tableHead'), t('tableCell')];
    apply(insertBlock(writing(), `| ${head} 1 | ${head} 2 |\n| --- | --- |\n| ${cell} | ${cell} |`, [2, 4 + head.length]));
  };

  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const isLast = isLeaving.current;
    isLeaving.current = event.key === 'Escape' || (isLast && event.key === 'Shift');
    const key = event.key.toLowerCase();
    if (event.metaKey || event.ctrlKey) {
      isPlainPaste.current = key === 'v' && event.shiftKey;
      const run = event.altKey || event.shiftKey ? undefined : { b: mark('**', t('bold')), i: mark('*', t('italic')), k: link }[key];
      if (!run) return;
      event.preventDefault();
      return run();
    }
    const change = { Enter: event.shiftKey ? undefined : continueBlock, Tab: isLast ? undefined : (here: Writing) => changeIndent(here, !event.shiftKey), '`': endCode, '~': endCode }[event.key];
    const next = event.altKey ? undefined : change?.(writing(), event.key);
    if (!next) return;
    event.preventDefault();
    apply(next);
  };

  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not([role])')];
    if (step) buttons[(buttons.indexOf(event.target as HTMLElement) + step + buttons.length) % buttons.length].focus();
  };

  const keys = (letter: string) => (isMac ? ` ⌘${letter}` : ` Ctrl+${letter}`);
  const button = (name: string, Icon: typeof Bold, run: () => void, letter?: string) => <button type="button" key={name} className="quiet square" title={name + (letter ? keys(letter) : '')} aria-label={name} onClick={run}><Icon size={ICON} /></button>;
  const picture = pictureNear(draft, cursor);

  return (
    <div className={`markdown ${isPage ? 'markdown-page' : ''}`} onDrop={drop} onDragOver={(event) => event.dataTransfer.types.includes('Files') && event.preventDefault()}>
      <div className="writing-bar" ref={bar}>
        {/* The cursor and the selection stay in the text */}
        <div className="toolbar" role="toolbar" aria-label={label} onMouseDown={(event) => event.preventDefault()} onKeyDown={walk}>
          {button(t('bold'), Bold, mark('**', t('bold')), 'B')}
          {button(t('italic'), Italic, mark('*', t('italic')), 'I')}
          {button(t('link'), Link, link, 'K')}
          <ActionsMenu label={t('heading')} icon={Heading2} actions={[{ name: t('headingLarge'), icon: Heading2, run: block('## ') }, { name: t('headingMedium'), icon: Heading3, run: block('### ') }, { name: t('headingSmall'), icon: Heading4, run: block('#### ') }]} />
          {button(t('list'), List, block('- '))}
          {button(t('numberedList'), ListOrdered, block('1. '))}
          {button(t('quote'), Quote, block('> '))}
          <FileButton className="quiet square" accept="image/*,.svg" title={t('picture')} multiple onFiles={(added) => void addFiles(added)}><ImagePlus size={ICON} aria-label={t('picture')} /></FileButton>
          <ActionsMenu
            label={t('moreTools')}
            icon={Plus}
            actions={[
              { name: t('libraryPicture'), icon: Images, run: () => setAsking('library') },
              { name: t('video'), icon: Film, run: () => setAsking('video') },
              { name: t('box'), icon: TextQuote, run: () => setAsking('box') },
              { name: t('table'), icon: Table, run: insertTable },
              { name: t('formula'), icon: Sigma, run: () => apply(addFormula(writing(), 'E = mc^2')) },
              { name: t('codeBlock'), icon: SquareCode, run: () => apply(addSource(writing(), 'code', 'print("hello")')) },
              { name: t('inlineCode'), icon: Code, run: mark('`', 'x') },
              { name: t('footnote'), icon: StickyNote, run: () => apply(addFootnote(writing(), t('footnoteText'))) },
              { name: t('dividingLine'), icon: Minus, run: () => apply(insertBlock(writing(), '---')) },
            ]}
          />
          {preparing > 0 && <span className="note" role="status">{t('preparingPicture')}</span>}
        </div>
        {picture && (
          <PictureBar
            picture={picture}
            onChange={(next) => {
              const { start } = writing();
              const text = draft.slice(0, picture.start) + writePicture({ ...picture, ...next }) + draft.slice(picture.end);
              const at = start > picture.start && start <= picture.end ? picture.start : placeAfter(changeBetween(draft, text), start);
              flushSync(() => {
                take(text);
                setCursor(at);
              });
              area.current!.setSelectionRange(at, at);
            }}
          />
        )}
      </div>
      <WritingArea
        area={area}
        places={places}
        id={id}
        aria-label={label}
        rows={rows}
        placeholder={placeholder}
        onFocus={onFocus}
        {...bind}
        aria-description={t('leaveText')}
        onCompositionStart={() => void (isComposing.current = true)}
        onCompositionEnd={(event) => {
          isComposing.current = false;
          bind.onCompositionEnd(event);
        }}
        onInput={() => void (isTyping.current = true)}
        onKeyDown={press}
        onPaste={paste}
      />
      {asking === 'library' && (
        <LibraryDialog
          title={t('libraryPicture')}
          filter={(path) => isPicture(path) && path.startsWith('public/')}
          onClose={() => setAsking(null)}
          onChoose={(path) => {
            setAsking(null);
            apply(insertBlock(writing(), writePicture({ alt: '', address: toSiteAddress(path), caption: '' })));
          }}
        />
      )}
      {asking === 'box' && (
        <BoxDialog
          onClose={() => setAsking(null)}
          onAdd={(head) => {
            setAsking(null);
            apply(addBox(writing(), head, t('boxText')));
          }}
        />
      )}
      {asking === 'video' && (
        <VideoDialog
          onClose={() => setAsking(null)}
          onAdd={(text) => {
            setAsking(null);
            apply(insertBlock(writing(), text));
          }}
        />
      )}
    </div>
  );
}

/** The picture in the line of the cursor. Right after a picture was added, the cursor is in the empty line below it. */
function pictureNear(text: string, cursor: number): PictureLine | undefined {
  const start = text.lastIndexOf('\n', cursor - 1) + 1;
  const own = pictureAt(text, cursor);
  if (own || !/^[ \t>]*(?:\n|$)/.test(text.slice(start))) return own;
  const above = text.slice(0, start).replace(/[\s>]+$/, '').length;
  return above > 0 ? pictureAt(text, above) : undefined;
}

/** What belongs to a picture and is hard to write by hand */
function PictureBar({ picture: { alt, address, caption }, onChange }: { picture: PictureLine; onChange: (next: { alt?: string; caption?: string }) => void }) {
  const { files, t } = useStudio();
  const source = /^https?:/i.test(address) ? undefined : assetAddress(files.assets[toAssetPath(address)]);
  return (
    <div className="picture-bar">
      {source ? <img src={source} alt="" /> : <ImagePlus size={20} />}
      <TextInput value={alt} label={t('pictureAlt')} placeholder={t('pictureAlt')} onChange={(next) => onChange({ alt: next })} />
      <TextInput value={caption} label={t('pictureCaption')} placeholder={t('pictureCaption')} onChange={(next) => onChange({ caption: next })} />
    </div>
  );
}
