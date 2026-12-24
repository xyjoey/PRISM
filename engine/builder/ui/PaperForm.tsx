import { useEffect, useState } from 'react';
import { Link2, Plus, Trash2, X } from 'lucide-react';
import { linkFields } from '../../schema/bibtex.ts';
import { entrySchema, fieldMeta, type EntryField } from '../../schema/index.ts';
import {
  addButton, findPerson, joinAuthors, monthNames, monthOf, plain, readButtons, readNames, readPeople, removePapers, renameAuthor, sameName, setHomepage, setPaperField, setPaperSource, setPaperType, sourceOf, splitAuthors,
  venueOfKind, type Author, type Paper,
} from '../model/papers.ts';
import { joinBadges, splitBadges } from '../model/badges.ts';
import type { ProjectFiles } from '../model/project.ts';
import { CONFIG, tableOf, textOf } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import BadgesField from './BadgesField.tsx';
import Dialog, { Confirm } from './Dialog.tsx';
import { Field, LongText, More, Problems, Select, Switch, TextInput } from './controls.tsx';
import { LinkOrFile, PictureField } from './files.tsx';
import IconField, { IconPreview } from './IconField.tsx';
import Sortable from './Sortable.tsx';
import { placeId, useStudio } from './studio.ts';
import { optionName, type WordKey } from './words.ts';

interface PaperFormProps {
  page: string;
  file: string;
  paper: Paper;
}

const kinds = ['article', 'inproceedings', 'misc', 'incollection', 'book', 'phdthesis', 'mastersthesis', 'techreport', 'unpublished'];

/** What the venue is called */
const venueWords: Record<string, WordKey> = { journal: 'venue', booktitle: 'conference', publisher: 'publisher', school: 'school', institution: 'institution' };

const statuses = ['', 'accepted', 'under-review', 'submitted', 'in-preparation', 'draft'] as const;

/** Fields that the form has a place for. All others that the website knows are under "Details". */
const placed = new Set<string>(['title', 'author', 'year', 'month', 'status', 'selected', 'preview', 'description', 'abstract', 'pdfurl', 'eprinttype', 'id', 'badges', ...linkFields, ...Object.keys(venueWords)]);

