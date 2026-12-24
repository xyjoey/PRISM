import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { ExternalLink, FileText, ImagePlus, Upload } from 'lucide-react';
import { freePath, withFile, type Asset, type ProjectFiles } from '../model/project.ts';
import Dialog from './Dialog.tsx';
import { TextInput } from './controls.tsx';
import CropDialog from './CropDialog.tsx';
import { BadPicture, isPicture, MAX_FILE_SIZE, pictureName, preparePicture } from './pictures.ts';
import { assetAddress, useStudio } from './studio.ts';

/** Address on the website: "public/pdf/a.pdf" is "/pdf/a.pdf" */
export const toSiteAddress = (path: string) => path.slice('public'.length);
/** The same for fields that name a file in their own folder: "public/pdf/a.pdf" is "a.pdf" */
const toFieldValue = (path: string, folder: string) => (path.startsWith(`public/${folder}/`) ? path.slice(`public/${folder}/`.length) : toSiteAddress(path));
export const toAssetPath = (address: string) => `public/${address.replace(/^\/?(public\/)?/, '')}`;

/** Makes files ready and tells the user when one cannot be taken. */
export function useUpload() {
  const { t, tell } = useStudio();
  return async (file: File): Promise<{ name: string; asset: Asset } | undefined> => {
    try {
      const asset = isPicture(file.name) || file.type.startsWith('image/') ? await preparePicture(file) : { size: file.size, blob: file };
      if (asset.size > MAX_FILE_SIZE) return void tell(t('tooLarge'));
      return { name: isPicture(file.name) || file.type.startsWith('image/') ? pictureName(file.name) : file.name, asset };
    } catch (error) {
      if (!(error instanceof BadPicture)) throw error;
      tell(t('badPicture'));
      return undefined;
    }
  };
}

interface FileButtonProps {
  onFile?: (file: File) => void;
  /** All that were chosen at once */
  onFiles?: (files: File[]) => void;
  title?: string;
  accept?: string;
  children: ReactNode;
  className?: string;
  multiple?: boolean;
}

export function FileButton({ onFile, onFiles, title, accept, children, className, multiple }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} title={title} onClick={() => input.current?.click()}>{children}</button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])];
          if (onFile) chosen.forEach(onFile);
          if (chosen.length > 0) onFiles?.(chosen);
          event.target.value = '';
        }}
      />
    </>
  );
}

/** Takes files that are dropped on it. */
export function DropZone({ onFile, children, className = '' }: { onFile: (file: File) => void; children: ReactNode; className?: string }) {
  const [over, setOver] = useState(false);
  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');
  return (
    <div
      className={`drop ${className}`}
      data-over={over ? '' : undefined}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        setOver(false);
        if (!hasFiles(event)) return;
        event.preventDefault();
        [...event.dataTransfer.files].forEach(onFile);
      }}
    >
      {children}
    </div>
  );
}

const PICTURES = 'image/*,.svg';

/** The full pictures behind the cropped ones, while the Builder is open */
const originals = new WeakMap<Asset, File>();

/** Without a picture that was added a moment ago and is only used here, so that not every attempt is published. */
function withoutTrial(files: ProjectFiles, path: string): ProjectFiles {
  const uses = Object.values(files.texts).join('\n').split(path.slice(path.lastIndexOf('/') + 1)).length - 1;
  return files.assets[path]?.blob && uses === 1 ? withFile(files, path, undefined) : files;
}

interface PictureFieldProps {
  /** As it stands in the content: "/bio.jpg", or "a.png" for a file in `folder` */
  value: string;
  onChange: (value: string, withPicture?: (files: ProjectFiles) => ProjectFiles) => void;
  /** Where uploads go, such as "papers" */
  folder?: string;
  /** Cuts out a square */
  square?: boolean;
  label: string;
  onFocus?: () => void;
  /** Address of the picture that is shown as long as there is no other */
  inherited?: string;
}

