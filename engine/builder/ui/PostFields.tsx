import { byDate, papersOf, plain, readCoauthors } from '../model/papers.ts';
import { CONFIG, tableOf, textOf } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import { fold, wordsOf } from '../model/words.ts';
import Chips, { type ChipsProps } from './Chips.tsx';
import { useStudio } from './studio.ts';

const MOST = 30;

type FieldProps = Pick<ChipsProps, 'id' | 'value' | 'onChange' | 'onFocus' | 'placeholder'>;

/** The papers that a post is about. They are chosen by their titles, and the file holds their keys. */
export function PapersField(props: FieldProps) {
  const { files, t } = useStudio();
  const papers = papersOf(files);
  const titleOf = (key: string) => plain(papers.find((paper) => paper.key === key)?.fields.title) || key;
  return (
    <Chips
      {...props}
      label={t('papers')}
      placeholder={props.placeholder ? props.placeholder.split(t('listSign')).map(titleOf).join(t('listSign')) : t('choosePapers')}
      nameOf={titleOf}
      nothing={t('noMatches')}
      offersFor={(typed) => [...papers].sort(byDate)
        .filter(({ key, fields }) => {
          const all = fold([key, plain(fields.title), plain(fields.author), fields.year].join(' '));
          return wordsOf(typed).every((word) => all.includes(word));
        })
        .slice(0, MOST)
        .map(({ key, fields, venue }) => ({ value: key, name: plain(fields.title) || key, detail: [venue, fields.year].filter(Boolean).join(', ') }))}
      read={(typed) => papers.find(({ key }) => key.toLowerCase() === typed.toLowerCase())?.key}
    />
  );
}

/** Who wrote a post, if it was not the owner alone. Everybody who is in the papers is offered. */
export function AuthorsField(props: FieldProps) {
  const { files, language, t } = useStudio();
  const nameIn = (folder: string) => textOf(tableOf(readTable(files, `${folder}/config.toml`)?.author).name);
  const owner = nameIn(language.folder) || textOf(tableOf(readTable(files, CONFIG)?.author).name);
  return (
    <Chips
      {...props}
      label={t('authors')}
      placeholder={props.placeholder ?? owner}
      offersFor={(typed) => [...new Set([owner, ...readCoauthors(files, [owner, nameIn('content')]).map(({ name }) => name)])]
        .filter((name) => name && wordsOf(typed).every((word) => fold(name).includes(word)))
        .slice(0, MOST)
        .map((name) => ({ value: name, name }))}
      read={(typed) => typed}
    />
  );
}
