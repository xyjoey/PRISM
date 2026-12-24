import { useState, type ReactNode } from 'react';
import { ChevronDown, CopyPlus, Eye, EyeOff, Link2, Plus, Trash2 } from 'lucide-react';
import { z } from 'zod';
import * as schemas from '../../schema/index.ts';
import { aboutSchema, configSchema, pageSchemas, pageTypes, unwrap, type PageType } from '../../schema/index.ts';
import { canDuplicate, duplicatePage, duplicateSection } from '../model/duplicate.ts';
import { newPageAddress, renamePageAddress } from '../model/rename.ts';
import { addSection, arrangeSections, blogFolder, CONFIG, createPage, HOME, listOf, othersWithSection, pagesOf, removePage, removeSection, renamePage, setHidden, textOf, type Page } from '../model/site.ts';
import { hasFile, isBorrowed, moved, readTable } from '../model/toml.ts';
import ActionsMenu from './ActionsMenu.tsx';
import Dialog from './Dialog.tsx';
import ExamplesNotice from './ExamplesNotice.tsx';
import { Field, More, TextInput } from './controls.tsx';
import { AddressDialog } from './ManageDialogs.tsx';
import NextSteps from './NextSteps.tsx';
import { DeletePages } from './PagesPanel.tsx';
import SchemaForm, { EmptyList, NotTranslated, shapeOf, useOpenItem } from './SchemaForm.tsx';
import Sortable from './Sortable.tsx';
import SourceEditor from './SourceEditor.tsx';
import { copyName, placeId, useStudio } from './studio.ts';
import PostsEditor from './PostsEditor.tsx';
import { languageIn, optionName } from './words.ts';

/** Known only if the website can hide pages. */
const canHide = 'hidden' in shapeOf((unwrap(configSchema.shape.navigation) as z.ZodArray<z.ZodObject>).element, {});

/** Known only if the website can have a blog. */
const { postSchema } = schemas as { postSchema?: z.ZodType };

export default function PagePanel({ page }: { page: Page }) {
  const { files, language, readOnly, t, edit, editMany, show, tell } = useStudio();
  const [asking, setAsking] = useState<'address' | 'delete' | null>(null);
  const file = `${language.folder}/${page.name}.toml`;
  const original = `content/${page.name}.toml`;
  const exists = hasFile(files, file) || hasFile(files, original);

  const duplicate = () => {
    let copy = '';
    const isDone = edit(t('duplicated', { what: page.title }), (all) => {
      const result = duplicatePage(all, page, copyName);
      copy = result.name;
      return result.files;
    });
    if (!isDone) return;
    show({ kind: 'page', page: copy });
    tell(t('duplicatedHidden'));
  };
  const changeAddress = (address: string) => {
    if (editMany(t('changeAddress'), (all) => renamePageAddress(all, page.name, address, readOnly), t('newAddress', { address }))) show({ kind: 'page', page: address });
  };
  const actions = [
    ...(canDuplicate(page) ? [{ name: t('duplicate'), icon: CopyPlus, run: duplicate }] : []),
    ...(exists ? [{ name: t('changeAddress'), icon: Link2, run: () => setAsking('address') }] : []),
  ];

  const isReadable = hasFile(files, file) && readTable(files, file) !== null;
  const isBlog = page.type === 'blog' && postSchema !== undefined && isReadable;
  const head = (
    <header className="panel-head">
      <h2>{page.title}</h2>
      {!page.isHome && (
        <div className="row">
          {canHide && <button type="button" className="quiet" onClick={() => edit(t(page.hidden ? 'showPage' : 'hidePage'), (all) => setHidden(all, page.index, !page.hidden))}>{page.hidden ? <Eye size={16} /> : <EyeOff size={16} />}{t(page.hidden ? 'showPage' : 'hidePage')}</button>}
          <button type="button" className="quiet" onClick={() => setAsking('delete')}><Trash2 size={16} />{t('deletePage')}</button>
          {actions.length > 0 && <ActionsMenu actions={actions} />}
        </div>
      )}
    </header>
  );

  return (
    <>
      {!isBlog && head}
      {!exists ? <MissingPage page={page} /> : isBorrowed(files, file) || !hasFile(files, file) ? <NotTranslated names={[`${page.name}.toml`]} /> : !isReadable ? <SourceEditor file={file} /> : <PageContent page={page} file={file} head={head} />}

      {asking === 'address' && <AddressDialog address={page.name} addressFor={(typed) => newPageAddress(files, page.name, typed)} onSave={changeAddress} onClose={() => setAsking(null)} />}
      {asking === 'delete' && <DeletePage page={page} onClose={() => setAsking(null)} />}
    </>
  );
}

