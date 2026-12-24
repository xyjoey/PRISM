import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adding, find, move, oldSite, read } from './old-site.ts';

const withPage = (name: string, type = 'page') => adding('content/config.toml', `[[navigation]]\ntitle = "${name}"\ntype = "${type}"\ntarget = "${name}"\nhref = "/${name}"\n`);

test('fields of papers that own code showed become buttons, badges and short venues', () => {
  const moved = move({
    'content/publications.bib': oldSite['content/publications.bib'].replace('year =', 'poster = {https://example.org/poster.pdf},\n  ccf = {A},\n  abbr = {SM},\n  mood = {happy},\n  year ='),
    'src/lib/bibtexParser.ts': 'const paper = { poster: tags.poster, ccf: tags.ccf, abbr: tags.abbr, mood: tags.mood };\n',
  });
  const page = read(moved.files, 'content/publications.toml');
  assert.deepEqual(page.buttons, [{ field: 'poster', label: 'Poster', icon: 'image' }]);
  assert.equal(page.short_venues, true);
  assert.match(moved.files['content/publications.bib'], /badges\s*= \{CCF-A\}/);
  assert.match(moved.files['content/publications.bib'], /venue_short\s*= \{SM\}/);
  assert.equal(find(moved, 'paper-unknown')?.params.field, 'mood');
});

test('a paper finds its file in another folder of public/', () => {
  const { files } = move({ 'content/publications.bib': oldSite['content/publications.bib'].replace('year =', 'pdf = {notes.pdf},\n  year ='), 'public/papers/notes.pdf': 'x' });
  assert.match(files['content/publications.bib'], /pdf = \{\/papers\/notes\.pdf\}/);
});

