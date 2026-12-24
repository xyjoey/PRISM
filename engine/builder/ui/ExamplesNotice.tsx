import { examplesIn, removeExamples } from '../model/starter.ts';
import { useStudio } from './studio.ts';

/** Offers to delete what one file still holds of the example website, and says what that is. */
export default function ExamplesNotice({ file }: { file: string }) {
  const { files, t, edit } = useStudio();
  const examples = examplesIn(files, file);
  if (examples.length === 0) return null;
  return (
    <div className="notice">
      <p>{t('examplesHere')}</p>
      <ul>{examples.map(({ index, title }) => <li key={index}>{title || t('untitled')}</li>)}</ul>
      <button type="button" onClick={() => edit(t('removeExamples'), (all) => removeExamples(all, file))}>{t('removeExamples')}</button>
    </div>
  );
}
