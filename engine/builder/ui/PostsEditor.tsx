import { useState, type ReactNode } from 'react';
import { ArrowLeft, CopyPlus, Eye, EyeOff, Link2, Plus, Tag, Trash2 } from 'lucide-react';
import type { z } from 'zod';
import { readPostFile } from '../../site/lib/postFiles.ts';
import { nameKey, namesIn } from '../model/names.ts';
import { changeEach } from '../model/outcome.ts';
import { duplicatePost, newPostName, postsOf, removePost, setDraft, setTags, versionsOf, type Post } from '../model/posts.ts';
import { nameIn, withFile } from '../model/project.ts';
import { newPostFile, postAddress, renamePost, usesOfPages } from '../model/rename.ts';
import { toAddressName } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import ActionsMenu from './ActionsMenu.tsx';
import Collection from './Collection.tsx';
import { Field } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { AddressDialog, DeleteDialog, NamesDialog } from './ManageDialogs.tsx';
import MarkdownEditor from './MarkdownEditor.tsx';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { copyName, nameAll, placeId, useStudio, useTop } from './studio.ts';

interface PostsEditorProps {
  /** Fields at the top of a post */
  schema: z.ZodType;
  /** Name of the page with the list */
  page: string;
  /** Folder below content/ */
  folder: string;
  /** The other parts of the page, above and below the list. They are out of the way while a post is open. */
  head: ReactNode;
  children: ReactNode;
}

const today = () => new Date().toLocaleDateString('sv-SE');

/** The posts of a blog: one Markdown file for each. */
export default function PostsEditor({ schema, page, folder, head, children }: PostsEditorProps) {
  const { files, language, languages, readOnly, wanted, t, edit, editMany, goTo, show } = useStudio();
  const [asking, setAsking] = useState<{ what: 'tags' | 'delete'; posts: Post[]; end: () => void } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  const posts = postsOf(files, folder, language);
  const drafts = posts.filter(({ isDraft }) => isDraft).length;
  const open = (name: string | null) => (name ? goTo({ file: `${language.folder}/${name}` }, true) : show({ kind: 'page', page }));

  const add = (title: string) => {
    const name = newPostName(files, folder, toAddressName(title) || `${folder}-${today()}`);
    // JSON texts are YAML texts too, whatever is in the title
    const text = `---\ntitle: ${JSON.stringify(title)}\ndate: ${today()}\ndraft: true\n---\n\n`;
    setAdding(null);
    if (edit(t('addPost'), (all) => withFile(all, `${language.folder}/${name}`, text))) open(name);
  };

  const openPost = wanted && posts.find(({ name }) => name === nameIn(wanted.file));
  if (openPost) return <PostForm key={openPost.name} schema={schema} post={openPost} onOpen={open} />;

  // The posts that were selected, as they are now
  const asked = asking?.posts.flatMap(({ name }) => posts.filter((post) => post.name === name)) ?? [];
  const setDrafts = (selected: Post[], isDraft: boolean) => {
    const changed = selected.filter((post) => post.isDraft !== isDraft);
    editMany(t(isDraft ? 'makeDrafts' : 'publishPosts'), (all) => changeEach(all, changed, ({ title }) => title, (each, post) => setDraft(each, post, isDraft), readOnly), t(languages.length > 1 ? 'changedInAll' : 'changedCount', { count: changed.length }));
  };
  const setTag = (name: string, isOn: boolean) => {
    const has = (tags: string[]) => tags.some((tag) => nameKey('tag', tag) === nameKey('tag', name));
    editMany(t('editTags'), (all) => changeEach(all, asked.filter(({ tags }) => has(tags) !== isOn), ({ title }) => title, (each, post) => setTags(each, post, (tags) => (isOn ? [...tags, name] : tags.filter((tag) => !has([tag])))), readOnly));
  };
  const haveOwnTags = asked.some(({ name, file }) => versionsOf(files, name).some((other) => other !== file && readTable(files, other)?.tags));
  const tags = namesIn(files).filter(({ kind }) => kind === 'tag').filter(({ name }) => posts.some((post) => post.tags.some((tag) => nameKey('tag', tag) === nameKey('tag', name))));

  return (
    <>
      {head}
      <div className="items">
        <div className="items-head">
          <h3>{t('posts')}{drafts > 0 && <small>{t('draftsCount', { count: drafts })}</small>}</h3>
          <button type="button" onClick={() => setAdding('')}><Plus size={16} />{t('addPost')}</button>
        </div>
        {posts.length === 0 && <p className="note">{t('emptyCards')}</p>}
        <Collection
          id={`posts/${folder}/${language.code}`}
          className="posts"
          items={posts}
          keyOf={({ name }) => name}
          nameOf={({ title }) => title}
          wordsOf={({ title, name, date, tags: own }) => [title, name, date, ...own]}
          filters={[
            { value: 'drafts', name: t('drafts'), test: ({ isDraft }) => isDraft },
            ...(language.folder === 'content' ? [] : [{ value: 'translation', name: t('notTranslatedYet'), test: ({ file }: Post) => !file.startsWith(`${language.folder}/`) }]),
            ...tags.map(({ name }) => ({ value: `tag/${name}`, name, group: t('tags'), test: (post: Post) => post.tags.some((tag) => nameKey('tag', tag) === nameKey('tag', name)) })),
          ]}
          sortings={[{ value: '', name: t('newestFirst') }, { value: 'oldest', name: t('oldestFirst'), compare: (a, b) => a.date.localeCompare(b.date) }, { value: 'title', name: t('byTitle'), compare: (a, b) => a.title.localeCompare(b.title) }]}
          actions={(selected, end) => (
            <>
              {selected.some(({ isDraft }) => isDraft) && <button type="button" onClick={() => setDrafts(selected, false)}><Eye size={16} />{t('publishPosts')}</button>}
              {selected.some(({ isDraft }) => !isDraft) && <button type="button" onClick={() => setDrafts(selected, true)}><EyeOff size={16} />{t('makeDrafts')}</button>}
              <button type="button" onClick={() => setAsking({ what: 'tags', posts: selected, end })}><Tag size={16} />{t('editTags')}</button>
              <button type="button" className="danger" onClick={() => setAsking({ what: 'delete', posts: selected, end })}><Trash2 size={16} />{t('delete')}</button>
            </>
          )}
        >
          {(post) => (
            <div className="item">
              <button type="button" className="item-title" onClick={() => open(post.name)}>
                <span>{post.title}</span>
                <small>{[post.isDraft && t('draft'), post.date].filter(Boolean).join(', ')}</small>
              </button>
            </div>
          )}
        </Collection>
        {asking?.what === 'tags' && <NamesDialog kind="tag" given={asked.map((post) => post.tags)} note={haveOwnTags ? t('ownTagsStay') : undefined} onChange={setTag} onClose={() => setAsking(null)} />}
        {asking?.what === 'delete' && <DeletePosts posts={asked} onAnswer={(yes) => { setAsking(null); if (yes) asking.end(); }} />}
        {adding !== null && (
          <Dialog title={t('addPost')} onClose={() => setAdding(null)}>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (adding.trim()) add(adding.trim());
              }}
            >
              <Field label={t('title')} htmlFor="post-title"><input id="post-title" value={adding} onChange={(event) => setAdding(event.target.value)} /></Field>
              <p className="note">{t('draftNote')}</p>
              <footer><button type="submit" className="main" disabled={!adding.trim()}>{t('add')}</button></footer>
            </form>
          </Dialog>
        )}
      </div>
      {children}
    </>
  );
}

