import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawPaper } from './site.ts';

const PEOPLE = `
[[people]]
name = "Ada Lovelace"
aliases = ["A. K. Lovelace", "艾达·洛芙莱斯"]
homepage = "https://ada.example"
[[people]]
name = "Nordström, Kurt"
homepage = "example.com/kurt"
[[people]]
name = "Li Wei"
homepage = "https://first.example"
[[people]]
name = "Wei Li"
homepage = "https://second.example"
[[people]]
name = "Jiale Liu"
aliases = ["J. Liu"]
homepage = "https://me.example"
[[people]]
name = "No Page"
`;

function homepage(author: string, files: Record<string, string> = { 'content/collaborators.toml': PEOPLE }) {
  const { papers } = drawPaper('', { 'content/publications.bib': `@misc{key, title = {T}, year = {2025}, author = {${author}}}`, ...files });
  return papers()[0].authors[0].homepage;
}

test('a co-author is found however the name is written', () => {
  for (const name of ['Ada Lovelace', 'Lovelace, Ada', 'ADA LOVELACE', 'Lovelace Ada', 'Lovelace, Ada*#', 'Lovelace, A.K.', '艾达·洛芙莱斯', 'Adá Lövelace']) {
    assert.equal(homepage(name), 'https://ada.example', name);
  }
  for (const name of ['Kurt Nordström', 'Kurt Nordstrom', 'Nordstr{\\"o}m, Kurt', 'Kurt {Nordstr{\\"{o}}m}']) {
    assert.equal(homepage(name), 'https://example.com/kurt', name);
  }
});

/** Whether the name in BibTeX leads to the homepage of a person with the other name. */
const matches = (person: string, author: string) =>
  homepage(author, { 'content/collaborators.toml': `[[people]]\nname = '${person}'\nhomepage = "https://example.com"\n` }) !== undefined;

test('all accents of BibTeX match', () => {
  const people: Record<string, string[]> = {
    'Łukasz Ørsted': ['Lukasz Orsted', '{\\L}ukasz {\\O}rsted', 'Ørsted, Łukasz'],
    'François Dvořák': ['Fran{\\c c}ois Dvo{\\v r}{\\\'a}k', "Dvo\\v{r}\\'{a}k, Fran\\c{c}ois", 'Francois Dvorak'],
    'Pál Erdős': ["Erd{\\H o}s, P{\\'a}l", "P{\\'{a}}l Erd{\\H{o}}s"],
    'Søren Åberg': ['S{\\o}ren {\\AA}berg', '{\\AA}berg, S{\\o}ren'],
    'José García': ["Jos{\\'e} Garc{\\'\\i}a", "Garc\\'{\\i}a, Jos\\'e"],
  };
  for (const [person, spellings] of Object.entries(people)) {
    for (const name of spellings) assert.ok(matches(person, name), name);
  }
});

test('hyphens, dots and the spaces in Chinese names make no difference', () => {
  for (const name of ['Jean Pierre Serre', 'Serre, Jean Pierre', 'Serre Jean-Pierre', 'Jeanpierre Serre']) assert.ok(matches('Jean-Pierre Serre', name), name);
  for (const name of ['J. K. Smith', 'Smith, J.K.', 'J K Smith']) assert.ok(matches('J.K. Smith', name), name);
  assert.ok(matches('van Beethoven, Ludwig', 'Ludwig van Beethoven'));
  assert.ok(matches('王伟', '王 伟') && matches('王 伟', '王伟'));
});

test('only whole names match', () => {
  for (const name of ['Li Weiming', 'Li Wei Chen', 'Ada', 'Lovelace', 'Ada Lovelaces', 'No Page']) assert.equal(homepage(name), undefined, name);
});

test('names with the same letters but another boundary are different people', () => {
  for (const [person, author] of [['Minghan Li', 'Liming Han'], ['Ming-Han Li', 'Liming Han'], ['Han Gao', 'Ao, Hang'], ['Li An', 'Lian']]) {
    assert.ok(!matches(person, author), `${person}, ${author}`);
    assert.ok(!matches(author, person), `${author}, ${person}`);
  }
});

test('of two people with the same name, the first one counts', () => {
  for (const name of ['Li Wei', 'Wei Li', 'Li, Wei']) assert.equal(homepage(name), 'https://first.example', name);
});

test('the owner of the site is never a link', () => {
  for (const name of ['Jiale Liu', 'Liu, Jiale', 'J. Liu']) assert.equal(homepage(name), undefined, name);

  const others = '[[people]]\nname = "Jun Liu"\naliases = ["J. Liu"]\nhomepage = "https://jun.example"\n';
  for (const people of [PEOPLE + others, others + PEOPLE]) {
    assert.equal(homepage('J. Liu', { 'content/collaborators.toml': people }), undefined);
    assert.equal(homepage('Jun Liu', { 'content/collaborators.toml': people }), 'https://jun.example');
  }

  const names = { 'content/collaborators.toml': '[[people]]\nname = "刘嘉乐"\nhomepage = "https://me.example"\n', 'content_zh/config.toml': '[author]\nname = "刘嘉乐"\n' };
  assert.equal(homepage('刘嘉乐', names), undefined);
});

test('a translation can have its own file', () => {
  const own = { 'content/collaborators.toml': PEOPLE, 'content_zh/collaborators.toml': PEOPLE.replace('https://ada.example', 'https://ada.example/zh') };
  const pages = (files: Record<string, string>) => {
    const { paper, paperZh } = drawPaper('', { 'content/publications.bib': '@misc{key, title = {T}, author = {Ada Lovelace}}', ...files });
    return [paper.authors[0].homepage, paperZh.authors[0].homepage];
  };
  assert.deepEqual(pages(own), ['https://ada.example', 'https://ada.example/zh']);
  assert.deepEqual(pages({ 'content/collaborators.toml': PEOPLE }), ['https://ada.example', 'https://ada.example']);
});

test('an address that is none gives a warning and no link', () => {
  for (const page of ['"javascript:alert(1)"', '"none"', '"jane@example.com"', '5']) {
    const { paper, warnings } = drawPaper('', {
      'content/publications.bib': '@misc{key, title = {T}, author = {Jane Doe}}',
      'content/collaborators.toml': `[[people]]\nname = "Jane Doe"\naliases = [1815]\nhomepage = ${page}\n[[people]]\nname = 5\n`,
    });
    assert.equal(paper.authors[0].homepage, undefined);
    assert.match(warnings.join(), /homepage of Jane Doe/);
  }
});

test('the list and the homepage show the links', () => {
  const { list, home } = drawPaper('', {
    'content/collaborators.toml': PEOPLE,
    'content/publications.bib': '@misc{key, title = {T}, author = {Jiale Liu and Ada Lovelace#*}, year = {2025}, selected = {true}}',
  });
  for (const html of [list, home]) {
    assert.equal(html.match(/<a /g)?.length, 1);
    assert.match(html, /underline-offset-4 decoration-neutral-400"><a href="https:\/\/ada\.example" target="_blank" rel="noopener noreferrer" class="[^"]*">Ada Lovelace<\/a><\/span><sup /);
  }
});
