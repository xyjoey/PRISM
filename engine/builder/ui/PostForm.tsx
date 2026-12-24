import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronDown, CopyPlus, Link2, PanelRight, Trash2 } from 'lucide-react';
import type { z } from 'zod';
import { fieldMeta } from '../../schema/index.ts';
import { readPostFile } from '../../site/lib/postFiles.ts';
import { duplicatePost, openingOf, publicIn, setDraft, versionsOf, type Post } from '../model/posts.ts';
import { withFile } from '../model/project.ts';
import { newPostFile, postAddress, renamePost } from '../model/rename.ts';
import { textOf } from '../model/site.ts';
import type { Place } from '../model/places.ts';
import { withLineEnds } from '../model/text-change.ts';
import { hasFile, isBorrowed, readTable } from '../model/toml.ts';
import { lengthOf } from '../model/writing.ts';
import ActionsMenu from './ActionsMenu.tsx';
import { LongText, Problems } from './controls.tsx';
import DateField from './DateField.tsx';
import { AddressDialog } from './ManageDialogs.tsx';
import MarkdownEditor, { type WantedLine } from './MarkdownEditor.tsx';
import SchemaForm, { NotTranslated, shapeOf, useField } from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { copyName, placeId, useStudio } from './studio.ts';
import TagsField from './TagsField.tsx';
import { languageIn } from './words.ts';

/** Fields with a place of their own */
const OWN = ['title', 'date', 'tags', 'draft'];

interface PostFormProps {
  schema: z.ZodType;
  post: Post;
  onOpen: (name: string | null) => void;
  onDelete: () => void;
}

