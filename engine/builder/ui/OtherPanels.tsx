// The panels for everything that belongs to the whole website.
import { useState } from 'react';
import type { z } from 'zod';
import { Copy, Languages as LanguagesIcon, Trash2, Upload } from 'lucide-react';
import { translatedConfigSchema } from '../../schema/config.ts';
import { aboutSchema, configSchema, describeIssue, fieldMeta, unwrap } from '../../schema/index.ts';
import { readPapers } from '../model/papers.ts';
import { freePath, withFile } from '../model/project.ts';
import { addLanguage, CONFIG, languageNames, removeLanguage } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import { Field, More, Segments, Select } from './controls.tsx';
import { Confirm } from './Dialog.tsx';
import { DropZone, FileButton, FileTile, toSiteAddress, useUpload } from './files.tsx';
import { isDocument, isPicture } from './pictures.ts';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { useStudio } from './studio.ts';

/** Parts of the settings that have their place elsewhere */
const profileParts = ['author', 'social', 'links'];
const elsewhere = [...profileParts, 'i18n', 'navigation', 'sections', 'theme'];

/** The settings of the language that is being edited. Some exist only once. */
function useConfigFile() {
  const { files, language } = useStudio();
  const file = `${language.folder}/config.toml`;
  return { file, isBroken: readTable(files, file) === null };
}

export function ProfilePanel() {
  const { files, language, t } = useStudio();
  const { file, isBroken } = useConfigFile();
  const about = `${language.folder}/about.toml`;
  if (isBroken) return <SourceEditor file={file} />;

  const parts = profileParts.filter((name) => name in configSchema.shape) as Array<keyof typeof configSchema.shape>;
  return (
    <>
      <header className="panel-head"><h2>{t('profile')}</h2></header>
      <SchemaForm schema={configSchema.shape.author} file={file} path={['author']} />
      {!hasFile(files, about) && hasFile(files, 'content/about.toml') ? <NotTranslated names={['about.toml']} /> : readTable(files, about) && <SchemaForm schema={aboutSchema.shape.profile} file={about} path={['profile']} />}
      <SchemaForm schema={configSchema} file={file} only={parts.filter((name) => name !== 'author')} />
    </>
  );
}

export function SettingsPanel() {
  const { language, locale, t } = useStudio();
  const { file, isBroken } = useConfigFile();
  if (isBroken) return <SourceEditor file={file} />;

  // Some settings can be different in a translation, and the rest is set once
  const schemaHere = language.folder === 'content' ? configSchema : translatedConfigSchema;
  const others = Object.entries(schemaHere.shape as Record<string, z.ZodType>).filter(([name, schema]) => name !== 'site' && !elsewhere.includes(name) && !fieldMeta(schema)?.movedTo);
  return (
    <>
      <header className="panel-head"><h2>{t('settings')}</h2></header>
      <SchemaForm schema={unwrap(configSchema.shape.site)} file={file} path={['site']} />
      {others.map(([name, schema]) => {
        const meta = fieldMeta(schema)!;
        return <More key={name} label={locale === 'zh' ? meta.zh.title : meta.title}><SchemaForm schema={schemaHere} file={file} only={[name]} /></More>;
      })}
    </>
  );
}

