import { fullSection } from '../model/papers.ts';
import { useStudio } from './studio.ts';

/** Says that the home page does not show all papers with a star, and leads to the number in its section. */
export default function HomeLimit({ file }: { file: string }) {
  const { files, language, t, goTo } = useStudio();
  const full = fullSection(files, language.folder, file);
  if (!full) return null;
  const { count, limit, place } = full;
  return <p className="note">{t('homeLimit', { count, limit })} <button type="button" className="link" onClick={() => goTo(place, true)}>{t('change')}</button></p>;
}
