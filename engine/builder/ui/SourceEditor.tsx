import { withFile } from '../model/project.ts';
import { LongText, Problems } from './controls.tsx';
import { useStudio } from './studio.ts';

/** The whole file as text, if no form can show it. */
export default function SourceEditor({ file }: { file: string }) {
  const { files, issues, t, edit } = useStudio();
  const own = issues.filter((issue) => issue.file === file);

  return (
    <div className="fields">
      {own.some(({ severity }) => severity === 'error') && <p className="note">{t('fileBroken')}</p>}
      <Problems issues={own} />
      <LongText className="source" label={file} value={files.texts[file] ?? ''} rows={16} onChange={(next) => edit(t('editAsText'), (all) => withFile(all, file, next), file)} />
    </div>
  );
}