export function LanguagesPanel() {
  const { files, languages, t, edit, tell, setLanguage } = useStudio();
  const [removing, setRemoving] = useState<string | null>(null);
  const others = Object.entries(languageNames).filter(([code]) => !languages.some((language) => language.code === code));
  if (readTable(files, CONFIG) === null) return <SourceEditor file={CONFIG} />;

  return (
    <>
      <header className="panel-head"><h2>{t('languages')}</h2></header>
      <p className="note">{t('languagesHelp')}</p>
      <ul className="rows">
        {languages.map(({ code, name, isDefault }) => (
          <li key={code}>
            <LanguagesIcon size={18} />
            <span>{name}{isDefault && <small>{t('mainLanguage')}</small>}</span>
            {!isDefault && <button type="button" className="quiet square" aria-label={`${t('delete')}: ${name}`} onClick={() => setRemoving(code)}><Trash2 size={16} /></button>}
          </li>
        ))}
      </ul>
      <Field label={t('addLanguage')} htmlFor="add-language">
        <Select
          id="add-language"
          value=""
          choices={[{ value: '', name: '' }, ...others.map(([value, name]) => ({ value, name }))]}
          onChange={(code) => {
            if (!edit(t('addedLanguage'), (all) => addLanguage(all, code))) return;
            setLanguage(code);
            tell(t('addedLanguage'));
          }}
        />
      </Field>
      {languages.length > 1 && <More><SchemaForm schema={configSchema.shape.i18n} file={CONFIG} path={['i18n']} skip={['enabled', 'locales', 'default_locale', 'fixed_locale']} /></More>}
      {removing && (
        <Confirm
          title={t('delete')}
          text={t('removeLanguageText', { what: languageNames[removing] ?? removing })}
          action={t('delete')}
          onAnswer={(yes) => {
            setRemoving(null);
            if (yes) edit(t('deleted', { what: languageNames[removing] ?? removing }), (all) => removeLanguage(all, removing));
          }}
        />
      )}
    </>
  );
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export function FilesPanel() {
  const { files, t, edit, tell } = useStudio();
  const [kind, setKind] = useState('all');
  const [deleting, setDeleting] = useState<string | null>(null);
  const prepare = useUpload();

  const everything = Object.values(files.texts).join('\n');
  // Content names some files without their folder, such as the PDF of a paper
  const isUsed = (path: string) => everything.includes(nameOf(path));
  // Others can be there for a service outside of the website, such as CNAME for a domain
  const isUnused = (path: string) => (isPicture(path) || isDocument(path)) && !isUsed(path);
  const paths = Object.keys(files.assets).filter((path) => (kind === 'pictures' ? isPicture(path) : kind === 'documents' ? !isPicture(path) : kind === 'unused' ? isUnused(path) : true)).sort();

  const take = async (file: File) => {
    const ready = await prepare(file);
    if (!ready) return;
    edit(t('uploaded', { what: ready.name }), (all) => withFile(all, freePath(all, isPicture(ready.name) ? 'public/images' : 'public/files', ready.name), ready.asset));
    tell(t('uploaded', { what: ready.name }));
  };
  const remove = (path: string) => edit(t('deleted', { what: nameOf(path) }), (all) => withFile(all, path, undefined));

  return (
    <DropZone onFile={take}>
      <header className="panel-head">
        <h2>{t('library')}</h2>
        <FileButton className="main" multiple onFile={take}><Upload size={16} />{t('upload')}</FileButton>
      </header>
      <Segments label={t('library')} value={kind} onChange={setKind} choices={(['all', 'pictures', 'documents', 'unused'] as const).map((value) => ({ value, name: t(value === 'all' ? 'allFiles' : value) }))} />
      {paths.length === 0 && <p className="note">{t('noFiles')}</p>}
      <ul className="library">
        {paths.map((path) => (
          <li key={path} className="tile" title={path}>
            <FileTile path={path} asset={files.assets[path]} />
            <div className="row">
              <button type="button" className="quiet square" title={t('copyAddress')} aria-label={`${t('copyAddress')}: ${path}`} onClick={() => navigator.clipboard.writeText(toSiteAddress(path)).then(() => tell(t('copied')))}><Copy size={15} /></button>
              <button type="button" className="quiet square" aria-label={`${t('delete')}: ${path}`} onClick={() => (isUnused(path) ? remove(path) : setDeleting(path))}><Trash2 size={15} /></button>
            </div>
          </li>
        ))}
      </ul>
      {deleting && (
        <Confirm
          title={t('delete')}
          text={t(isUsed(deleting) ? 'deleteUsed' : 'deleteOther', { what: nameOf(deleting) })}
          action={t('delete')}
          onAnswer={(yes) => {
            setDeleting(null);
            if (yes) remove(deleting);
          }}
        />
      )}
    </DropZone>
  );
}

export function ProblemsPanel() {
  const { files, issues, locale, t, goTo } = useStudio();
  const order = { error: 0, warning: 1, hint: 2 };
  const shown = [...issues].sort((a, b) => order[a.severity] - order[b.severity]);
  const [source, setSource] = useState<string | null>(null);

  if (source !== null && hasFile(files, source)) return <SourceEditor file={source} />;
  return (
    <>
      <header className="panel-head"><h2>{t('problems')}</h2></header>
      {shown.length === 0 && <p className="note">{t('noProblems')}</p>}
      <ul className="problems">
        {shown.map((issue, index) => (
          <li key={index}>
            <button
              type="button"
              data-severity={issue.severity}
              onClick={() => {
                const paper = issue.entry ? readPapers(files.texts[issue.file]).find(({ key }) => key === issue.entry) : undefined;
                if (paper) goTo({ file: issue.file, paper: paper.index });
                // Without a form for it, the file itself has to be corrected
                else if (/^(toml|bib|byte|unused)-/.test(issue.code)) setSource(issue.file);
                else goTo({ file: issue.file, path: issue.path, line: issue.line && issue.line - 1 });
              }}
            >
              <span>{describeIssue(issue, locale)}</span>
              <small>{issue.file}</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