/** Asks before posts are deleted, and deletes them in all languages. */
function DeletePosts({ posts, onAnswer }: { posts: Post[]; onAnswer: (yes: boolean) => void }) {
  const { files, t, edit, tell } = useStudio();
  const what = nameAll(posts.map(({ title }) => title), t, 'postsCount');
  const names = new Set(posts.map(({ name }) => name));
  const addresses = posts.flatMap(({ name }) => postAddress(files, name) ?? []);
  return (
    <DeleteDialog
      what={what}
      text="deletePostsText"
      places={usesOfPages(files, addresses, (file) => names.has(nameIn(file)))}
      onAnswer={(yes) => {
        const message = t('deleted', { what });
        const isDone = yes && edit(message, (all) => [...names].reduce(removePost, all));
        if (isDone) tell(message);
        onAnswer(isDone);
      }}
    />
  );
}

function PostForm({ schema, post, onOpen }: { schema: z.ZodType; post: Post; onOpen: (name: string | null) => void }) {
  const { files, language, readOnly, wanted, t, edit, editMany, tell } = useStudio();
  const [asking, setAsking] = useState<'address' | 'delete' | null>(null);
  useTop();
  const { name, title } = post;
  const file = `${language.folder}/${name}`;
  const text = files.texts[file] ?? '';
  const parts = readPostFile(text);
  const head = parts.ok ? text.slice(0, text.length - parts.body.length) : '';
  const address = postAddress(files, name);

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
  const before = address?.slice(0, address.lastIndexOf('/') + 1);
  const rename = (last: string) => {
    const next = newPostFile(files, name, last);
    if (editMany(t('changeAddress'), (all) => renamePost(all, name, next, readOnly), t('newAddress', { address: `${before}${last}` }))) onOpen(next);
  };

  return (
    <div className="fields">
      <div className="panel-head">
        <button type="button" className="quiet" onClick={() => onOpen(null)}><ArrowLeft size={16} />{t('posts')}</button>
        <div className="row">
          <button type="button" className="quiet" onClick={() => setAsking('delete')}><Trash2 size={16} />{t('delete')}</button>
          <ActionsMenu actions={[{ name: t('duplicate'), icon: CopyPlus, run: duplicate }, ...(address ? [{ name: t('changeAddress'), icon: Link2, run: () => setAsking('address') }] : [])]} />
        </div>
      </div>
      {!hasFile(files, file) ? <NotTranslated names={[name]} /> : !parts.ok ? <SourceEditor file={file} /> : (
        <>
          <SchemaForm schema={schema} file={file} only={['title']} />
          <Field label={t('text')} htmlFor={placeId({ file })}>
            <MarkdownEditor
              id={placeId({ file })}
              label={t('text')}
              value={parts.body.replace(/^\s*\n/, '')}
              line={wanted?.file === file && wanted.line !== undefined ? wanted.line - (head.split('\n').length - 1) : undefined}
              onChange={(next, withPicture) => edit(t('text'), (all) => withFile(withPicture ? withPicture(all) : all, file, `${head}${head && '\n'}${next}`), file)}
            />
          </Field>
          <SchemaForm schema={schema} file={file} skip={['title']} />
        </>
      )}
      {asking === 'delete' && (
        <DeletePosts
          posts={[post]}
          onAnswer={(yes) => {
            setAsking(null);
            if (yes) onOpen(null);
          }}
        />
      )}
      {asking === 'address' && address && (
        <AddressDialog
          address={post.slug.slice(post.slug.lastIndexOf('/') + 1)}
          before={before}
          addressFor={(typed) => /([^/]+?)(?:\/index)?\.md$/.exec(newPostFile(files, name, typed))![1]}
          onSave={rename}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}