test('sections of an own kind become standard ones, with the names of PRISM 2', () => {
  const moved = move({
    ...adding('content/about.toml', '[[sections]]\nid = "education"\ntype = "education"\ntitle = "Education"\nsource = "education.toml"\n'),
    'content/education.toml': '# My schools\n[[education]]\nschool = "Home"\ndegree = "Mathematics"\nperiod = "1828 – 1835"\nlogo = "/ada.jpg"\ngpa = "4.0"\nshoe = { size = 38 }\n',
  });
  assert.equal(read(moved.files, 'content/about.toml').sections[1].type, 'timeline');
  assert.match(moved.files['content/education.toml'], /^# My schools/);
  assert.deepEqual(read(moved.files, 'content/education.toml').items, [{ title: 'Home', subtitle: 'Mathematics', date: '1828 – 1835', image: '/ada.jpg', content: 'Gpa: 4.0' }]);
  assert.equal(find(moved, 'item-fields')?.params.fields, 'shoe');
});

test('pages of an own kind keep all their entries and pictures', () => {
  const { files } = move({ ...withPage('trips'), 'content/trips.toml': 'type = "travel"\ntitle = "Trips"\n\n[[items]]\nname = "Turin"\nimages = ["/a.jpg", "/b.jpg"]\nsummary = "A talk."\nurl = "https://example.org"\n' });
  const page = read(files, 'content/trips.toml');
  assert.equal(page.type, 'card');
  assert.deepEqual(page.items, [{ title: 'Turin', content: 'A talk.\n\n![](/b.jpg)', image: '/a.jpg', link: 'https://example.org' }]);
});

test('entries keep what is in lists and tables inside them', () => {
  const jobs = '\n[[sections]]\ntype = "experiences"\ntitle = "Jobs"\n\n[[sections.items]]\ninstitution = "London"\nposition = "Visitor"\nperiod = "1942"\ndirections = ["Logic", "Engines"]\nsupervisors = [{ name = "Babbage", url = "https://example.org/b" }, { name = "Somerville" }]\n';
  const moved = move(adding('content/about.toml', jobs));
  const [, section] = read(moved.files, 'content/about.toml').sections;
  assert.deepEqual(section, { type: 'timeline', title: 'Jobs', items: [{ title: 'London', subtitle: 'Visitor', date: '1942', content: 'Directions: Logic, Engines  \nSupervisors: [Babbage](https://example.org/b), Somerville' }] });
  assert.equal(find(moved, 'item-words')?.params.fields, 'directions, supervisors');
});

test('parts of a page with a heading and a list each become sections', () => {
  const { files } = move({ ...withPage('jobs'), 'content/jobs.toml': 'type = "jobs"\ntitle = "Jobs"\n[[groups]]\nname = "Research"\nentries = [{ company = "A", start = 2020-09-01, end = 2021-10-01 }]\n[[groups]]\nname = "Industry"\nentries = [{ company = "B" }]\n' });
  const { type, sections } = read(files, 'content/jobs.toml');
  assert.equal(type, 'page');
  assert.deepEqual(sections.map(({ title }: { title: string }) => title), ['Research', 'Industry']);
  assert.deepEqual(sections[0].items, [{ title: 'A', date: '2020-09-01 – 2021-10-01' }]);
});

test('a page that own code filled still shows its texts, and says what is missing', () => {
  const moved = move({
    ...adding('content/config.toml', ['guests', 'file', 'skills'].map((name) => `[[navigation]]\ntitle = "${name}"\ntype = "page"\ntarget = "${name}"\nhref = "/${name}"\n`).join('\n')),
    'content/guests.toml': 'type = "guestbook"\ntitle = "Guests"\ndescription = "Say hello."\n',
    'content/file.toml': 'type = "file"\ntitle = "Resume"\nsource = "/resume.docx"\n',
    'content/skills.toml': 'type = "skills"\ntitle = "Skills"\nlanguages = ["French", "Italian"]\nintro = "What I know."\n',
    'src/components/GuestbookPage.tsx': 'export default function Guests() {\n  return <p>Write something</p>;\n}\n',
  });
  assert.deepEqual(read(moved.files, 'content/guests.toml'), { type: 'page', title: 'Guests', sections: [{ type: 'markdown', content: 'Say hello.' }] });
  assert.equal(read(moved.files, 'content/file.toml').sections[0].links[0].url, '/resume.docx');
  assert.equal(read(moved.files, 'content/skills.toml').sections[0].content, 'What I know.\n\n### Languages\n\n- French\n- Italian');
  assert.equal(find(moved, 'page-code')?.params.name, 'guests');
  assert.ok(find(moved, 'rest-component'));
});

test('lists beside the papers are named and not shown', () => {
  const lists = '\n[[groups]]\ntitle = "Engines"\nids = ["notes1843"]\n';
  const moved = move({ ...adding('content/publications.toml', lists), 'src/components/publications/PublicationsList.tsx': 'const groups = config.groups;\n' });
  assert.equal(read(moved.files, 'content/publications.toml').sections, undefined);
  assert.equal(find(moved, 'paper-keys')?.params.field, 'groups.ids');
});

test('links of entries get the names of PRISM 2', () => {
  const { files } = move({ ...withPage('tools'), 'content/tools.toml': 'type = "card"\ntitle = "Tools"\n\n[[items]]\ntitle = "Engine"\nlinks = [{ name = "Code", href = "https://example.org" }]\n' });
  assert.deepEqual(read(files, 'content/tools.toml').items[0].links, [{ label: 'Code', url: 'https://example.org' }]);
});

test('posts keep their file names and never replace each other or other files', () => {
  const post = (title: string, file: string, more = '') => `[[posts]]\ntitle = "${title}"\nfile = "notes/${file}.md"\n${more}`;
  const moved = move({
    ...withPage('notes'),
    'content/notes.toml': `title = "Notes"\n\n${post('Weekly', 'a')}\n${post('Weekly', 'b', 'link = "https://"\n')}\n${post('Out', 'c', 'slug = "../../../site/content/bio"\n')}\n${post('Again', 'd', 'slug = "a"\n')}`,
    'content/notes/a.md': 'First.\n', 'content/notes/b.md': 'Second.\n', 'content/notes/c.md': 'Third.\n', 'content/notes/d.md': 'Fourth.\n', 'content/notes/secret.md': 'Not finished.\n',
  });
  const posts = Object.keys(moved.files).filter((file) => file.startsWith('content/notes/')).sort();
  assert.deepEqual(posts, ['a-2.md', 'a.md', 'b.md', 'secret.md', 'site-content-bio.md'].map((name) => `content/notes/${name}`));
  assert.match(moved.files['content/notes/a.md'], /First\./);
  assert.match(moved.files['content/notes/a-2.md'], /Fourth\./);
  assert.match(moved.files['content/notes/secret.md'], /draft: true/);
  assert.equal(find(moved, 'blog-drafts')?.params.files, 'secret.md');
});

test('a list with a text file for each entry becomes a blog', () => {
  const { files } = move({
    ...withPage('blog', 'link'),
    'content/blog.toml': 'title = "Blog"\n\n[[posts]]\nslug = "hello"\ntitle = "Hello: a start"\ndate = "1843-01-02"\nsummary = "First."\ntags = ["life"]\nsource = "blog/first.md"\n',
    'content/blog/first.md': 'My first post.\n',
  });
  assert.deepEqual(read(files, 'content/blog.toml'), { title: 'Blog', type: 'blog', source: 'blog' });
  assert.match(files['content/blog/hello.md'], /^---\n[^]*title: "?Hello: a start"?\n[^]*description: First\.\n[^]*---\n+My first post\.\n$/);
  assert.equal(files['content/blog/first.md'], undefined);
});

test('a blog that only the own code could fill keeps its page and says so', () => {
  const moved = move({ ...withPage('blog', 'blog'), 'content/blog.toml': 'type = "blog"\ntitle = "Blog"\ndescription = "Notes from elsewhere."\nplatform = "Medium"\n' });
  const page = read(moved.files, 'content/blog.toml');
  assert.deepEqual([page.type, page.sections], ['page', [{ type: 'markdown', content: 'Notes from elsewhere.' }]]);
  assert.equal(find(moved, 'page-code')?.params.name, 'blog');
});

const languages = '[i18n]\nenabled = true\nlocales = ["en", "zh"]\ndefault_locale = "en"\n';

test('texts in several languages get a folder for each language', () => {
  const { files } = move({ ...adding('content/config.toml', languages), 'content/publications.toml': 'type = "publication"\ntitle = { en = "Papers", zh = "论文" }\nsource = "publications.bib"\n' });
  assert.equal(read(files, 'content/publications.toml').title, 'Papers');
  assert.equal(read(files, 'content_zh/publications.toml').title, '论文');
});

test('a translation of the owner stays', () => {
  const { files } = move({ ...adding('content/config.toml', languages), 'content_zh/bio.md': '我为分析机写程序。\n' });
  assert.equal(files['content_zh/bio.md'], '我为分析机写程序。\n');
});

test('the icon of the website is the same in all languages', () => {
  const chinese = { 'content_zh/config.toml': '[site]\ntitle = "阿达"\nfavicon = "/ada.svg"\n' };
  const { files } = move({ ...adding('content/config.toml', languages), ...chinese });
  assert.deepEqual([read(files, 'content/config.toml').site.favicon, read(files, 'content_zh/config.toml').site], ['/ada.svg', { title: '阿达' }]);
  const split = move({ 'content/config.toml': `${oldSite['content/config.toml'].replace('title = "Ada Lovelace"', 'title = { en = "Ada", zh = "阿达" }\nfavicon = "/ada.svg"')}\n${languages}` }).files;
  assert.deepEqual(read(split, 'content_zh/config.toml').site, { title: '阿达', description: 'Mathematician' });
});
