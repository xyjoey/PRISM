// The panels for everything that belongs to the whole website.
import { useState } from 'react';
import type { z } from 'zod';
import { Languages as LanguagesIcon, Trash2 } from 'lucide-react';
import { labelOf } from '../../site/lib/i18n/config.ts';
import { translatedConfigSchema } from '../../schema/config.ts';
import { aboutSchema, configSchema, fieldMeta, unwrap } from '../../schema/index.ts';
import { paperAt, readPapers } from '../model/papers.ts';
import { advice } from '../model/advice.ts';
import { addLanguage, CONFIG, removeLanguage, usualLanguages } from '../model/site.ts';
import { hasFile, readTable } from '../model/toml.ts';
import { Field, More, Select } from './controls.tsx';
import { Confirm } from './Dialog.tsx';
import SchemaForm, { NotTranslated } from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { useStudio } from './studio.ts';
import { languageIn } from './words.ts';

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
  const { languages, locale, t } = useStudio();
  const { file, isBroken } = useConfigFile();
  if (isBroken) return <SourceEditor file={file} />;

  const others = Object.entries(configSchema.shape as Record<string, z.ZodType>).filter(([name, schema]) => name !== 'site' && !elsewhere.includes(name) && !fieldMeta(schema)?.movedTo);
  return (
    <>
      <header className="panel-head"><h2>{t('settings')}</h2></header>
      <SchemaForm schema={unwrap(configSchema.shape.site)} file={file} path={['site']} />
      {others.map(([name, schema]) => {
        const meta = fieldMeta(schema)!;
        // Some settings can be different in a translation, and the rest is set once
        const isShared = !Object.hasOwn(translatedConfigSchema.shape, name);
        return (
          <More key={name} label={locale === 'zh' ? meta.zh.title : meta.title}>
            {isShared && languages.length > 1 && <p className="note">{t('sharedSettings')}</p>}
            <SchemaForm schema={configSchema} file={isShared ? CONFIG : file} only={[name]} />
          </More>
        );
      })}
    </>
  );
}

export function LanguagesPanel() {
  const { files, languages, locale, t, edit, tell, setLanguage } = useStudio();
  const [removing, setRemoving] = useState<string | null>(null);
  const others = usualLanguages.filter((code) => !languages.some((language) => language.code === code));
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
          choices={[{ value: '', name: '' }, ...others.map((value) => ({ value, name: labelOf(value) }))]}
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
          text={t('removeLanguageText', { what: languageIn({ code: removing, name: labelOf(removing) }, locale) })}
          action={t('delete')}
          onAnswer={(yes) => {
            setRemoving(null);
            if (yes) edit(t('deleted', { what: languageIn({ code: removing, name: labelOf(removing) }, locale) }), (all) => removeLanguage(all, removing));
          }}
        />
      )}
    </>
  );
}

export function ProblemsPanel() {
  const { files, issues, isChecked, locale, t, goTo, wanted } = useStudio();
  const order = { error: 0, warning: 1, hint: 2 };
  const shown = [...issues].sort((a, b) => order[a.severity] - order[b.severity]);
  const [chosen, setSource] = useState<string>();
  // Files that no page shows have no form either
  const source = chosen ?? wanted?.file;

  if (source !== undefined && hasFile(files, source)) return <SourceEditor file={source} />;
  return (
    <>
      <header className="panel-head"><h2>{t('problems')}</h2></header>
      {isChecked && shown.length === 0 && <p className="note">{t('noProblems')}</p>}
      <ul className="problems">
        {shown.map((issue, index) => (
          <li key={index}>
            <button
              type="button"
              data-severity={issue.severity}
              onClick={() => {
                const paper = issue.entry ? paperAt(readPapers(files.texts[issue.file]), issue) : undefined;
                if (paper) goTo({ file: issue.file, paper: paper.index });
                // Without a form for it, the file itself has to be corrected
                else if (/^(toml|bib|byte|unused)-/.test(issue.code)) setSource(issue.file);
                else goTo({ file: issue.file, path: issue.path, line: issue.line && issue.line - 1 });
              }}
            >
              <span>{advice(issue, locale)}</span>
              <small>{issue.file}</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
