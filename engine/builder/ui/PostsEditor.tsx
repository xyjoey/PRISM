import { useState, type ReactNode } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import type { z } from 'zod';
import { readFrontMatter } from '../../edit/index.ts';
import { withFile, withoutFiles } from '../model/project.ts';
import { textOf } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import { Field } from './controls.tsx';
import Dialog, { Confirm } from './Dialog.tsx';
import MarkdownEditor from './MarkdownEditor.tsx';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { placeId, useStudio } from './studio.ts';

interface PostsEditorProps {
  /** Fields at the top of a post */
  schema: z.ZodType;
  /** Folder below content/ */
  folder: string;
  /** The other parts of the page, out of the way while a post is open */
  children: ReactNode;
}

const today = () => new Date().toLocaleDateString('sv-SE');

/** The posts of a blog: one Markdown file for each. */
export default function PostsEditor({ schema, folder, children }: PostsEditorProps) {
  const { files, language, languages, wanted, t, edit, preview } = useStudio();
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [answered, setAnswered] = useState(wanted);
  const nameOf = (file: string) => file.match(/^[^/]+\/(.*)$/)![1];

  if (wanted && wanted !== answered) {
    setAnswered(wanted);
    if (nameOf(wanted.file).startsWith(`${folder}/`)) setOpen(nameOf(wanted.file));
  }

  const names = [...new Set(Object.keys(files.texts).filter((file) => file.endsWith('.md')).map(nameOf).filter((name) => name.startsWith(`${folder}/`)))];
  const fileOf = (name: string) => (hasFile(files, `${language.folder}/${name}`) ? `${language.folder}/${name}` : `content/${name}`);
  const posts = names.map((name) => ({ name, data: readTable(files, fileOf(name)) ?? {} })).sort((a, b) => textOf(b.data.date).localeCompare(textOf(a.data.date)));
  const show = (name: string | null) => {
    setOpen(name);
    preview(name ? name.replace(/\.md$/, '') : folder);
  };

  const add = (title: string) => {
    const base = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `${folder}-${today()}`;
    let name = `${folder}/${base}.md`;
    for (let number = 2; names.includes(name); number++) name = `${folder}/${base}-${number}.md`;
    // JSON texts are YAML texts too, whatever is in the title
    const text = `---\ntitle: ${JSON.stringify(title)}\ndate: ${today()}\ndraft: true\n---\n\n`;
    setAdding(null);
    if (edit(t('addPost'), (all) => languages.reduce((next, { folder: root }) => withFile(next, `${root}/${name}`, text), all))) show(name);
  };

  if (open && names.includes(open)) return <PostForm schema={schema} name={open} onClose={() => show(null)} />;
  return (
    <>
      <div className="items">
        <div className="items-head">
          <h3>{t('posts')}</h3>
          <button type="button" onClick={() => setAdding('')}><Plus size={16} />{t('addPost')}</button>
        </div>
        {posts.length === 0 && <p className="note">{t('emptyCards')}</p>}
        <ul>
          {posts.map(({ name, data }) => (
            <li key={name} className="item">
              <button type="button" className="item-title" onClick={() => show(name)}>
                <span>{textOf(data.title) || name}</span>
                <small>{[data.draft === true && t('draft'), textOf(data.date).slice(0, 10)].filter(Boolean).join(', ')}</small>
              </button>
            </li>
          ))}
        </ul>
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

function PostForm({ schema, name, onClose }: { schema: z.ZodType; name: string; onClose: () => void }) {
  const { files, language, languages, wanted, t, edit } = useStudio();
  const [deleting, setDeleting] = useState(false);
  const file = `${language.folder}/${name}`;
  const text = files.texts[file] ?? '';
  const parts = readFrontMatter(text);
  const head = parts.ok ? text.slice(0, text.length - parts.body.length) : '';
  const title = textOf(readTable(files, file)?.title) || name;

  return (
    <div className="fields">
      <div className="panel-head">
        <button type="button" className="quiet" onClick={onClose}><ArrowLeft size={16} />{t('posts')}</button>
        <button type="button" className="quiet" onClick={() => setDeleting(true)}><Trash2 size={16} />{t('delete')}</button>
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
      {deleting && (
        <Confirm
          title={t('delete')}
          text={title}
          action={t('delete')}
          onAnswer={(yes) => {
            setDeleting(false);
            if (yes && edit(t('deleted', { what: title }), (all) => withoutFiles(all, languages.map(({ folder }) => `${folder}/${name}`)))) onClose();
          }}
        />
      )}
    </div>
  );
}