export default function PaperForm({ page, file, paper }: PaperFormProps) {
  const { issues, locale, t, edit, reveal, show } = useStudio();
  const [deleting, setDeleting] = useState(false);
  const { fields, type } = paper;
  const own = issues.filter((issue) => issue.file === file && issue.entry === paper.key);
  const idOf = (field: string) => placeId({ file, paper: paper.index, field });
  const focus = (field: string) => () => reveal({ file, paper: paper.index, field });
  const set = (label: string, field: string, value: string, withUpload?: (files: ProjectFiles) => ProjectFiles) =>
    edit(label, (all) => setPaperField(withUpload ? withUpload(all) : all, file, paper, field, value), idOf(field));

  useEffect(() => reveal({ file, paper: paper.index, field: 'title' }), [reveal, file, paper.index]);

  const venue = venueOfKind(type);
  const venueWord = type === 'misc' ? 'appeared' : venueWords[venue];
  const changeKind = (next: string) =>
    edit(t('kind'), (all) => {
      const target = venueOfKind(next);
      const typed = setPaperType(all, file, paper, next);
      if (target === venue || !fields[venue] || fields[target]) return typed;
      // The name of a journal becomes that of a conference
      const { [venue]: value } = fields;
      const cleared = setPaperField(typed, file, paper, venue, '');
      return setPaperField(cleared, file, paper, target, value);
    });

  const details = Object.entries(entrySchema.shape).filter(([name, schema]) => !placed.has(name) && !fieldMeta(schema)?.movedTo);
  const isKnownStatus = statuses.some((status) => status === (fields.status ?? '').toLowerCase().replace(/[\s_]+/g, '-'));

  return (
    <div className="fields">
      <Problems issues={own} />
      <Field label={t('title')} htmlFor={idOf('title')}>
        <LongText id={idOf('title')} rows={1} value={fields.title ?? ''} onFocus={focus('title')} onChange={(value) => set(t('title'), 'title', value.replace(/\n/g, ' '))} />
      </Field>
      <Field label={t('authors')} htmlFor={idOf('author')}>
        <AuthorsEditor id={idOf('author')} value={fields.author ?? ''} onFocus={focus('author')} onChange={(value) => set(t('authors'), 'author', value)} />
      </Field>

      <div className="columns">
        <Field label={t('kind')} htmlFor={idOf('type')}>
          <Select id={idOf('type')} value={type} choices={kinds.map((value) => ({ value, name: optionName(value, locale) }))} onChange={changeKind} />
        </Field>
        {/* Some papers name it in the field of another kind */}
        {[venue, ...Object.keys(venueWords).filter((field) => field !== venue && fields[field] && !fields[venue])].map((field) => (
          <Field key={field} label={t(field === venue ? venueWord : venueWords[field])} htmlFor={idOf(field)}>
            <TextInput id={idOf(field)} value={fields[field] ?? ''} onFocus={focus('venue')} onChange={(value) => set(t(venueWords[field]), field, value)} />
          </Field>
        ))}
        <Field label={t('year')} htmlFor={idOf('year')}>
          <TextInput id={idOf('year')} value={fields.year ?? ''} onFocus={focus('year')} onChange={(value) => set(t('year'), 'year', value)} />
        </Field>
        <Field label={t('month')} htmlFor={idOf('month')}>
          <Select id={idOf('month')} value={monthNames[monthOf(fields.month) - 1] ?? ''} choices={[{ value: '', name: '' }, ...monthNames.map((value, index) => ({ value, name: new Date(2024, index).toLocaleString(locale, { month: 'long' }) }))]} onChange={(value) => set(t('month'), 'month', value)} />
        </Field>
      </div>

      <Field label={t('status')} htmlFor={idOf('status')}>
        <StatusField id={idOf('status')} value={fields.status ?? ''} isKnown={isKnownStatus} onChange={(value) => set(t('status'), 'status', value)} />
      </Field>
      <Field label={t('badges')} htmlFor={idOf('badges')}>
        <BadgesField id={idOf('badges')} value={splitBadges(fields.badges)} onChange={(names) => set(t('badges'), 'badges', joinBadges(names))} />
      </Field>
      <Switch id={idOf('selected')} label={t('notOnHome')} checked={['true', 'yes'].includes(fields.selected)} onChange={(checked) => set(t('notOnHome'), 'selected', checked ? 'true' : '')} />

      <ButtonsEditor page={page} file={file} paper={paper} />

      <div data-place={idOf('preview')}><Field label={t('previewPicture')}>
        <PictureField label={t('previewPicture')} folder="papers" value={fields.preview ?? ''} onFocus={focus('preview')} onChange={(value, withPicture) => set(t('previewPicture'), 'preview', value, withPicture)} />
      </Field></div>
      {(['description', 'abstract'] as const).map((name) => <EntryInput key={name} name={name} value={fields[name] ?? ''} id={idOf(name)} onFocus={focus(name)} onChange={(label, value) => set(label, name, value)} />)}

      <More label={t('details')}>
        {details.map(([name]) => <EntryInput key={name} name={name as EntryField} value={fields[name] ?? ''} id={idOf(name)} onChange={(label, value) => set(label, name, value)} />)}
        <BibtexSource file={file} paper={paper} />
      </More>

      <div><button type="button" className="quiet danger" onClick={() => setDeleting(true)}><Trash2 size={16} />{t('deletePaper')}</button></div>
      {deleting && (
        <Confirm
          title={t('deletePaper')}
          text={plain(fields.title)}
          action={t('deletePaper')}
          onAnswer={(yes) => {
            setDeleting(false);
            if (yes && edit(t('deleted', { what: plain(fields.title) }), (all) => removePapers(all, file, [paper.index]))) show({ kind: 'page', page });
          }}
        />
      )}
    </div>
  );
}

/** A field of the entry, with the words of the schema */
function EntryInput({ name, value, id, onChange, onFocus }: { name: EntryField; value: string; id: string; onChange: (label: string, value: string) => void; onFocus?: () => void }) {
  const { locale } = useStudio();
  const meta = fieldMeta(entrySchema.shape[name])!;
  const { title, description } = locale === 'zh' ? meta.zh : meta;
  const Input = meta.control === 'longtext' ? LongText : TextInput;
  return (
    <Field label={title} help={description} htmlFor={id}>
      <Input id={id} value={value} onFocus={onFocus} onChange={(next) => onChange(title, next)} />
    </Field>
  );
}