/** One open post: a calm place to write, with everything else out of the way. */
export default function PostForm({ schema, post, onOpen, onDelete }: PostFormProps) {
  const { files, language, languages, readOnly, issues, locale, wanted, isPreviewHidden, t, edit, editMany, tell, reveal, togglePreview } = useStudio();
  const [isRenaming, setRenaming] = useState(false);
  const { name, title } = post;
  const file = `${language.folder}/${name}`;
  usePlace(file, wanted);

  const text = files.texts[file] ?? '';
  const parts = useMemo(() => partsOf(text), [text]);
  const length = useMemo(() => lengthOf(parts?.body ?? ''), [parts]);

  const address = postAddress(files, name);
  const before = address?.slice(0, address.lastIndexOf('/') + 1);
  const readable = publicIn(files, name);
  const isPublic = !post.isDraft;
  const isPartly = languages.length > 1 && readable.length > 0 && readable.length < versionsOf(files, name).length;
  const nameLanguages = (folders: string[]) => folders.map((folder) => {
    const named = languages.find((other) => other.folder === folder || (folder === 'content' && other.isDefault));
    return named ? languageIn(named, locale) : folder;
  }).join(t('listSign'));

  const publish = () => {
    let now: string[] = [];
    const isDone = edit(t(isPublic ? 'makeDrafts' : 'publishPosts'), (all) => {
      const next = setDraft(all, post, isPublic);
      now = publicIn(next, name);
      return next;
    });
    if (!isDone) return;
    if (languages.length === 1) tell(t(isPublic ? 'nowDraft' : 'nowPublic'));
    else tell(isPublic ? t('nowDraftIn', { what: nameLanguages([post.file.slice(0, post.file.indexOf('/'))]) }) : t('nowPublicIn', { what: nameLanguages(now) }));
  };
  const duplicate = () => {
    let copy = name;
    const isDone = edit(t('duplicated', { what: title }), (all) => {
      const result = duplicatePost(all, name, copyName);
      copy = result.name;
      return result.files;
    });
    if (!isDone) return;
    onOpen(copy);
    tell(t('duplicatedDraft'));
  };
  const rename = (last: string) => {
    const next = newPostFile(files, name, last);
    if (editMany(t('changeAddress'), (all) => renamePost(all, name, next, readOnly), t('newAddress', { address: `${before}${last}` }))) onOpen(next);
  };

  const shape = shapeOf(schema, {});
  const settings = readTable(files, file) ?? {};
  const filled = Object.keys(shape).filter((field) => !OWN.includes(field) && (Array.isArray(settings[field]) ? settings[field].length > 0 : settings[field] === true || textOf(settings[field]) !== ''));
  const nameOfField = (field: string) => (locale === 'zh' ? fieldMeta(shape[field])?.zh : fieldMeta(shape[field]))?.title ?? field;
  const isMissing = isBorrowed(files, file) || !hasFile(files, file);

  return (
    <div className="post-form">
      <header className="post-head">
        <button type="button" className="quiet" onClick={() => onOpen(null)}><ArrowLeft size={16} />{t('posts')}</button>
        {!isMissing && <span className="state" data-public={isPublic ? '' : undefined}>{t(isPublic ? 'isPublic' : 'draft')}</span>}
        {isPartly && <small>{t('visibleIn', { what: nameLanguages(readable) })}</small>}
        <div className="row end">
          <button type="button" className="quiet square preview-toggle" aria-pressed={!isPreviewHidden} title={t(isPreviewHidden ? 'showPreview' : 'hidePreview')} aria-label={t(isPreviewHidden ? 'showPreview' : 'hidePreview')} onClick={togglePreview}><PanelRight size={18} /></button>
          <ActionsMenu actions={[{ name: t('duplicate'), icon: CopyPlus, run: duplicate }, ...(address ? [{ name: t('changeAddress'), icon: Link2, run: () => setRenaming(true) }] : []), { name: t('delete'), icon: Trash2, run: onDelete }]} />
          {!isMissing && <button type="button" className={isPublic ? undefined : 'main'} onClick={publish}>{t(isPublic ? 'backToDraft' : 'publishPosts')}</button>}
        </div>
      </header>

      <div className="post-paper">
        {isMissing ? <NotTranslated names={[name]} isPost /> : !parts ? <SourceEditor file={file} /> : (
          <>
            <TitleField file={file} opening={title} />
            {address && <p className="post-address"><span>/{address}</span><button type="button" onClick={() => setRenaming(true)}>{t('change')}</button></p>}
            <div className="post-facts">
              <PostDate file={file} />
              <PostTags file={file} />
            </div>
            <MarkdownEditor
              isPage
              id={placeId({ file })}
              label={t('text')}
              value={parts.body}
              wanted={wanted?.file === file && wanted.line !== undefined ? (wanted as WantedLine) : undefined}
              linesAbove={parts.linesAbove}
              placeholder={file.startsWith('content/') || !hasFile(files, `content/${name}`) ? t('writeHere') : t('untilTranslated', { main: languageIn(languages[0], locale) })}
              onLine={(line, isTyping) => reveal({ file, line }, isTyping)}
              onChange={(next, withPicture) => edit(t('text'), (all) => withFile(withPicture ? withPicture(all) : all, file, withBody(all.texts[file], next)), file)}
            />
            <p className="post-length">{lengthText(length, t)}</p>
            <details className="more post-more">
              <summary><ChevronDown size={16} />{t('moreAboutPost')}<small>{filled.map(nameOfField).join(t('listSign'))}</small></summary>
              <SchemaForm schema={schema} file={file} skip={OWN} hints={{ description: openingOf(text) }} />
            </details>
            <Problems issues={issues.filter((issue) => issue.file === file && /^(post-(settings|duplicate|tab)|merge-marks)$/.test(issue.code))} />
          </>
        )}
      </div>
      {isRenaming && address && (
        <AddressDialog
          address={post.slug.slice(post.slug.lastIndexOf('/') + 1)}
          before={before}
          addressFor={(typed) => /([^/]+?)(?:\/index)?\.md$/.exec(newPostFile(files, name, typed))![1]}
          onSave={rename}
          onClose={() => setRenaming(false)}
        />
      )}
    </div>
  );
}

/** The settings of a post and its text. The empty lines between them stay as they are. */
function partsOf(text: string) {
  const read = readPostFile(text);
  if (!read.ok) return undefined;
  const [space] = /^(?:[ \t]*\r?\n)*/.exec(read.body)!;
  const head = text.slice(0, text.length - read.body.length);
  return { head, space, body: read.body.slice(space.length), linesAbove: (head + space).split('\n').length - 1 };
}