export function PictureField({ value, onChange, folder = '', square, label, onFocus, inherited = '' }: PictureFieldProps) {
  const { files, t } = useStudio();
  const prepare = useUpload();
  const [cropping, setCropping] = useState<File | null>(null);
  const [choosing, setChoosing] = useState(false);
  const inFolder = folder && !value.startsWith('/');
  const path = value && toAssetPath(inFolder ? `${folder}/${value}` : value);
  const address = /^https?:/.test(value) ? undefined : assetAddress(files.assets[path || toAssetPath(inherited)]);

  const original = originals.get(files.assets[path]);

  const save = (asset: Asset, name: string) => {
    const target = freePath(files, ['public', folder].filter(Boolean).join('/'), name);
    onChange(toFieldValue(target, folder), (all) => withFile(withoutTrial(all, path), target, asset));
  };

  const take = async (file: File) => {
    onFocus?.();
    if (square) return setCropping(file);
    const ready = await prepare(file);
    if (ready) save(ready.asset, ready.name);
  };

  return (
    <DropZone onFile={take} className="picture-field">
      {address ? <img src={address} alt="" className={square ? 'round' : undefined} /> : <span className="picture-empty"><ImagePlus size={20} /></span>}
      <div className="row">
        <FileButton accept={PICTURES} onFile={take}>{value ? t('changePhoto') : square ? t('choosePhoto') : t('upload')}</FileButton>
        {square && original && <button type="button" onClick={() => setCropping(original)}>{t('adjust')}</button>}
        {!square && <button type="button" onClick={() => setChoosing(true)}>{t('chooseFile')}</button>}
        {value && <button type="button" className="quiet" onClick={() => onChange('')}>{t('remove')}</button>}
      </div>
      {cropping && (
        <CropDialog
          file={cropping}
          onClose={() => setCropping(null)}
          onDone={(asset) => {
            originals.set(asset, cropping);
            save(asset, 'photo.jpg');
            setCropping(null);
          }}
        />
      )}
      {choosing && (
        <LibraryDialog
          title={label}
          filter={(chosen) => isPicture(chosen) && chosen.startsWith(folder ? `public/${folder}/` : 'public/')}
          onClose={() => setChoosing(false)}
          onChoose={(chosen) => {
            setChoosing(false);
            onChange(toFieldValue(chosen, folder));
          }}
        />
      )}
    </DropZone>
  );
}

export function LibraryDialog({ title, filter, onClose, onChoose }: { title: string; filter: (path: string) => boolean; onClose: () => void; onChoose: (path: string) => void }) {
  const { files, t } = useStudio();
  const paths = Object.keys(files.assets).filter(filter);
  return (
    <Dialog title={title} onClose={onClose} wide>
      {paths.length === 0 && <p className="note">{t('noFiles')}</p>}
      <ul className="library">
        {paths.map((path) => (
          <li key={path}>
            <button type="button" className="tile" onClick={() => onChoose(path)}>
              <FileTile path={path} asset={files.assets[path]} />
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** A picture that came back with undo is stored a moment later. */
function Thumbnail({ src }: { src?: string }) {
  const [tries, setTries] = useState(0);
  return <img key={tries} src={src} alt="" loading="lazy" onError={() => tries < 4 && setTimeout(() => setTries(tries + 1), 1500)} />;
}

export function FileTile({ path, asset }: { path: string; asset: Asset }) {
  return (
    <>
      <span className="thumb">{isPicture(path) ? <Thumbnail src={assetAddress(asset)} /> : <FileText size={28} />}</span>
      <span className="tile-name">{path.slice(path.lastIndexOf('/') + 1)}</span>
    </>
  );
}

/** A web address, or a file that is uploaded into public/<folder>/. */
export function LinkOrFile({ id, value, folder, label, onChange, onFocus }: { id: string; value: string; folder: string; label: string; onChange: (value: string, withUpload?: (files: ProjectFiles) => ProjectFiles) => void; onFocus?: () => void }) {
  const { files, t } = useStudio();
  const prepare = useUpload();
  const isLink = /^https?:/i.test(value);
  const address = isLink ? value : assetAddress(files.assets[`public/${folder}/${value}`] ?? files.assets[toAssetPath(value)]);

  const take = async (file: File) => {
    const ready = await prepare(file);
    if (!ready) return;
    const target = freePath(files, `public/${folder}`, ready.name);
    onChange(toFieldValue(target, folder), (all) => withFile(all, target, ready.asset));
  };

  return (
    <DropZone onFile={take} className="link-or-file">
      <TextInput id={id} value={value} label={label} placeholder={t('linkOrFile')} onChange={(text) => onChange(text)} onFocus={onFocus} />
      <FileButton className="square" onFile={take}><Upload size={16} aria-label={t('upload')} /></FileButton>
      {address && <a className="button square" href={address} target="_blank" rel="noreferrer" aria-label={t('open')}><ExternalLink size={16} /></a>}
    </DropZone>
  );
}