function DeletePage({ page, onClose }: { page: Page; onClose: () => void }) {
  const { t, edit, show, tell } = useStudio();
  return (
    <DeletePages
      pages={[page]}
      onAnswer={(yes) => {
        onClose();
        const message = t('deleted', { what: page.title });
        if (!yes || !edit(message, (all) => removePage(all, page.index))) return;
        show({ kind: 'page', page: HOME });
        tell(message);
      }}
    />
  );
}

/** For a menu entry that leads to no page. */
function MissingPage({ page }: { page: Page }) {
  const { files, languages, locale, t, edit } = useStudio();
  const titles = Object.fromEntries(languages.map((language) => [language.code, pagesOf(files, language).find(({ name }) => name === page.name)?.title ?? page.title]));

  return (
    <div className="fields">
      <p>{t('pageMissing')}</p>
      <div className="choices">
        {pageTypes.map((type) => (
          <button type="button" key={type} onClick={() => edit(t('createPage'), (all) => createPage(all, { name: page.name, type, titles }))}>
            {(type as string) === 'page' ? t('sections') : optionName(type, locale)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** `head` is left to a blog, because an open post has a head of its own. */
function PageContent({ page, file, head }: { page: Page; file: string; head: ReactNode }) {
  const { files, language, t, edit } = useStudio();
  const schema = page.isHome ? aboutSchema : pageSchemas[page.type as PageType];
  const name = (
    <Field label={t('menuName')} htmlFor="menu-name">
      <TextInput id="menu-name" value={page.title} onChange={(title) => edit(t('menuName'), (all) => renamePage(all, page.index, language, title), `menu/${page.index}`)} />
    </Field>
  );

  if (!schema) return <SourceEditor file={file} />;
  const list = shapeOf(schema, {}).sections;
  const sections = list && <SectionsEditor page={page.name} file={file} schema={list} />;
  // Other pages have content of their own, and sections below it
  const hasSectionsFirst = page.isHome || page.type === 'page';
  // Buttons work for all papers, so they have one place: the page of the papers, if there is one
  const hasPapersPage = pagesOf(files, language).some(({ type }) => type === 'publication');
  const fields = (
    <>
      {page.isHome ? <NextSteps /> : <div className="fields">{name}</div>}
      {hasSectionsFirst && sections}
      {/* The title of the home page is only a note in the file, and its profile has a place of its own */}
      <SchemaForm schema={schema} file={file} skip={['sections', ...(page.isHome ? ['title', 'profile'] : []), ...(hasPapersPage && page.type !== 'publication' ? ['buttons'] : [])]} />
      {!hasSectionsFirst && sections}
    </>
  );
  if (page.type === 'blog' && postSchema) {
    return (
      <PostsEditor schema={postSchema} page={page.name} folder={blogFolder(files, page.name)} head={head}>
        <More label={t('pageSettings')}>
          {name}
          <SchemaForm schema={schema} file={file} skip={['sections', 'source', 'buttons']} />
          <More><SchemaForm schema={schema} file={file} only={['source']} /></More>
        </More>
        {sections}
      </PostsEditor>
    );
  }
  return (
    <>
      <ExamplesNotice file={file} />
      {fields}
    </>
  );
}

function SectionsEditor({ page, file, schema }: { page: string; file: string; schema: z.ZodType }) {
  const { files, language, locale, t, edit, goTo, reveal } = useStudio();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [open, setOpen] = useOpenItem(file, ['sections']);
  const sections = listOf(readTable(files, file)?.sections);
  const element = (unwrap(schema) as z.ZodArray<z.ZodType>).element;
  const nameOf = (index: number) => textOf(sections[index].title) || optionName(textOf(sections[index].type), locale);
  const remove = (index: number, onlyHere?: boolean) => {
    setDeleting(null);
    if (edit(t('deleted', { what: nameOf(index) }), (all) => removeSection(all, page, language.folder, index, onlyHere))) setOpen(null);
  };
  if (isBorrowed(files, file, 'sections')) return <div className="items"><div className="items-head"><h3>{t('sections')}</h3></div><NotTranslated names={[`${page}.toml`]} list="sections" /></div>;

  return (
    <div className="items">
      <div className="items-head">
        <h3>{t('sections')}</h3>
        <button type="button" onClick={() => setAdding(true)}><Plus size={16} />{t('addSection')}</button>
      </div>
      {sections.length === 0 && <EmptyList file={file} path={['sections']} label={t('sections')} />}
      <Sortable
        names={sections.map((_, index) => nameOf(index))}
        onMove={(from, to) => {
          if (!edit(t('sections'), (all) => arrangeSections(all, page, language.folder, moved(sections.length, from, to)))) return false;
          if (open !== null) setOpen(moved(sections.length, from, to).indexOf(open));
          return true;
        }}
      >
        {(index, handle) => {
          const type = textOf(sections[index].type);
          const isOpen = open === index;
          return (
            <div className="item" data-open={isOpen ? '' : undefined} data-place={placeId({ file, path: ['sections', index] })}>
              <div className="item-head">
                {handle}
                <button
                  type="button"
                  className="item-title"
                  aria-expanded={isOpen}
                  onClick={() => {
                    setOpen(isOpen ? null : index);
                    if (!isOpen) reveal({ file, path: ['sections', index, 'title'] });
                  }}
                >
                  <span>{nameOf(index)}</span>
                  <small>{optionName(type, locale)}</small>
                  <ChevronDown size={16} />
                </button>
                <button type="button" className="quiet square" aria-label={`${t('delete')}: ${nameOf(index)}`} onClick={() => (othersWithSection(files, page, language.folder, index).length > 0 ? setDeleting(index) : remove(index))}>
                  <Trash2 size={16} />
                </button>
              </div>
              {isOpen && (
                <div className="item-body">
                  <SchemaForm schema={element} file={file} path={['sections', index]} skip={['type']} />
                  <button type="button" className="quiet copy" onClick={() => edit(t('duplicated', { what: nameOf(index) }), (all) => duplicateSection(all, page, language.folder, index, copyName)) && setOpen(index + 1)}><CopyPlus size={16} />{t('duplicate')}</button>
                </div>
              )}
            </div>
          );
        }}
      </Sortable>
      {deleting !== null && (
        <Dialog title={t('deleteWhat', { what: t('quoted', { what: nameOf(deleting) }) })} onClose={() => setDeleting(null)}>
          <p>{t('sectionElsewhere', { languages: othersWithSection(files, page, language.folder, deleting).map((other) => languageIn(other, locale)).join(t('listSign')) })}</p>
          <p className="note">{t('deleteManyText')}</p>
          <footer>
            <button type="button" onClick={() => setDeleting(null)}>{t('cancel')}</button>
            <button type="button" className="danger" onClick={() => remove(deleting, true)}>{t('onlyInOne', { language: languageIn(language, locale) })}</button>
            <button type="button" className="danger" onClick={() => remove(deleting)}>{t('inAllLanguages')}</button>
          </footer>
        </Dialog>
      )}
      {adding && (
        <Dialog title={t('addSection')} onClose={() => setAdding(false)}>
          <div className="choices">
            {kindsOf(element).filter((type) => type !== 'custom').map((type) => (
              <button
                type="button"
                key={type}
                onClick={() => {
                  setAdding(false);
                  if (edit(t('addSection'), (all) => addSection(all, page, language.folder, type))) goTo({ file, path: ['sections', sections.length, 'title'] });
                }}
              >
                {optionName(type, locale)}
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** Every kind of section that the schema knows */
function kindsOf(schema: z.ZodType): string[] {
  const inner = unwrap(schema);
  const shapes = inner instanceof z.ZodUnion ? (inner.options as z.ZodType[]).map((option) => shapeOf(option, {})) : [shapeOf(inner, {})];
  return shapes.flatMap(({ type }) => {
    const field = type && unwrap(type);
    if (field instanceof z.ZodEnum) return field.options as string[];
    return field instanceof z.ZodLiteral ? [...field.values].map(String) : [];
  });
}

/** A menu entry that leads to a file or another website */
export function LinkPanel({ index }: { index: number }) {
  const { files, language, t, edit } = useStudio();
  const [isAsking, setAsking] = useState(false);
  const page = pagesOf(files, language).find((entry) => entry.index === index);
  if (!page) return null;
  const navigation = (unwrap(configSchema.shape.navigation) as z.ZodArray<z.ZodType>).element;

  return (
    <>
      <header className="panel-head">
        <h2>{page.title}</h2>
        <button type="button" className="quiet" onClick={() => setAsking(true)}><Trash2 size={16} />{t('delete')}</button>
      </header>
      <div className="fields">
        <Field label={t('menuName')} htmlFor="menu-name">
          <TextInput id="menu-name" value={page.title} onChange={(title) => edit(t('menuName'), (all) => renamePage(all, index, language, title), `menu/${index}`)} />
        </Field>
      </div>
      <SchemaForm schema={navigation} file={CONFIG} path={['navigation', index]} skip={['title', 'type', 'target', 'hidden']} />
      {isAsking && <DeletePage page={page} onClose={() => setAsking(false)} />}
    </>
  );
}