/** The settings can have changed while a picture for the text was made ready. */
function withBody(text: string, next: string): string {
  const { head, space, body } = partsOf(text)!;
  return head + withLineEnds((space || (head && !body ? '\n' : '')) + next.replace(/^(?:[ \t]*\n)+/, ''), text);
}

function lengthText({ words, letters, minutes }: ReturnType<typeof lengthOf>, t: ReturnType<typeof useStudio>['t']): string {
  if (words + letters === 0) return '';
  return t(letters > words ? 'lengthLetters' : 'lengthWords', { count: (words + letters).toLocaleString('en'), minutes });
}

function TitleField({ file, opening }: { file: string; opening: string }) {
  const { t, issues, reveal } = useStudio();
  const { value, change, issues: own } = useField(file, ['title']);
  return (
    <div className="post-title">
      <LongText
        id={placeId({ file, path: ['title'] })}
        rows={1}
        label={t('title')}
        value={textOf(value)}
        placeholder={value === undefined ? opening : t('title')}
        onFocus={() => reveal({ file, path: ['title'] })}
        onChange={(next) => change(t('title'), next.replace(/\s*\n\s*/g, ' '))}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
          event.preventDefault();
          document.getElementById(placeId({ file }))?.focus();
        }}
      />
      <Problems issues={own} />
      {issues.some((issue) => issue.file === file && issue.code === 'post-title') && <p className="problem" data-severity="warning">{t('noTitle')}</p>}
    </div>
  );
}

function PostDate({ file }: { file: string }) {
  const { t, issues, reveal } = useStudio();
  const { value, inherited, change, issues: own } = useField(file, ['date']);
  return (
    <>
      <div className="post-date">
        <DateField id={placeId({ file, path: ['date'] })} label={t('date')} value={textOf(value) || inherited} onFocus={() => reveal({ file, path: ['date'] })} onChange={(next) => change(t('date'), next)} />
      </div>
      <Problems issues={own} />
      {own.length === 0 && issues.some((issue) => issue.file === file && issue.code === 'post-date') && <p className="problem" data-severity="warning">{t('noDate')}</p>}
    </>
  );
}

function PostTags({ file }: { file: string }) {
  const { t, reveal } = useStudio();
  const { value, change, original, none, issues } = useField(file, ['tags']);
  const listOfTags = (tags: unknown) => (Array.isArray(tags) ? tags.map(textOf) : textOf(tags).split(/[,，、]/).map((tag) => tag.trim())).filter(Boolean);
  return (
    <div className="post-tags">
      <TagsField
        id={placeId({ file, path: ['tags'] })}
        value={listOfTags(value)}
        placeholder={listOfTags(original).join(t('listSign')) || undefined}
        onFocus={() => reveal({ file, path: ['tags'] })}
        onChange={(next) => change(t('editTags'), next.length === 0 ? none : next)}
      />
      <Problems issues={issues} />
    </div>
  );
}

const PLACE = 'prism-builder-place/';

/** Brings back the place in a post where somebody was at the last visit. A new post starts with its text. */
function usePlace(file: string, wanted?: Place) {
  const isAsked = useRef(wanted?.line !== undefined || wanted?.path !== undefined);
  useEffect(() => {
    const panel = document.querySelector('.panel')!;
    const area = document.getElementById(placeId({ file })) as HTMLTextAreaElement | null;
    const [top, cursor] = (sessionStorage.getItem(PLACE + file) ?? '').split(' ').map(Number);
    if (!isAsked.current) {
      panel.scrollTop = top || 0;
      if (area && (cursor || area.value === '')) {
        area.focus({ preventScroll: true });
        area.setSelectionRange(cursor || 0, cursor || 0);
      }
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const keep = () => {
      clearTimeout(timer);
      timer = setTimeout(() => sessionStorage.setItem(PLACE + file, `${Math.round(panel.scrollTop)} ${area?.selectionStart ?? 0}`), 200);
    };
    panel.addEventListener('scroll', keep, { passive: true });
    document.addEventListener('selectionchange', keep);
    return () => {
      clearTimeout(timer);
      panel.removeEventListener('scroll', keep);
      document.removeEventListener('selectionchange', keep);
    };
  }, [file]);
}
