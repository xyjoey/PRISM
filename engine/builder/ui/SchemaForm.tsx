// Forms that are made from the schema, so that a new field of the website gets its input here by itself.
import { useState } from 'react';
import { ChevronDown, CopyPlus, Plus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import { fontList } from '../../schema/theme.ts';
import { fieldMeta, type FieldMeta, isNewsField, isShared, itemsSchema, newsSchema, type Path, unusedContent, unwrap } from '../../schema/index.ts';
import { nameIn, type ProjectFiles } from '../model/project.ts';
import { translatePost } from '../model/posts.ts';
import { CONFIG, fileOfSetting, listOf, setField, tableOf, textOf, translateFiles } from '../model/site.ts';
import { followPath, type Place } from '../model/places.ts';
import { duplicateItem } from '../model/duplicate.ts';
import { placesBefore } from '../model/follow.ts';
import { withLineEnds } from '../model/text-change.ts';
import { arrangeList, hasFile, isBorrowed, moved, readTable, removeEntry, setValue, shownFile, valueAt, writeText, type Data } from '../model/toml.ts';
import { isBlank } from '../../site/lib/translation.ts';
import BadgesField from './BadgesField.tsx';
import { Checks, Field, Lines, LongText, More, Percent, Problems, Segments, Select, Switch, TextInput } from './controls.tsx';
import DateField from './DateField.tsx';
import { PictureField } from './files.tsx';
import IconField from './IconField.tsx';
import { AccentChoice, ThemeChoice, themeColour } from './LookPanel.tsx';
import MarkdownEditor, { type WantedLine } from './MarkdownEditor.tsx';
import { AuthorsField, PapersField } from './PostFields.tsx';
import Sortable from './Sortable.tsx';
import { placeId, useStudio } from './studio.ts';
import TagsField from './TagsField.tsx';
import { exampleFor, languageIn, optionName } from './words.ts';

type Shape = Record<string, z.ZodType>;

/** Fields that work well without anybody ever looking at them */
const rare = new Set(['id', 'favicon', 'last_updated', 'location_url', 'limit', 'aliases', 'avatar_shape', 'avatar_position', 'avatar_link']);

/** Of the many places where people have a page, the ones that most academics use */
const common = new Set(['email', 'location', 'location_details', 'google_scholar', 'orcid', 'github', 'linkedin']);

/** Markdown that is only a line or two, and needs no toolbar, with its lines */
const short = new Map([['title', 1], ['subtitle', 1], ['institution', 1], ['description', 2]]);

/** Whether a field means something for this kind of section. */
const isFor = (field: z.ZodType, type: string) => !type || (fieldMeta(field)?.onlyFor?.includes(type) ?? true);

/** The kind of section that a form is about. A card or an entry does not say it itself, but the section or page around it does. */
export function kindOf(files: ProjectFiles, file: string, path: Path): string {
  const own = textOf(tableOf(shownAt(files, file, path)).type);
  if (own || typeof path.at(-1) !== 'number') return own;
  if (path.at(-2) === 'news') return 'list';
  const around = textOf(tableOf(shownAt(files, file, path.slice(0, -2))).type);
  return around === 'card' ? 'cards' : around;
}

/** The fields of a table. If there are several kinds of it, the one that fits the data. */
export function shapeOf(schema: z.ZodType, value: unknown): Shape {
  const inner = unwrap(schema);
  if (inner instanceof z.ZodObject) return inner.shape as Shape;
  if (inner instanceof z.ZodUnion) {
    const kinds = (inner.options as z.ZodType[]).filter((option) => unwrap(option) instanceof z.ZodObject);
    const type = tableOf(value).type;
    return shapeOf(kinds.find((kind) => shapeOf(kind, value).type?.safeParse(type).success) ?? kinds[0] ?? z.object({}), value);
  }
  return {};
}

const isTableSchema = (schema: z.ZodType) => {
  const inner = unwrap(schema);
  return inner instanceof z.ZodObject || (inner instanceof z.ZodUnion && (inner.options as z.ZodType[]).every((option) => unwrap(option) instanceof z.ZodObject));
};

/** Whether a field holds words that somebody writes, or a list of them */
function isTextOrTexts(schema: z.ZodType): boolean {
  const inner = unwrap(schema);
  return inner instanceof z.ZodArray ? isTextOrTexts(inner.element as z.ZodType) : inner instanceof z.ZodString || (inner instanceof z.ZodUnion && !isTableSchema(inner));
}

/** Fields that say something when they are empty: the usual folder, and the day of the build. A translation cannot do without them. */
const alwaysThere = new Set<unknown>(['source', 'last_updated']);

const originalOf = (file: string) => `content/${nameIn(file)}`;

/** What stands in for an empty field of a translation. The words of the website, and the title and summary of a post, are only right in their own language. */
function originalAt(files: ProjectFiles, file: string, path: Path): unknown {
  const isOwn = file.endsWith('.md') ? ['title', 'description'].includes(String(path[0])) : nameIn(file) === nameIn(CONFIG) && path[0] === 'text';
  // No part of an entry in a list comes from the main language either
  return isOwn || file === originalOf(file) || path.some((part) => typeof part === 'number') ? undefined : valueAt(readTable(files, originalOf(file)), path);
}

/** The way to the list that a place is in */
const toList = (path: Path) => path.slice(0, [...path, 0].findIndex((part) => typeof part === 'number'));

/** The links that the website shows in a translation without links of its own. The first change of them starts with a copy. */
function borrowedList(files: ProjectFiles, file: string, path: Path): unknown[] | undefined {
  if (!file.endsWith('.md') && nameIn(file) !== nameIn(CONFIG)) return undefined;
  const list = toList(path);
  const theirs = originalAt(files, file, list);
  return listOf(theirs).some((entry) => Object.keys(entry).length > 0) && isBorrowed(files, file, ...list) ? (theirs as unknown[]) : undefined;
}
const withOwnList = (files: ProjectFiles, file: string, path: Path) => {
  const list = borrowedList(files, file, path);
  return list ? setValue(files, file, toList(path), list) : files;
};
const shownAt = (files: ProjectFiles, file: string, path: Path) => {
  const list = toList(path);
  return valueAt(borrowedList(files, file, path) ?? valueAt(readTable(files, file), list), path.slice(list.length));
};

/** How to show and change one field of a TOML file or of a post. */
export function useField(file: string, path: Path) {
  const { files, issues, edit, language, locale, t } = useStudio();
  const value = path.length > 1 ? shownAt(files, file, path) : valueAt(readTable(files, file), path);
  const theirs = originalAt(files, file, path);
  const isLeftOut = value === false && !isBlank(theirs) && typeof theirs !== 'boolean';
  const original = isLeftOut ? undefined : theirs;
  const inherited = textOf(original);

  const change = (label: string, next: unknown, withPicture?: (files: ProjectFiles) => ProjectFiles) => {
    const isEmpty = next === '' || next === undefined;
    // An empty text keeps its line in the file, and with it the comments and the order. In a translation it would hide the original.
    const stored = !isEmpty ? next : next === '' && value !== undefined && theirs === undefined ? '' : undefined;
    if (isEmpty && value === undefined) return;
    edit(label, (all) => {
      // Other entries can come, go or move while a picture is made ready
      const now = followPath(files, all, file, path);
      return now ? setField(withOwnList(withPicture ? withPicture(all) : all, file, now.length > 1 ? now : []), file, now, stored) : all;
    }, `${file}/${path.join('/')}`);
  };

  const placeholder = isLeftOut ? t('hiddenHere', { language: languageIn(language, locale) }) : inherited || exampleFor(path, language.code.startsWith('zh') ? 'zh' : 'en');
  const own = issues.filter((issue) => issue.file === file && issue.path !== undefined && issue.path.slice(0, path.length).join('/') === path.join('/') && issue.path.length <= path.length + 1);
  /** For a list without its last entry, where the main language would stand in again */
  const none = isBlank(theirs) ? undefined : false;
  return { value, change, original, inherited, placeholder, none, issues: own };
}

/** Leaves something out of a translation that the main language has, and brings it back. */
function LeaveOut({ file, path }: { file: string; path: Path }) {
  const { files, language, languages, locale, t, edit } = useStudio();
  const value = valueAt(readTable(files, file), path);
  const original = originalAt(files, file, path);
  if (isBlank(original) || typeof original === 'boolean' || (value !== false && (!isBlank(value) || alwaysThere.has(path.at(-1))))) return null;
  const name = value === false ? t('likeMain', { main: languageIn(languages[0], locale) }) : t('hideHere', { language: languageIn(language, locale) });
  return <button type="button" className="quiet leave-out" onClick={() => edit(name, (all) => setValue(all, file, path, value === false ? undefined : false))}>{name}</button>;
}

/** Instead of the entries of a list without any, or of the fields of a block that a translation leaves out */
export function EmptyList({ file, path }: { file: string; path: Path }) {
  const { files, language, locale, t } = useStudio();
  const isLeftOut = valueAt(readTable(files, file), path) === false;
  return (
    <>
      <p className="note">{isLeftOut ? t('hiddenHere', { language: languageIn(language, locale) }) : t('emptyCards')}</p>
      <LeaveOut file={file} path={path} />
    </>
  );
}

const textsOf = (meta: FieldMeta | undefined, name: string, locale: 'en' | 'zh') => {
  const texts = locale === 'zh' ? meta?.zh : meta;
  return { label: texts?.title ?? name, help: texts?.description };
};

export interface FormProps {
  schema: z.ZodType;
  file: string;
  path?: Path;
  skip?: string[];
  only?: string[];
  /** What the website shows as long as a field is empty */
  hints?: Record<string, string>;
}

export default function SchemaForm({ schema, file, path = [], skip = [], only, hints }: FormProps) {
  const { files, locale } = useStudio();
  const value = shownAt(files, file, path);
  const type = kindOf(files, file, path);
  const unused = unusedContent(tableOf(value));
  const fields = Object.entries(shapeOf(schema, value)).filter(([name, field]) => isFor(field, type) && name !== unused && !skip.includes(name) && (!only || only.includes(name)) && !fieldMeta(field)?.movedTo && !(unwrap(field) instanceof z.ZodLiteral));
  // Decided once, so that a field stays in its place while somebody types in it
  const [filled] = useState(() => new Set(Object.keys(tableOf(value)).filter((name) => textOf(tableOf(value)[name]))));
  const isSection = path.at(-2) === 'sections';
  const hidden = fields.filter(([name]) => !only && (rare.has(name) || (isSection && name === 'description' && !filled.has(name)) || (path.at(-2) === 'news' && !isNewsField(name) && !filled.has(name)) || (path.at(-1) === 'social' && !common.has(name) && !filled.has(name))));
  if (value === false && !isBlank(originalAt(files, file, path))) {
    // A block inside another form has its name above it already
    const { label } = textsOf(schema instanceof z.ZodOptional ? fieldMeta(schema) : undefined, '', locale);
    return <div className="items">{label && <div className="items-head"><h3>{label}</h3></div>}<EmptyList file={file} path={path} /></div>;
  }
  if (value && typeof value !== 'object') return null;
  const render = ([name, field]: [string, z.ZodType]) => <SchemaField key={name} name={name} schema={field} file={fileOfSetting(file, [...path, name])} path={[...path, name]} hint={hints?.[name]} />;

  return (
    <div className="fields">
      {fields.filter((field) => !hidden.includes(field)).map(render)}
      {hidden.length > 0 && <More>{hidden.map(render)}</More>}
    </div>
  );
}

interface SchemaFieldProps {
  name: string;
  schema: z.ZodType;
  file: string;
  path: Path;
  hint?: string;
}

/** A field that a click in the preview can find, also when it is a picture or a choice and not a text. */
function SchemaField(props: SchemaFieldProps) {
  const { languages, t } = useStudio();
  const { schema, file, path } = props;
  // A group of such settings says it once, above all of them
  const isAlone = file === CONFIG && languages.length > 1 && isShared(path) && !isShared(path.slice(0, 1));
  return (
    <div className="schema-field" data-place={placeId(props)}>
      <SchemaControl {...props} />
      {schema instanceof z.ZodOptional && isTextOrTexts(schema) && <LeaveOut file={file} path={path} />}
      {isAlone && <p className="note">{t('sharedSettings')}</p>}
    </div>
  );
}

function SchemaControl({ name, schema, file, path, hint }: SchemaFieldProps) {
  const { files, locale, t, reveal } = useStudio();
  const { value, change, original, inherited, placeholder: example, none, issues } = useField(file, path);
  const placeholder = example || hint;
  const meta = fieldMeta(schema);
  const { label, help } = textsOf(meta, name, locale);
  const inner = unwrap(schema);
  const id = placeId({ file, path });
  const shared = { id, onFocus: () => reveal({ file, path }) };

  if (inner instanceof z.ZodBoolean) return <Switch id={id} label={label} help={help} checked={(value ?? original ?? meta?.usual) === true} onChange={(checked) => {
    change(label, checked);
    shared.onFocus();
  }} />;
  if (meta?.control === 'theme') return <Field label={label} help={help} issues={issues}><ThemeChoice value={textOf(value)} onChange={(next) => change(label, next)} /></Field>;
  if (name === 'width' && path[0] !== 'theme') {
    // Sections are as wide as the page if nobody says anything. Cards and pictures follow the columns.
    const isSection = path.at(-3) === 'sections';
    const choices = [...(isSection ? [] : [{ value: '', name: t('widthByColumns') }]), { value: isSection ? '' : 'full', name: t('widthFull') }, { value: 'half', name: t('widthHalf') }];
    const chosen = isSection && value === 'full' ? '' : textOf(value);
    return <Field label={label} help={help} issues={issues}><Segments label={label} value={chosen} choices={choices} onChange={(next) => change(label, next || undefined)} /></Field>;
  }
  if (inner instanceof z.ZodEnum) {
    const nameOf = (option: string) => (meta?.control === 'font' && fontList.find(({ name: font }) => font === option)?.title[locale]) || optionName(option, locale, name);
    const choices = (inner.options as string[]).map((option) => ({ value: option, name: nameOf(option) }));
    const ofTheme = path[0] === 'theme' && name !== 'mode';
    return (
      <Field label={label} issues={issues} htmlFor={id}>
        <Select {...shared} value={textOf(value ?? original)} choices={[...(ofTheme || (schema instanceof z.ZodOptional && !textOf(value ?? original)) ? [{ value: '', name: t(ofTheme ? 'likeTheme' : 'usual') }] : []), ...choices]} onChange={(next) => change(label, next || undefined)} />
      </Field>
    );
  }
  if (isTableSchema(inner)) {
    return (
      <fieldset className="group">
        <legend>{label}</legend>
        <SchemaForm schema={inner} file={file} path={path} />
      </fieldset>
    );
  }
  if (inner instanceof z.ZodArray) {
    const element = inner.element as z.ZodType;
    if (isTableSchema(element)) return <ItemsEditor schema={element} file={file} path={path} label={label} />;
    if (unwrap(element) instanceof z.ZodUnknown) return null;
    if (unwrap(element) instanceof z.ZodEnum) {
      const options = (unwrap(element) as z.ZodEnum).options as string[];
      const theirs = originalAt(files, file, path);
      const usual = options.filter((option) => [Array.isArray(theirs) ? theirs : meta?.usual].flat().includes(option));
      const chosen = Array.isArray(value) ? value : value === false ? [] : usual;
      const choose = (option: string) => {
        const next = options.filter((each) => (each === option) !== chosen.includes(each));
        change(label, next.join() === usual.join() ? undefined : next.length === 0 ? (none ?? []) : next);
      };
      return <Field label={label} issues={issues}><Checks label={label} value={chosen} choices={options.map((option) => ({ value: option, name: optionName(option, locale, name) }))} onChange={choose} /></Field>;
    }
    const isNumber = unwrap(element) instanceof z.ZodNumber;
    const linesOf = (list: unknown) => (Array.isArray(list) ? list.map(textOf) : [textOf(list)].filter(Boolean));
    const lines = linesOf(value);
    const theirs = linesOf(original);
    const Chosen = { tags: TagsField, authors: AuthorsField, papers: PapersField }[name];
    if (Chosen) return <Field label={label} help={name === 'papers' ? undefined : help} issues={issues} htmlFor={id}><Chosen {...shared} value={lines} placeholder={theirs.join(t('listSign')) || undefined} onChange={(next) => change(label, next.length === 0 ? none : next)} /></Field>;
    if (name === 'badges') return <Field label={label} issues={issues} htmlFor={id}><BadgesField id={id} value={isBlank(value) ? theirs : lines} onChange={(next) => change(label, next.length === 0 ? none : next)} /></Field>;
    return (
      <Field label={label} help={`${help ? `${help} ` : ''}${t('onePerLine')}${locale === 'zh' ? '。' : '.'}`} issues={issues} htmlFor={id}>
        <Lines {...shared} value={lines} placeholder={theirs.join('\n') || placeholder} onChange={(next) => change(label, next.length === 0 ? undefined : isNumber ? next.map(Number).filter(Number.isFinite) : next)} />
      </Field>
    );
  }
  if (inner instanceof z.ZodRecord) {
    if (unwrap(inner.valueType as z.ZodType) instanceof z.ZodUnknown) return null;
    return (
      <Field label={label} help={help}>
        {Object.entries(tableOf(value)).map(([key, item]) => (
          <div className="pair" key={key}>
            <span>{key}</span>
            <PairInput file={file} path={[...path, key]} label={`${label}: ${key}`} value={textOf(item)} />
          </div>
        ))}
      </Field>
    );
  }
  if (meta?.percent) {
    // Like the website, which takes the usual size instead of anything that is no number
    const size = [isBlank(value) ? original : value].map((number) => (typeof number === 'number' ? number : 100))[0];
    return (
      <Field label={label} help={help} issues={issues} htmlFor={id}>
        <Percent {...shared} value={Math.min(Math.max(size, meta.percent[0]), meta.percent[1])} range={meta.percent} onChange={(next) => change(label, next)} />
      </Field>
    );
  }
  if (inner instanceof z.ZodNumber) {
    return (
      <Field label={label} help={help} issues={issues} htmlFor={id}>
        <TextInput {...shared} type="number" value={textOf(value)} placeholder={inherited} onChange={(text) => change(label, text.trim() === '' || Number.isNaN(Number(text)) ? undefined : Number(text))} />
      </Field>
    );
  }

  const text = textOf(value);
  switch (meta?.control as string | undefined) {
    case 'markdown':
      if (short.has(name) || path[0] === 'footer') return <Field label={label} help={help} issues={issues} htmlFor={id}><LongText {...shared} rows={short.get(name) ?? 2} value={text} placeholder={placeholder} onChange={(next) => change(label, next)} /></Field>;
      return <Field label={label} issues={issues} htmlFor={id}><MarkdownEditor {...shared} label={label} rows={3} value={text} placeholder={placeholder} onChange={(next, withPicture) => change(label, next, withPicture)} /></Field>;
    case 'image':
      return <Field label={label} issues={issues}><PictureField label={label} value={text} inherited={inherited} square={name === 'avatar'} onFocus={shared.onFocus} onChange={(next, withPicture) => change(label, next, withPicture)} /></Field>;
    case 'icon':
      return <Field label={label} issues={issues}><IconField value={text} onChange={(next, withPicture) => change(label, next, withPicture)} /></Field>;
    case 'color':
      return (
        <Field label={label} help={help} issues={issues} htmlFor={id}>
          {name === 'accent' && <AccentChoice value={text} onChange={(next) => change(label, next)} />}
          <div className="row">
            <input type="color" aria-label={label} value={/^#[\da-f]{6}$/i.test(text) ? text : themeColour(tableOf(readTable(files, CONFIG)?.theme), path) ?? '#808080'} onChange={(event) => change(label, event.target.value)} />
            <TextInput {...shared} value={text} placeholder="#1e5aa8" onChange={(next) => change(label, next)} />
          </div>
        </Field>
      );
    case 'html':
      return <Field label={label} help={help} issues={issues} htmlFor={id}><LongText {...shared} className="source" value={text} onChange={(next) => change(label, next)} /></Field>;
    case 'file':
      if (!/^$|\.(md|toml|bib)$/.test(text)) return <Field label={label} help={help} issues={issues} htmlFor={id}><TextInput {...shared} value={text} onChange={(next) => change(label, next)} /></Field>;
      return <SourceField file={file} source={text || inherited} issues={issues.length > 0 && !hasFile(files, `content/${text}`) ? <Problems issues={issues} /> : null} />;
    case 'date':
      // Only posts have the date of a day. Elsewhere it is often a month or a time from one year to another.
      if (file.endsWith('.md')) return <Field label={label} help={help} issues={issues} htmlFor={id}><DateField {...shared} value={text || inherited} onChange={(next) => change(label, next)} /></Field>;
      return <Field label={label} help={help} issues={issues} htmlFor={id}><TextInput {...shared} value={text} placeholder={placeholder} onChange={(next) => change(label, next)} /></Field>;
    case 'longtext':
      return <Field label={label} help={help} issues={issues} htmlFor={id}><LongText {...shared} value={text} placeholder={placeholder} onChange={(next) => change(label, next)} /></Field>;
    default:
      return <Field label={label} help={help} issues={issues} htmlFor={id}><TextInput {...shared} type={meta?.control === 'link' ? 'url' : meta?.control === 'email' ? 'email' : 'text'} value={text} placeholder={placeholder} onChange={(next) => change(label, next)} /></Field>;
  }
}

function PairInput({ file, path, label, value }: { file: string; path: Path; label: string; value: string }) {
  const { edit } = useStudio();
  return <TextInput value={value} label={label} onChange={(next) => edit(label, (all) => setValue(all, file, path, next), `${file}/${path.join('/')}`)} />;
}

/** Instead of the name of a file, its content: a text, or a list such as the news. */
function SourceField({ file, source, issues }: { file: string; source: string; issues: React.ReactNode }) {
  const { files, languages, locale, t, edit, reveal, show, wanted } = useStudio();
  const folder = file.slice(0, file.indexOf('/'));
  const own = `${folder}/${source}`;

  if (!source) return issues;
  if (source.endsWith('.bib')) return <div className="row"><button type="button" onClick={() => show({ kind: 'page', page: 'publications' })}>{t('editPapers')}</button></div>;
  if (source.endsWith('.toml')) return isBorrowed(files, own) ? <NotTranslated names={[source]} /> : <SchemaForm schema={'items' in (readTable(files, own) ?? {}) ? itemsSchema : newsSchema} file={own} />;

  const text = files.texts[shownFile(files, folder, source)] ?? '';
  return (
    <Field label={t('text')} htmlFor={placeId({ file: own })} extra={isBorrowed(files, own) && <small className="note">{t('untilTranslated', { main: languageIn(languages[0], locale) })}</small>}>
      <MarkdownEditor
        id={placeId({ file: own })}
        label={t('text')}
        value={text}
        wanted={wanted?.file === own && wanted.line !== undefined ? (wanted as WantedLine) : undefined}
        onLine={(line, isTyping) => reveal({ file: own, line }, isTyping)}
        onChange={(next, withPicture) => edit(t('text'), (all) => writeText(withPicture ? withPicture(all) : all, own, withLineEnds(next, text)), own)}
      />
      {issues}
    </Field>
  );
}

/** Offers a copy of files, or of one list in a file, as the start of a translation. */
export function NotTranslated({ names, list, isPost }: { names: string[]; list?: string; isPost?: boolean }) {
  const { files, t, edit, language, languages, locale } = useStudio();
  // A post can have started in any language
  const source = languages.find(({ folder }) => folder !== language.folder && hasFile(files, `${folder}/${names[0]}`)) ?? languages[0];
  const main = languageIn(source, locale);
  const from = hasFile(files, `${source.folder}/${names[0]}`) ? source.folder : 'content';
  const start = (all: ProjectFiles) => {
    if (list) return setValue(all, `${language.folder}/${names[0]}`, [list], readTable(all, `content/${names[0]}`)?.[list]);
    return isPost ? translatePost(all, names[0], language.folder, from) : translateFiles(all, names, language.folder, from);
  };
  return (
    <div className="empty-state">
      <p>{t(isPost ? 'postNotTranslated' : 'notTranslated', { language: languageIn(language, locale), main })}</p>
      <button type="button" className="main" onClick={() => edit(t('translated'), start)}>{t('translate', { main })}</button>
      {list && <LeaveOut file={`${language.folder}/${names[0]}`} path={[list]} />}
    </div>
  );
}

/** Markdown as words, for the short line of an entry */
const wordsOf = (text: string) => text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/(\*\*|[*`])(\S(?:.*?\S)?)\1/g, '$2');

const summaryOf = (item: Data) => {
  const [title, ...rest] = ['title', 'label', 'name', 'content', 'subtitle', 'date', 'url'].map((name) => (name === 'content' ? wordsOf(textOf(item[name])) : textOf(item[name]))).filter(Boolean);
  return { title: title ?? '', detail: rest.at(textOf(item.date) ? rest.indexOf(textOf(item.date)) : 0) ?? '' };
};

interface ItemsEditorProps {
  schema: z.ZodType;
  file: string;
  path: Path;
  label: string;
}

/** A list of blocks, such as the cards of a page. One is open at a time. */
export function ItemsEditor({ schema, file, path, label }: ItemsEditorProps) {
  const { files, t, edit, goTo, reveal } = useStudio();
  const items = listOf(shownAt(files, file, path));
  const change = (name: string, arrange: (all: ProjectFiles) => ProjectFiles) => edit(name, (all) => arrange(withOwnList(all, file, path)));
  const { keys, open, setOpen } = useOpenItem(file, path);
  // Lists with dates start with the newest entry
  const addsFirst = 'date' in shapeOf(schema, {});
  const order = items.map((_, index) => index);

  const add = () => {
    // A block needs at least one line to be there
    const [first] = Object.keys(shapeOf(schema, {})).filter((name) => name !== 'type');
    const added = change(t('addItem'), (all) => arrangeList(all, file, path, addsFirst ? [{ [first]: '' }, ...order] : [...order, { [first]: '' }]));
    if (added) goTo({ file, path: [...path, addsFirst ? 0 : items.length, first] });
  };

  const list = String(path[0]);
  if (path.length === 1 && items.length === 0 && isBorrowed(files, file, list)) return <div className="items"><div className="items-head"><h3>{label}</h3></div><NotTranslated names={[nameIn(file)]} list={list} /></div>;

  return (
    <div className="items">
      <div className="items-head">
        <h3>{label}</h3>
        <button type="button" onClick={add}><Plus size={16} />{t('addItem')}</button>
      </div>
      {items.length === 0 && <EmptyList file={file} path={path} />}
      <Sortable
        names={items.map((item) => summaryOf(item).title)}
        keys={keys}
        onMove={(from, to) => change(label, (all) => arrangeList(all, file, path, moved(items.length, from, to)))}
      >
        {(index, handle) => {
          const { title, detail } = summaryOf(items[index]);
          const isOpen = open === index;
          return (
            <div className="item" data-open={isOpen ? '' : undefined} data-place={placeId({ file, path: [...path, index] })}>
              <div className="item-head">
                {handle}
                <button
                  type="button"
                  className="item-title"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpen(isOpen ? null : index);
                    if (!isOpen) reveal({ file, path: [...path, index] });
                  }}
                >
                  <span className={title ? undefined : 'empty'}>{title || t('untitled')}</span>
                  <small>{detail}</small>
                  <ChevronDown size={16} />
                </button>
                <button
                  type="button"
                  className="quiet square"
                  aria-label={`${t('delete')}: ${title || t('untitled')}`}
                  onClick={() => change(t('deleted', { what: title || t('untitled') }), (all) => removeEntry(all, file, path, index))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {isOpen && (
                <div className="item-body">
                  <SchemaForm schema={schema} file={file} path={[...path, index]} />
                  <button type="button" className="quiet copy" onClick={() => change(t('duplicated', { what: title || t('untitled') }), (all) => duplicateItem(all, file, path, index, items)) && goTo({ file, path: [...path, index + 1] })}><CopyPlus size={16} />{t('duplicate')}</button>
                </div>
              )}
            </div>
          );
        }}
      </Sortable>
    </div>
  );
}

/**
 * Which item of a list is open. It stays open when others come, go or move, and closes when it is gone itself. `keys` are
 * the names that the items keep while the list is shown.
 */
export function useOpenItem(file: string, path: Path): { keys: number[]; open: number | null; setOpen: (index: number | null) => void } {
  const { files, wanted } = useStudio();
  const list = shownAt(files, file, path);
  const items = listOf(list);
  const [known, setKnown] = useState(() => ({ list, items, keys: [...items.keys()], count: items.length }));
  const [openKey, setOpenKey] = useState<number>();
  const [answered, setAnswered] = useState<Place>();

  let { keys } = known;
  if (known.list !== list) {
    let { count } = known;
    keys = placesBefore(known.items, items).map((place) => (place < 0 ? count++ : known.keys[place]));
    setKnown({ list, items, keys, count });
  }

  // Opens the one that holds the place that was asked for, or that shows its file
  if (wanted && wanted !== answered) {
    setAnswered(wanted);
    const isHere = wanted.file === file && path.every((part, index) => wanted.path?.[index] === part);
    const index = isHere ? wanted.path?.[path.length] : items.findIndex(({ source }) => source && wanted.file.endsWith(`/${textOf(source)}`));
    if (typeof index === 'number' && index >= 0) setOpenKey(keys[index]);
  }

  const open = openKey === undefined ? -1 : keys.indexOf(openKey);
  return { keys, open: open < 0 ? null : open, setOpen: (index) => setOpenKey(index === null ? undefined : keys[index]) };
}