function StatusField({ id, value, isKnown, onChange }: { id: string; value: string; isKnown: boolean; onChange: (value: string) => void }) {
  const { t } = useStudio();
  const [own, setOwn] = useState(!isKnown);
  const known = value.toLowerCase().replace(/[\s_]+/g, '-');
  return (
    <div className="row">
      <Select
        id={id}
        value={own ? 'own' : known}
        choices={[...statuses.map((status) => ({ value: status, name: t(status || 'published') })), { value: 'own', name: t('ownWords') }]}
        onChange={(next) => {
          setOwn(next === 'own');
          if (next !== 'own') onChange(next);
        }}
      />
      {own && <TextInput label={t('ownWords')} value={value} onChange={onChange} />}
    </div>
  );
}

function AuthorsEditor({ id, value, onFocus, onChange }: { id: string; value: string; onFocus: () => void; onChange: (value: string) => boolean }) {
  const { files, t, edit } = useStudio();
  const [input, setInput] = useState('');
  const [linking, setLinking] = useState<number | null>(null);
  const authors = splitAuthors(value);
  const people = readPeople(files);
  const own = textOf(tableOf(readTable(files, CONFIG)?.author).name);
  const save = (next: Author[]) => onChange(joinAuthors(next));
  const change = (index: number, author: Partial<Author>) => save(authors.map((other, i) => (i === index ? { ...other, ...author } : other)));

  const add = (text = input) => {
    const names = readNames(text);
    if (names.length === 0 || save([...authors, ...names])) setInput('');
  };

  return (
    <div className="authors">
      <Sortable
        names={authors.map(({ name }) => name)}
        onMove={(from, to) => {
          const next = [...authors];
          next.splice(to, 0, ...next.splice(from, 1));
          return save(next);
        }}
      >
        {(index, handle) => {
          const author = authors[index];
          const isOwn = sameName(author.name, own);
          const homepage = findPerson(people, author.name)?.homepage;
          return (
            <>
              <div className="author">
                {handle}
                <span className="author-name">
                  <TextInput
                    id={`${id}/${index}`}
                    label={t('authorName', { name: author.name })}
                    value={author.name}
                    onFocus={onFocus}
                    onChange={(text) => {
                      const next = renameAuthor(author, text);
                      if (next) change(index, next);
                    }}
                  />
                  {isOwn && <small>{t('you')}</small>}
                </span>
                <button type="button" className="mark" aria-pressed={author.equal} title={t('equal')} aria-label={`${author.name}: ${t('equal')}`} onClick={() => change(index, { equal: !author.equal })}>#</button>
                <button type="button" className="mark" aria-pressed={author.corresponding} title={t('corresponding')} aria-label={`${author.name}: ${t('corresponding')}`} onClick={() => change(index, { corresponding: !author.corresponding })}>*</button>
                <button type="button" className="mark" disabled={isOwn} aria-pressed={Boolean(homepage)} title={t('homepage')} aria-label={t('homepageOf', { name: author.name })} onClick={() => setLinking(linking === index ? null : index)}><Link2 size={15} /></button>
                <button type="button" className="quiet square" aria-label={`${t('remove')}: ${author.name}`} onClick={() => save(authors.filter((_, i) => i !== index))}><X size={15} /></button>
              </div>
              {linking === index && (
                <div className="author-link">
                  <TextInput type="url" label={t('homepageOf', { name: author.name })} placeholder={t('homepageOf', { name: author.name })} value={homepage ?? ''} onChange={(address) => edit(t('homepage'), (all) => setHomepage(all, author.name, address), `homepage/${author.name}`)} />
                </div>
              )}
            </>
          );
        }}
      </Sortable>
      <div className="row">
        <input
          id={id}
          value={input}
          placeholder={t('addAuthors')}
          onChange={(event) => setInput(event.target.value)}
          onBlur={() => add()}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            add();
          }}
        />
      </div>
      <p className="note"># {t('equal')}, * {t('corresponding')}</p>
    </div>
  );
}

