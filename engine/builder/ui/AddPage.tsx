import { useState } from 'react';
import { pageTypes } from '../../schema/index.ts';
import { addMenuLink, addPage, listPage, pageAddress, pagesOf, unlistedPages, type Named } from '../model/site.ts';
import { hasFile } from '../model/toml.ts';
import { Field } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { useStudio } from './studio.ts';
import { optionName } from './words.ts';

/** Pages that many academics have */
const usual: Array<{ name: string; type: string; titles: Named }> = [
  { name: 'publications', type: 'publication', titles: { en: 'Publications', zh: '论文' } },
  { name: 'cv', type: 'text', titles: { en: 'CV', zh: '简历' } },
  { name: 'teaching', type: 'card', titles: { en: 'Teaching', zh: '教学' } },
  { name: 'awards', type: 'card', titles: { en: 'Awards', zh: '奖项' } },
  { name: 'services', type: 'card', titles: { en: 'Services', zh: '学术服务' } },
  { name: 'projects', type: 'card', titles: { en: 'Projects', zh: '项目' } },
  { name: 'talks', type: 'card', titles: { en: 'Talks', zh: '报告' } },
];

export default function AddPage({ onClose }: { onClose: () => void }) {
  const { files, language, languages, locale, t, edit, show } = useStudio();
  const [own, setOwn] = useState<string | null>(null);
  const [names, setNames] = useState<Named>({});
  const [address, setAddress] = useState('');
  const isComplete = languages.every(({ code }) => names[code]?.trim()) && (own !== 'link' || address.trim());

  const add = (type: string, titles: Named, name: string) => {
    let created = '';
    const added = edit(t('addPage'), (all) => {
      created = pageAddress(all, name);
      return addPage(all, { name, type, titles });
    });
    onClose();
    if (added) show({ kind: 'page', page: created });
  };

  if (own !== null) {
    return (
      <Dialog title={own === 'link' ? t('menuLink') : t('addPage')} onClose={onClose}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!isComplete) return;
            // The address is made from the name in the language that has Latin letters
            if (own !== 'link') return add(own, names, names.en ?? Object.values(names).find((name) => /[a-z]/i.test(name)) ?? names[languages[0].code]);
            onClose();
            const index = pagesOf(files, language).length;
            if (edit(t('menuLink'), (all) => addMenuLink(all, address.trim(), names))) show({ kind: 'link', index });
          }}
        >
          <div className="fields">
            {languages.map(({ code, name }, index) => (
              <Field key={code} label={languages.length > 1 ? t('pageNameIn', { language: name }) : t('pageName')} htmlFor={`page-name-${code}`}>
                <input id={`page-name-${code}`} autoFocus={index === 0} value={names[code] ?? ''} onChange={(event) => setNames({ ...names, [code]: event.target.value })} />
              </Field>
            ))}
            {own === 'link' && <Field label={t('linkAddress')} htmlFor="page-link"><input id="page-link" type="url" placeholder="https://" value={address} onChange={(event) => setAddress(event.target.value)} /></Field>}
          </div>
          <footer>
            <button type="button" onClick={() => setOwn(null)}>{t('back')}</button>
            <button type="submit" className="main" disabled={!isComplete}>{t('createPage')}</button>
          </footer>
        </form>
      </Dialog>
    );
  }

  const isChinese = locale === 'zh' || languages[0].code.startsWith('zh');
  return (
    <Dialog title={t('pageKinds')} onClose={onClose}>
      <div className="choices">
        {usual.filter(({ name }) => !hasFile(files, `content/${name}.toml`)).map(({ name, type, titles }) => (
          <button type="button" key={name} onClick={() => add(type, titles, name)}>
            {isChinese ? titles.zh : titles.en}
          </button>
        ))}
        {unlistedPages(files).map(({ name, titles }) => (
          <button
            type="button"
            key={name}
            onClick={() => {
              onClose();
              if (edit(t('addPage'), (all) => listPage(all, name, titles))) show({ kind: 'page', page: name });
            }}
          >
            {titles[language.code]}
          </button>
        ))}
      </div>
      <div className="choices plain">
        {(pageTypes as readonly string[]).map((type) => <button type="button" key={type} onClick={() => setOwn(type)}>{t('ownPage', { kind: type === 'page' ? t('sections') : optionName(type, locale) })}</button>)}
        <button type="button" onClick={() => setOwn('link')}>{t('ownLink')}</button>
      </div>
    </Dialog>
  );
}
