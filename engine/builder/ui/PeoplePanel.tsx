import { collaboratorsSchema } from '../../schema/index.ts';
import { PEOPLE, findPerson, readCoauthors, readPeople, setHomepage } from '../model/papers.ts';
import { tableOf, textOf } from '../model/site.ts';
import { readTable } from '../model/toml.ts';
import Collection from './Collection.tsx';
import { More, TextInput } from './controls.tsx';
import SchemaForm from './SchemaForm.tsx';
import SourceEditor from './SourceEditor.tsx';
import { useStudio } from './studio.ts';

/** Everybody who appears in the papers, with one place for their homepages. */
export default function PeoplePanel({ person }: { person?: string }) {
  const { files, t, edit } = useStudio();
  const people = readPeople(files);
  const own = Object.keys(files.texts).filter((file) => file.endsWith('/config.toml')).map((file) => textOf(tableOf(readTable(files, file)?.author).name));

  const authors = readCoauthors(files, own);

  if (readTable(files, PEOPLE) === null) return <SourceEditor file={PEOPLE} />;
  return (
    <>
      <header className="panel-head"><h2>{t('coauthors')}</h2></header>
      <p className="note">{authors.length > 0 ? t('coauthorsHelp') : t('noAuthors')}</p>
      <Collection id="people" className="people" items={authors} keyOf={({ name }) => name} nameOf={({ name }) => name} wordsOf={({ name }) => [name]} search={person}>
        {({ name, count }) => (
          <>
            <span>{name}<small>{t('papersCount', { count })}</small></span>
            <TextInput type="url" label={t('homepageOf', { name })} placeholder="https://" value={findPerson(people, name)?.homepage ?? ''} onChange={(address) => edit(t('homepage'), (all) => setHomepage(all, name, address), `homepage/${name}`)} />
          </>
        )}
      </Collection>
      {people.length > 0 && <More><SchemaForm schema={collaboratorsSchema} file={PEOPLE} /></More>}
    </>
  );
}
