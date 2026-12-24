import { useEffect, useState } from 'react';
import Dialog from './Dialog.tsx';
import { freePath, withFile, type ProjectFiles } from '../model/project.ts';
import { FileButton, toAssetPath, toSiteAddress, useUpload } from './files.tsx';
import { isPicture } from './pictures.ts';
import { assetAddress, useStudio } from './studio.ts';

type IconsData = typeof import('./icons-data.ts');

function useIcons(): { data: IconsData | null; hasFailed: boolean } {
  const [data, setData] = useState<IconsData | null>(null);
  const [hasFailed, setFailed] = useState(false);
  useEffect(() => void import('./icons-data.ts').then(setData, () => setFailed(true)), []);
  return { data, hasFailed };
}

const isEmoji = (text: string) => /^(?=.*[^ -~])[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u.test(text.trim());

export function IconPreview({ value, data }: { value: string; data: IconsData | null }) {
  const { files } = useStudio();
  if (isPicture(value)) return <img src={/^https?:/.test(value) ? undefined : assetAddress(files.assets[toAssetPath(value)])} alt="" width={18} height={18} />;
  if (isEmoji(value)) return <span className="emoji">{value.trim()}</span>;
  const shapes = data?.icons[value.trim().toLowerCase().replace(/[\s_]+/g, '-')];
  if (!shapes) return null;
  return (
    <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {shapes.map(([Shape, attributes], index) => <Shape key={index} {...attributes} />)}
    </svg>
  );
}

interface IconFieldProps {
  value: string;
  onChange: (value: string, withPicture?: (files: ProjectFiles) => ProjectFiles) => void;
}

export default function IconField({ value, onChange }: IconFieldProps) {
  const { latestFiles, t } = useStudio();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const prepare = useUpload();
  const { data, hasFailed } = useIcons();

  const choose = (icon: string, withPicture?: (files: ProjectFiles) => ProjectFiles) => {
    onChange(icon, withPicture);
    setOpen(false);
    setQuery('');
  };
  const found = open && data ? data.searchIcons(query) : [];

  return (
    <div className="row">
      <button type="button" className="icon-choice" onClick={() => setOpen(true)}>
        <IconPreview value={value} data={data} />
        <span>{value || t('chooseIcon')}</span>
      </button>
      {value && <button type="button" className="quiet" onClick={() => onChange('')}>{t('remove')}</button>}
      {open && (
        <Dialog title={t('chooseIcon')} onClose={() => setOpen(false)}>
          <input type="search" value={query} placeholder={t('searchIcons')} aria-label={t('searchIcons')} onChange={(event) => setQuery(event.target.value)} />
          <div className="icons">
            {isEmoji(query) && <button type="button" onClick={() => choose(query.trim())}><span className="emoji">{query.trim()}</span></button>}
            {found.map((name) => <button type="button" key={name} title={name} aria-label={name} onClick={() => choose(name)}><IconPreview value={name} data={data} /></button>)}
          </div>
          {data && found.length === 0 && !isEmoji(query) && <p className="note">{t('noIcons')}</p>}
          {hasFailed && <p className="note" role="alert">{t('iconsMissing')}</p>}
          <footer>
            <FileButton
              accept="image/*,.svg"
              onFile={async (file) => {
                const ready = await prepare(file);
                if (!ready) return;
                const path = freePath(latestFiles(), 'public/icons', ready.name);
                choose(toSiteAddress(path), (all) => withFile(all, path, ready.asset));
              }}
            >
              {t('ownIcon')}
            </FileButton>
          </footer>
        </Dialog>
      )}
    </div>
  );
}