function ButtonsEditor({ page, file, paper }: PaperFormProps) {
  const { files, locale, t, edit, reveal } = useStudio();
  const [asked, setAsked] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const pageFile = `content/${page}.toml`;
  const own = readButtons(files, pageFile);
  const { fields } = paper;

  // An arXiv number can also stand in the fields of a preprint
  const isArxiv = /arxiv/i.test(`${fields.archiveprefix ?? ''}${fields.eprinttype ?? ''}`) && fields.eprint && !fields.arxiv;
  const all = [
    ...linkFields.filter((field) => field !== 'pdfurl').map((field) => {
      const meta = fieldMeta(entrySchema.shape[field])!;
      return { field: field === 'arxiv' && isArxiv ? 'eprint' : field as string, label: own.find((button) => button.field === field)?.label ?? (locale === 'zh' ? meta.zh.title : meta.title), icon: '' };
    }),
    ...own.filter((button) => !linkFields.some((field) => field === button.field)),
  ];
  const isShown = (field: string) => Boolean(fields[field]) || asked.includes(field);

  return (
    <fieldset className="group buttons-editor">
      <legend>{t('buttons')}</legend>
      <div className="fields">
        {all.filter(({ field }) => isShown(field)).map(({ field, label }) => {
          const id = placeId({ file, paper: paper.index, field });
          const save = (value: string, withUpload?: (files: ProjectFiles) => ProjectFiles) => {
            // The input stays when it is emptied
            if (!asked.includes(field)) setAsked([...asked, field]);
            edit(label, (every) => setPaperField(withUpload ? withUpload(every) : every, file, paper, field, value.trim()), id);
          };
          const isNumber = ['doi', 'arxiv', 'eprint'].includes(field);
          return (
            <Field key={field} label={label} htmlFor={id}>
              {isNumber ? <TextInput id={id} value={fields[field] ?? ''} onChange={(value) => save(value)} /> : <LinkOrFile id={id} label={label} folder={field} value={fields[field] ?? ''} onChange={save} onFocus={() => reveal({ file, paper: paper.index, field })} />}
            </Field>
          );
        })}
        <div className="chips">
          {all.filter(({ field }) => !isShown(field)).map(({ field, label, icon }) => (
            <button type="button" key={field} onClick={() => setAsked([...asked, field])}><Plus size={14} />{icon && <IconPreview value={icon} data={null} />}{label}</button>
          ))}
          <button type="button" className="quiet" onClick={() => setAdding(true)}><Plus size={14} />{t('addButton')}</button>
        </div>
      </div>
      {adding && (
        <NewButtonDialog
          onClose={() => setAdding(false)}
          onCreate={(label, icon, withPicture) => {
            let field = '';
            const added = edit(t('addButton'), (every) => {
              const result = addButton(withPicture ? withPicture(every) : every, pageFile, { label, icon }, [...Object.keys(entrySchema.shape), ...Object.keys(fields)]);
              field = result.field;
              return result.files;
            });
            if (added) setAsked([...asked, field]);
            setAdding(false);
          }}
        />
      )}
    </fieldset>
  );
}

function NewButtonDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (label: string, icon: string, withPicture?: (files: ProjectFiles) => ProjectFiles) => void }) {
  const { t } = useStudio();
  const [label, setLabel] = useState('');
  const [icon, setIcon] = useState<{ value: string; withPicture?: (files: ProjectFiles) => ProjectFiles }>({ value: '' });
  return (
    <Dialog title={t('ownButtonTitle')} onClose={onClose}>
      <div className="fields">
        <Field label={t('buttonText')} htmlFor="button-text"><input id="button-text" value={label} placeholder={t('buttonExample')} onChange={(event) => setLabel(event.target.value)} /></Field>
        <Field label={t('icon')}><IconField value={icon.value} onChange={(value, withPicture) => setIcon({ value, withPicture })} /></Field>
        <p className="note">{t('buttonNote')}</p>
      </div>
      <footer>
        <button type="button" onClick={onClose}>{t('cancel')}</button>
        <button type="button" className="main" disabled={!label.trim()} onClick={() => onCreate(label.trim(), icon.value, icon.withPicture)}>{t('add')}</button>
      </footer>
    </Dialog>
  );
}

/** The entry as text, for those who know BibTeX */
function BibtexSource({ file, paper }: Pick<PaperFormProps, 'file' | 'paper'>) {
  const { files, t, edit } = useStudio();
  const id = placeId({ file, paper: paper.index, field: 'source' });
  return (
    <Field label={t('bibtexSource')} htmlFor={id}>
      <LongText id={id} className="source" value={sourceOf(files.texts[file], paper.index)} onChange={(next) => edit(t('bibtexSource'), (all) => setPaperSource(all, file, paper.index, next), id)} />
    </Field>
  );
}
