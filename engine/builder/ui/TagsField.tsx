import { nameKey, namesFor } from '../model/names.ts';
import { fold } from '../model/words.ts';
import Chips, { type ChipsProps } from './Chips.tsx';
import { useStudio } from './studio.ts';

const MOST = 8;
const isSame = (one: string, other: string) => nameKey('tag', one) === nameKey('tag', other);

/** The tags of a post. Those of other posts are offered. */
export default function TagsField({ placeholder, ...rest }: Pick<ChipsProps, 'id' | 'value' | 'onChange' | 'onFocus' | 'placeholder'>) {
  const { files, language, t } = useStudio();
  const known = () => namesFor(files, 'tag', language.folder);
  return (
    <Chips
      {...rest}
      label={t('tags')}
      placeholder={placeholder ?? t('addTags')}
      offersFor={(typed) => known().filter((name) => !rest.value.some((tag) => isSame(tag, name)) && fold(name).includes(fold(typed))).slice(0, MOST).map((name) => ({ value: name, name }))}
      // A tag that is there already keeps its spelling
      read={(typed) => rest.value.find((tag) => isSame(tag, typed)) ?? known().find((name) => isSame(name, typed)) ?? typed}
    />
  );
}
