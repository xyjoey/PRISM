import { useState } from 'react';
import { Copy, Trash2, Upload } from 'lucide-react';
import { freePath, withFile, withoutFiles } from '../model/project.ts';
import { newFilePath, renameFile, usesOfFile } from '../model/rename.ts';
import Collection from './Collection.tsx';
import { Field } from './controls.tsx';
import Dialog from './Dialog.tsx';
import { DropZone, FileButton, FileTile, toSiteAddress, useUpload } from './files.tsx';
import { DeleteDialog } from './ManageDialogs.tsx';
import { isDocument, isPicture } from './pictures.ts';
import { PlaceList } from './places.tsx';
import { assetAddress, nameAll, useStudio } from './studio.ts';

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export default function FilesPanel({ file }: { file?: string }) {
  const { files, t, edit, tell } = useStudio();
  const [deleting, setDeleting] = useState<{ paths: string[]; end?: () => void } | null>(null);
  const [open, setOpen] = useState(file);
  const prepare = useUpload();

  const everything = Object.values(files.texts).join('\n');
  // A name in the text of an embedded page, or in a way that nobody thought of, counts as well
  // Nobody but its own pages knows what a finished website in a folder of public/ uses
  const websites = Object.keys(files.assets).flatMap((path) => /^public\/.+\/(?=[^/]+\.html$)/.exec(path)?.[0] ?? []);
  const isUsed = (path: string) => usesOfFile(files, path).length > 0 || everything.includes(nameOf(path));
  // Others can be there for a service outside of the website, such as CNAME for a domain
  const isUnused = (path: string) => (isPicture(path) || isDocument(path)) && !isUsed(path) && !websites.some((folder) => path.startsWith(folder));

  const take = async (uploaded: File) => {
    const ready = await prepare(uploaded);
    if (!ready) return;
    edit(t('uploaded', { what: ready.name }), (all) => withFile(all, freePath(all, isPicture(ready.name) ? 'public/images' : 'public/files', ready.name), ready.asset));
    tell(t('uploaded', { what: ready.name }));
  };
  const remove = (paths: string[]) => {
    const message = t('deleted', { what: nameAll(paths.map(nameOf), t, 'filesCount') });
    const isDone = edit(message, (all) => withoutFiles(all, paths));
    if (isDone) tell(message);
    return isDone;
  };
  const ask = (paths: string[], end?: () => void) => {
    if (paths.length === 1 && isUnused(paths[0])) {
      remove(paths);
      end?.();
    } else setDeleting({ paths, end });
  };

  // Another program can have taken one away
  const asked = deleting?.paths.filter((path) => files.assets[path]) ?? [];

  return (
    <DropZone onFile={take}>
      <header className="panel-head">
        <h2>{t('library')}</h2>
        <FileButton className="main" multiple onFile={take}><Upload size={16} />{t('upload')}</FileButton>
      </header>
      {Object.keys(files.assets).length === 0 && <p className="note">{t('noFiles')}</p>}
      <Collection
        id="files"
        className="library"
        items={Object.keys(files.assets).sort()}
        keyOf={(path) => path}
        nameOf={nameOf}
        wordsOf={(path) => [path]}
        filters={[
          { value: 'pictures', name: t('pictures'), test: isPicture },
          { value: 'documents', name: t('documents'), test: (path) => !isPicture(path) },
          { value: 'unused', name: t('unused'), test: isUnused },
        ]}
        sortings={[{ value: '', name: t('byName') }, { value: 'size', name: t('bySize'), compare: (a, b) => files.assets[b].size - files.assets[a].size }]}
        actions={(selected, end) => <button type="button" className="danger" onClick={() => ask(selected, end)}><Trash2 size={16} />{t('delete')}</button>}
      >
        {(path) => (
          <div className="tile" title={path}>
            <button type="button" className="tile-open" onClick={() => setOpen(path)}><FileTile path={path} asset={files.assets[path]} /></button>
            <div className="row">
              <button type="button" className="quiet square" title={t('copyAddress')} aria-label={`${t('copyAddress')}: ${path}`} onClick={() => navigator.clipboard.writeText(toSiteAddress(path)).then(() => tell(t('copied')))}><Copy size={15} /></button>
              <button type="button" className="quiet square" aria-label={`${t('delete')}: ${path}`} onClick={() => ask([path])}><Trash2 size={15} /></button>
            </div>
          </div>
        )}
      </Collection>
      {open && files.assets[open] && <FileDialog key={open} path={open} onOpen={setOpen} onDelete={() => ask([open])} />}
      {asked.length > 0 && (
        <DeleteDialog
          what={nameAll(asked.map(nameOf), t, 'filesCount')}
          places={asked.flatMap((path) => usesOfFile(files, path))}
          warning={asked.some((path) => !isPicture(path) && !isDocument(path)) ? t('deleteOutside') : undefined}
          onAnswer={(yes) => {
            setDeleting(null);
            if (yes && remove(asked)) deleting?.end?.();
          }}
        />
      )}
    </DropZone>
  );
}

/** One file: what it looks like, its name, and where it is used */
function FileDialog({ path, onOpen, onDelete }: { path: string; onOpen: (path: string | undefined) => void; onDelete: () => void }) {
  const { files, readOnly, t, editMany, tell } = useStudio();
  const [name, setName] = useState(nameOf(path));
  const asset = files.assets[path];
  const uses = usesOfFile(files, path);
  const target = newFilePath(files, path, name);


  return (
    <Dialog title={nameOf(path)} onClose={() => onOpen(undefined)}>
      <div className="fields">
        {isPicture(path) ? <img className="file-picture" src={assetAddress(asset)} alt="" /> : <div><a className="button" href={assetAddress(asset)} target="_blank" rel="noreferrer">{t('open')}</a></div>}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (target === path || !name.trim()) return;
            const message = t('renamed', { what: nameOf(target) });
            if (editMany(message, (all) => renameFile(all, path, target, readOnly), message)) onOpen(target);
          }}
        >
          <Field label={t('fileName')} help={t('renameFileHelp')} htmlFor="file-name">
            <div className="row">
              <input id="file-name" value={name} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(event) => setName(event.target.value)} />
              <button type="submit" disabled={target === path || !name.trim()}>{t('rename')}</button>
            </div>
            {target !== path && name.trim() && nameOf(target) !== name.trim() && <p className="note">{nameOf(target)}</p>}
          </Field>
        </form>
        <section>
          <h3>{t('usedIn')}</h3>
          {uses.length > 0 ? <PlaceList places={uses} limit={30} onChoose={() => onOpen(undefined)} /> : <p className="note">{t('usedNowhere')}</p>}
        </section>
      </div>
      <footer>
        <button type="button" className="quiet danger" onClick={onDelete}><Trash2 size={16} />{t('delete')}</button>
        <button type="button" className="quiet" onClick={() => navigator.clipboard.writeText(toSiteAddress(path)).then(() => tell(t('copied')))}><Copy size={16} />{t('copyAddress')}</button>
      </footer>
    </Dialog>
  );
}
