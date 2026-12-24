import { useState, type ReactNode } from 'react';
import { Eye, EyeOff, Pin, Plus, Tag, Trash2 } from 'lucide-react';
import type { z } from 'zod';
import { nameKey, namesIn } from '../model/names.ts';
import { changeEach } from '../model/outcome.ts';
import { newPostName, postsOf, publicIn, removePost, setDraft, setTags, versionsOf, type Post } from '../model/posts.ts';
import { nameIn, withFile } from '../model/project.ts';
import { postAddress, usesOfPages } from '../model/rename.ts';
import { toAddressName } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import Collection from './Collection.tsx';
import { Field } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { toAssetPath } from './files.tsx';
import { DeleteDialog, NamesDialog } from './ManageDialogs.tsx';
import PostForm from './PostForm.tsx';
import { assetAddress, nameAll, useStudio } from './studio.ts';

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
  if (openPost) {
    return (
      <>
        <PostForm key={openPost.name} schema={schema} post={openPost} onOpen={open} onDelete={() => setAsking({ what: 'delete', posts: [openPost], end: () => open(null) })} />
        {asking?.what === 'delete' && <DeletePosts posts={asking.posts} onAnswer={(yes) => { setAsking(null); if (yes) asking.end(); }} />}
      </>
    );
  }

  // The posts that were selected, as they are now
  const asked = asking?.posts.flatMap(({ name }) => posts.filter((post) => post.name === name)) ?? [];
  const setDrafts = (selected: Post[], isDraft: boolean) => {
    const changed = selected.filter((post) => (isDraft ? publicIn(files, post.name).length > 0 : post.isDraft));
    editMany(t(isDraft ? 'makeDrafts' : 'publishPosts'), (all) => changeEach(all, changed, ({ title }) => title, (each, post) => setDraft(each, post, isDraft), readOnly), t(isDraft && languages.length > 1 ? 'changedInAll' : 'changedCount', { count: changed.length }));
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
          {posts.length > 0 && <button type="button" onClick={() => setAdding('')}><Plus size={16} />{t('addPost')}</button>}
        </div>
        {posts.length === 0 && (
          <div className="empty-state">
            <p>{t('noPosts')}</p>
            <button type="button" className="main" onClick={() => setAdding('')}>{t('firstPost')}</button>
          </div>
        )}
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
                <span className="post-line">
                  <span>{post.isPinned && <Pin size={14} aria-label={t('pinned')} />}{post.title}</span>
                  <small>{[post.date.slice(0, 10), post.tags.join(t('listSign')), post.opening].filter(Boolean).join(' · ')}</small>
                </span>
                {post.isDraft && <span className="state">{t('draft')}</span>}
                {post.cover && !/^https?:/i.test(post.cover) && <img src={assetAddress(files.assets[toAssetPath(post.cover)])} alt="" loading="lazy" />}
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
