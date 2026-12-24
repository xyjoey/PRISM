import { useState } from 'react';
import { Search } from 'lucide-react';
import { collaboratorsSchema } from '../../schema/index.ts';
import { PEOPLE, findPerson, readCoauthors, readPeople, setHomepage } from '../model/papers.ts';
import { tableOf, textOf } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import { More, TextInput } from './controls.tsx';
import SchemaForm from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { useStudio } from './studio.ts';

/** Everybody who appears in the papers, with one place for their homepages. */
export default function PeoplePanel() {
  const { files, t, edit } = useStudio();
  const [query, setQuery] = useState('');
  const people = readPeople(files);
  const own = Object.keys(files.texts).filter((file) => file.endsWith('/config.toml')).map((file) => textOf(tableOf(readTable(files, file)?.author).name));

  const authors = readCoauthors(files, own);
  const shown = authors.filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase()));

  if (readTable(files, PEOPLE) === null) return <SourceEditor file={PEOPLE} />;
  return (
    <>
      <header className="panel-head"><h2>{t('coauthors')}</h2></header>
      <p className="note">{authors.length > 0 ? t('coauthorsHelp') : t('noAuthors')}</p>
      {authors.length > 8 && (
        <label className="search">
          <Search size={16} />
          <input type="search" value={query} aria-label={t('coauthors')} onChange={(event) => setQuery(event.target.value)} />
        </label>
      )}
      <ul className="people">
        {shown.map(({ name, count }) => (
          <li key={name}>
            <span>{name}<small>{t('papersCount', { count })}</small></span>
            <TextInput type="url" label={t('homepageOf', { name })} placeholder="https://" value={findPerson(people, name)?.homepage ?? ''} onChange={(address) => edit(t('homepage'), (all) => setHomepage(all, name, address), `homepage/${name}`)} />
          </li>
        ))}
      </ul>
      {people.length > 0 && <More><SchemaForm schema={collaboratorsSchema} file={PEOPLE} /></More>}
    </>
  );
}
