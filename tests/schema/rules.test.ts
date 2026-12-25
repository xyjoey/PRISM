import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkContent, formatIssue, type Issue, type IssueCode } from '../../engine/schema/index.ts';
import { rules } from '../../engine/schema/rules.ts';
import { edit, files, publicFiles, withFile, without, type Files } from './example-site.ts';

interface Example {
  /** Files with the mistake. */
  wrong: Files;
  /** Files without it. The example site if left out. */
  right?: Files;
  /** The file and the line that the mistake is reported at, or a part of the line. */
  at: string;
  line?: string;
  publicFiles?: Record<string, number>;
  components?: string[];
  otherFiles?: string[];
}

const CONFIG = 'content/config.toml';
const ABOUT = 'content/about.toml';
const AWARDS = 'content/awards.toml';
const CV = 'content/cv.toml';
const BIB = 'content/publications.bib';
const PUBLICATIONS = 'content/publications.toml';

const config = (from: string, to: string) => edit(CONFIG, from, to);
const bib = (from: string, to: string) => edit(BIB, from, to);
const bibText = (text: string) => withFile(BIB, text);
const onePage = (site: Files): Files => ({ ...site, [CONFIG]: site[CONFIG].replace('enable_one_page_mode = false', 'enable_one_page_mode = true') });

const menuEntry = '\n[[navigation]]\ntitle = "Notes"\ntype = "page"\ntarget = "notes"\nhref = "/notes"\n';
/** The example site with a blog, whose posts are given by their file names. */
const blog = (posts: Record<string, string>, page = 'type = "blog"\ntitle = "Notes"\nsource = "notes"\n'): Files => ({
  ...files,
  [CONFIG]: files[CONFIG] + menuEntry,
  'content/notes.toml': page,
  ...Object.fromEntries(Object.entries(posts).map(([name, text]) => [`content/notes/${name}`, text])),
});
const goodPost = '---\ntitle: Hello\ndate: 2025-11-18\ntags: [Music]\n---\nSee [the tag](/notes/tags/music) and [the other](/notes/other).[^1]\n\n[^1]: Note\n';
const POST = 'content/notes/hello.md';
const [, KEY] = files[BIB].match(/@\w+\{([^,\s]+)/)!;

const merge = (ours: string, theirs: string) => `<<<<<<< HEAD\n${ours}\n=======\n${theirs}\n>>>>>>> other`;

const examples: Record<IssueCode, Example | Example[]> = {
  // The files
  'config-missing': { wrong: without(CONFIG), at: CONFIG },
  'toml-syntax': [
    { wrong: config('title = "Researcher"', 'title = Researcher'), at: CONFIG, line: 'title = Researcher' },
    { wrong: edit(ABOUT, '["Analytical engines", "Music"]', '["Analytical engines", "Music"'), at: ABOUT, line: '[[sections]]' },
  ],
  'toml-open-text': [
    { wrong: config('title = "Researcher"', 'title = "Researcher'), at: CONFIG, line: 'title = "Researcher' },
    { wrong: edit(ABOUT, '["Analytical engines", "Music"]', '[\n  "Analytical engines",\n  "Music,\n]'), at: ABOUT, line: '"Music,' },
    { wrong: config('title = "Researcher"', "title = 'Babbage's friend'"), right: config('title = "Researcher"', 'title = "Babbage\'s friend"'), at: CONFIG, line: 'title = ' },
  ],
  'toml-quotes': [
    { wrong: config('title = "Researcher"', 'title = “Researcher”'), at: CONFIG, line: 'title = “Researcher”' },
    { wrong: edit(AWARDS, '["History", "Programs"]', '["History"， "Programs"]'), at: AWARDS, line: 'tags = ["History"， "Programs"]' },
  ],
  'percent': { wrong: config('[social]', 'avatar_size = 0.8\n\n[social]'), right: config('[social]', 'avatar_size = 80\n\n[social]'), at: CONFIG, line: 'avatar_size = 0.8' },
  'toml-backslash': { wrong: edit(AWARDS, 'date = "1980"', 'date = "\\1980"'), right: edit(AWARDS, 'date = "1980"', "date = '\\1980'"), at: AWARDS, line: 'date = "\\1980"' },
  'toml-duplicate': [
    { wrong: config('title = "Researcher"', 'title = "Researcher"\ntitle = "Countess"'), at: CONFIG, line: 'title = "Countess"' },
    // Switched off above, with the entries still below
    { wrong: config('[site]', 'badges = false\n\n[[badges]]\nname = "Oral"\n\n[site]'), at: CONFIG, line: '[[badges]]' },
  ],
  'toml-duplicate-block': { wrong: config('[features]', '[author]\n\n[features]'), at: CONFIG, line: '[author]' },
  'toml-single-brackets': [
    { wrong: edit('content/news.toml', '\n[[news]]', '\n[news]'), at: 'content/news.toml', line: '[news]' },
    { wrong: withFile('content/news.toml', files['content/news.toml'].replace('[[news]]', '[news]')), at: 'content/news.toml', line: '[news]' },
    { wrong: withFile(CONFIG, files[CONFIG].replaceAll('[[navigation]]', '[navigation]')), at: CONFIG, line: '[navigation]' },
  ],
  'toml-colon': { wrong: config('title = "Researcher"', 'title: "Researcher"'), at: CONFIG, line: 'title: "Researcher"' },
  'toml-switch': [
    { wrong: config('enable_likes = true', 'enable_likes = True'), at: CONFIG, line: 'enable_likes = True' },
    { wrong: config('enable_likes = true', 'enable_likes = yes # please'), at: CONFIG, line: 'enable_likes = yes' },
  ],
  'merge-marks': [
    { wrong: config('title = "Researcher"', merge('title = "Researcher"', 'title = "Countess"')), at: CONFIG, line: '<<<<<<< HEAD' },
    { wrong: edit('content/cv.md', 'Taught at home.', merge('Taught at home.', 'Taught by tutors.')), right: edit('content/cv.md', 'Taught at home.', `\`\`\`\n${merge('a', 'b')}\n\`\`\``), at: 'content/cv.md', line: '<<<<<<< HEAD' },
    { wrong: blog({ 'hello.md': goodPost.replace('title: Hello', merge('title: Hello', 'title: Bye')) }), at: POST, line: '<<<<<<< HEAD' },
  ],
  'encoding': { wrong: edit('content/cv.md', 'Taught', '\uFFFD\uFFFD'), at: 'content/cv.md', line: '�� at home.' },
  'unused-file': [
    { wrong: withFile('content/talks.toml', ''), right: withFile('content_zh/cv.toml', files[CV]), at: 'content/talks.toml' },
    { wrong: withFile('content_zh/cv-old.md', ''), right: withFile('content/README.md', 'How I work with these files'), at: 'content_zh/cv-old.md' },
  ],
  'unused-folder': [
    { wrong: withFile('content_fr/bio.md', 'Bonjour'), right: withFile('content_en/bio.md', 'Hello'), at: CONFIG, line: 'locales = ["en", "zh"]' },
    { wrong: config('enabled = true', 'enabled = false'), at: CONFIG, line: 'enabled = false' },
  ],
  'folder-name': {
    wrong: { ...config('"en", "zh"', '"en", "zh-TW"'), 'content_zh-TW/bio.md': '你好' },
    right: { ...config('"en", "zh"', '"en", "zh-TW"'), 'content_zh-tw/bio.md': '你好' },
    at: CONFIG, line: 'locales = ["en", "zh-TW"]',
  },
  'file-ending': { wrong: files, otherFiles: ['content/photo.jpg', 'content/blog/hello.markdown'], at: 'content/blog/hello.markdown' },
  'large-file': { wrong: files, publicFiles: { ...publicFiles, 'talk.mp4': 26 * 1024 * 1024 }, at: 'public/talk.mp4' },
  'template-text': [
    { wrong: config('ada@example.org', 'john.doe@example.com'), at: CONFIG, line: 'email = "john.doe@example.com"' },
    // A note that nobody sees does not count
    { wrong: config('ada@example.org"', 'john.doe@example.com"\n# email = "john.doe@example.com"'), right: config('ada@example.org"', 'ada@example.org"\n# email = "john.doe@example.com"'), at: CONFIG, line: 'email = "john.doe@example.com"' },
  ],

  // Fields
  'missing-field': [
    { wrong: config('title = "Ada Lovelace"\n', ''), at: CONFIG, line: '[site]' },
    { wrong: config('target = "cv"\n', ''), at: CONFIG, line: '[[navigation]]' },
    { wrong: edit(CV, 'source = "cv.md"\n', ''), at: CV },
  ],
  'missing-block': [
    { wrong: config('[site]\ntitle = "Ada Lovelace"\n', ''), right: config('[features]\nenable_likes = true\nenable_one_page_mode = false\n', ''), at: CONFIG },
    { wrong: withFile(AWARDS, 'type = "card"\ntitle = "Awards"\n'), right: withFile(AWARDS, 'type = "card"\ntitle = "Awards"\nitems = []\n'), at: AWARDS },
  ],
  'expects-text': [
    { wrong: config('"November 18, 2025"', '2025-11-18'), right: config('"November 18, 2025"', '2025'), at: CONFIG, line: 'last_updated = 2025-11-18' },
    { wrong: config('name = "Ada Lovelace"', 'name = 5'), at: CONFIG, line: 'name = 5' },
    { wrong: config('"ada@example.org"', '["ada@example.org", "ada@example.com"]'), at: CONFIG, line: 'email = ["ada@example.org", "ada@example.com"]' },
  ],
  'expects-one-text': { wrong: config('"Analytical Society"', '["Analytical Society", "Royal Society"]'), at: CONFIG, line: 'institution = ["Analytical Society", "Royal Society"]' },
  'expects-list': [
    { wrong: edit(AWARDS, '["History", "Programs"]', '"History"'), at: AWARDS, line: 'tags = "History"' },
    { wrong: edit(ABOUT, '["Analytical engines", "Music"]', '"Music"'), at: ABOUT, line: 'research_interests = "Music"' },
  ],
  'expects-blocks': { wrong: edit(AWARDS, '[[items]]', '[items]'), at: AWARDS, line: '[items]' },
  'expects-table': { wrong: config('[features]\nenable_likes = true\nenable_one_page_mode = false\n', '[[features]]\nenable_likes = true\n'), at: CONFIG, line: '[[features]]' },
  'expects-switch': { wrong: config('enable_likes = true', 'enable_likes = "false"'), at: CONFIG, line: 'enable_likes = "false"' },
  'expects-one-value': { wrong: edit(ABOUT, 'limit = 5', 'limit = [5, 10]'), at: ABOUT, line: 'limit = [5, 10]' },
  'expects-number': { wrong: edit(ABOUT, 'limit = 5', 'limit = "5"'), at: ABOUT, line: 'limit = "5"' },
  'list-name': [
    { wrong: withFile('content/news.toml', '[[events]]\ndate = "2025"\ncontent = "Hello"\n'), right: withFile('content/news.toml', '[[items]]\ndate = "2025"\ntitle = "Hello"\n'), at: 'content/news.toml', line: '[[events]]' },
    { wrong: edit(AWARDS, '[[items]]', '[[awards]]'), at: AWARDS, line: '[[awards]]' },
    { wrong: withFile(ABOUT, files[ABOUT].replaceAll('[[sections]]', '[[parts]]')), at: ABOUT, line: '[[parts]]' },
  ],
  'unknown-value': [
    { wrong: config('mode = "auto"', 'mode = "browser"'), at: CONFIG, line: 'mode = "browser"' },
    { wrong: edit(ABOUT, 'filter = "selected"', 'filter = "best"'), right: edit(ABOUT, 'filter = "selected"', 'filter = "all"'), at: ABOUT, line: 'filter = "best"' },
  ],
  'unknown-field': [
    { wrong: config('[features]', '[features]\nmusic = true'), right: config('[features]', 'my_lab = "https://example.org/lab"\n\n[features]'), at: CONFIG, line: 'music = true' },
    { wrong: config('[features]', 'emails = [{ address = "ada@example.org" }]\n\n[features]'), right: config('[features]', 'phones = ["1234", "5678"]\n\n[features]'), at: CONFIG, line: 'emails = [' },
  ],
  'misplaced-field': { wrong: edit(PUBLICATIONS, files[PUBLICATIONS], `${files[PUBLICATIONS]}\n[[buttons]]\nfield = "poster"\nnumbering = "up"\n`), at: PUBLICATIONS, line: 'numbering = "up"' },
  'misspelt-field': [
    { wrong: config('enable_likes', 'enable_like'), at: CONFIG, line: 'enable_like = true' },
    { wrong: config('last_updated', 'lastUpdated'), at: CONFIG, line: 'lastUpdated = "November 18, 2025"' },
    { wrong: edit(AWARDS, 'subtitle', 'subtilte'), at: AWARDS, line: 'subtilte = "Computing Society"' },
  ],
  'moved-field': [
    { wrong: config('[social]\nemail = "ada@example.org"', 'email = "ada@example.org"\n\n[social]'), at: CONFIG, line: 'email = "ada@example.org"' },
    { wrong: edit(ABOUT, 'title = "About"', 'title = "About"\ndescription = "Me"'), at: ABOUT, line: 'description = "Me"' },
  ],
  'default-only': [
    { wrong: edit('content_zh/config.toml', '[author]', '[author]\navatar_size = 80'), right: edit('content_zh/config.toml', '[author]', '[author]\navatar_shape = "circle"'), at: 'content_zh/config.toml', line: 'avatar_size = 80' },
    { wrong: edit('content_zh/config.toml', '[author]', '[features]\nenable_likes = false\n\n[author]'), at: 'content_zh/config.toml', line: '[features]' },
    ...['url = "https://ada.example.org"', 'favicon = "/icon.svg"'].map((line) => ({ wrong: edit('content_zh/config.toml', '[author]', `${line}\n[author]`), right: edit('content_zh/config.toml', '[author]', 'last_updated = "2025 年 11 月"\n[author]'), at: 'content_zh/config.toml', line })),
  ],
  'email': { wrong: config('ada@example.org', 'ada(at)example.org'), right: config('ada@example.org', ''), at: CONFIG, line: 'email = "ada(at)example.org"' },
  'web-address': [
    { wrong: withFile('content/collaborators.toml', '[[people]]\nname = "Luigi"\nhomepage = "luigi menabrea"\n'), right: withFile('content/collaborators.toml', '[[people]]\nname = "Luigi"\nhomepage = "example.org/luigi"\n'), at: 'content/collaborators.toml', line: 'homepage = ' },
    { wrong: config('https://github.com/ada-lovelace', 'javascript:alert(1)'), at: CONFIG, line: 'github = "javascript:alert(1)"' },
    { wrong: config('href = "/slides.pdf"', 'href = "slides"'), right: config('href = "/slides.pdf"', 'href = "www.example.org"'), at: CONFIG, line: 'href = "slides"' },
    { wrong: config('https://github.com/ada-lovelace', 'https:/github.com/ada-lovelace'), right: config('https://github.com/ada-lovelace', 'example.org:8080/ada'), at: CONFIG, line: 'github = "https:/github.com/ada-lovelace"' },
    { wrong: config('https://github.com/ada-lovelace', 'https://'), right: config('https://github.com/ada-lovelace', 'tel:+441234'), at: CONFIG, line: 'github = "https://"' },
    { wrong: config('"https://github.com/ada-lovelace"', "'C:\\Users\\ada\\cv.pdf'"), at: CONFIG, line: "github = 'C:\\Users\\ada\\cv.pdf'" },
    { wrong: withFile('content/collaborators.toml', '[[people]]\nname = "Luigi"\nhomepage = "C:/Users/ada/index.html"\n'), at: 'content/collaborators.toml', line: 'homepage = ' },
    { wrong: config('[social]', 'avatar_link = "my lab"\n\n[social]'), at: CONFIG, line: 'avatar_link = "my lab"' },
    { wrong: edit('content/bio.md', '(/slides.pdf)', '(www.example.org)'), at: 'content/bio.md', line: '(www.example.org)' },
    { wrong: edit('content/bio.md', '(/slides.pdf)', '(example.org/ada)'), at: 'content/bio.md', line: '(example.org/ada)' },
  ],
  'color': [
    { wrong: config('accent = "#1e5aa8"', 'accent = "bleu"'), right: config('accent = "#1e5aa8"', 'accent = "navy"'), at: CONFIG, line: 'accent = "bleu"' },
    { wrong: config('background = "black"', 'background = "#12"'), at: CONFIG, line: 'background = "#12"' },
  ],
  'date': [
    { wrong: edit(AWARDS, '"1980"', '"1980-13"'), right: edit(AWARDS, '"1980"', '"1978 – 至今"'), at: AWARDS, line: 'date = "1980-13"' },
    { wrong: edit('content/news.toml', '"2025-11"', '"2025-02-30"'), right: edit('content/news.toml', '"2025-11"', '"2025.2.3"'), at: 'content/news.toml', line: 'date = "2025-02-30"' },
    { wrong: config('"November 18, 2025"', '"November 18"'), right: config('"November 18, 2025"', '"ongoing"'), at: CONFIG, line: 'last_updated = "November 18"' },
  ],

  // Menu and pages
  'menu-name': [
    { wrong: config('title = "Awards"', 'title = ""'), at: CONFIG, line: 'title = ""' },
    { wrong: edit('content_zh/config.toml', 'title = "论文"', 'title = " "'), right: edit('content_zh/config.toml', 'title = "论文"', 'hidden = true\ntitle = " "'), at: 'content_zh/config.toml', line: 'title = " "' },
  ],
  'page-missing': [
    { wrong: without(AWARDS), at: CONFIG, line: 'target = "awards"' },
    { wrong: edit('content_zh/config.toml', 'target = "publications"', 'target = "blog"'), at: 'content_zh/config.toml', line: 'target = "blog"' },
  ],
  'page-similar': { wrong: config('target = "awards"', 'target = "award"'), at: CONFIG, line: 'target = "award"' },
  'page-translation-only': { wrong: { ...without(CV), 'content_zh/cv.toml': files[CV] }, right: withFile('content_zh/cv.toml', files[CV]), at: CONFIG, line: 'target = "cv"' },
  'page-not-built': {
    wrong: { ...edit('content_zh/config.toml', 'target = "publications"\nhref = "/publications"', 'target = "talks"\nhref = "/talks"'), 'content/talks.toml': files[AWARDS] },
    right: onePage({ ...edit('content_zh/config.toml', 'target = "publications"\nhref = "/publications"', 'target = "talks"\nhref = "/talks"'), 'content/talks.toml': files[AWARDS] }),
    at: 'content_zh/config.toml', line: 'target = "talks"',
  },
  'page-kind': { wrong: config('type = "page"\ntarget = "cv"', 'type = "link"\ntarget = "cv"'), right: config('type = "link"', 'type = "section"'), at: CONFIG, line: 'type = "link"' },
  'page-address': [
    { wrong: config('href = "/cv"', 'href = "/resume"'), right: onePage(config('href = "/cv"', 'href = "/resume"')), at: CONFIG, line: 'href = "/resume"' },
    { wrong: config('href = "/cv"', 'href = "cv"'), right: config('href = "/cv"', 'href = "/#cv"'), at: CONFIG, line: 'href = "cv"' },
    { wrong: config('href = "/"', 'href = "/about"'), right: config('href = "/cv"', 'href = "https://example.org/cv"'), at: CONFIG, line: 'href = "/about"' },
  ],
  'address-sign': [
    { wrong: { ...config('target = "cv"\nhref = "/cv"', 'target = "q&a?"\nhref = "/q&a?"'), 'content/q&a?.toml': files[CV] }, right: { ...config('target = "cv"\nhref = "/cv"', 'target = "q&a"\nhref = "/q&a"'), 'content/q&a.toml': files[CV] }, at: CONFIG, line: 'target = "q&a?"' },
    { wrong: { ...config('target = "cv"\nhref = "/cv"', 'target = "c#"\nhref = "/c#"'), 'content/c#.toml': files[CV] }, at: CONFIG, line: 'target = "c#"' },
  ],
  'address-reserved': { wrong: { ...config('target = "cv"\nhref = "/cv"', 'target = "prism"\nhref = "/prism"'), 'content/prism.toml': files[CV] }, at: CONFIG, line: 'target = "prism"' },
  'address-language': {
    wrong: { ...config('target = "cv"\nhref = "/cv"', 'target = "zh"\nhref = "/zh"'), 'content/zh.toml': files[CV] },
    right: { ...config('target = "cv"\nhref = "/cv"', 'target = "fr"\nhref = "/fr"'), 'content/fr.toml': files[CV] },
    at: CONFIG, line: 'target = "zh"',
  },
  'language-folder': { wrong: files, publicFiles: { ...publicFiles, 'zh/map.png': 10 }, at: 'public/zh/map.png' },
  'address-taken': [
    {
      wrong: { ...config('target = "awards"\nhref = "/awards/"', 'target = "CV"\nhref = "/CV"'), 'content/CV.toml': files[AWARDS] },
      right: config('type = "link"\ntarget = "slides"\nhref = "/slides.pdf"', 'type = "page"\ntarget = "about"\nhref = "/#news"'),
      at: CONFIG, line: 'target = "cv"',
    },
  ],
  'address-public': [
    { wrong: files, publicFiles: { ...publicFiles, 'cv/index.html': 10 }, at: CONFIG, line: 'target = "cv"' },
    { wrong: files, publicFiles: { ...publicFiles, 'index.html': 10 }, at: CONFIG, line: 'target = "about"' },
  ],
  'address-file': { wrong: files, publicFiles: { ...publicFiles, cv: 10 }, at: CONFIG, line: 'target = "cv"' },
  'page-type': [
    { wrong: edit(CV, 'type = "text"', 'type = "markdown"'), at: CV, line: 'type = "markdown"' },
    { wrong: edit(CV, 'type = "text"', 'type = "about"'), right: withFile(CV, 'type = "about"\ntitle = "CV"\n[[sections]]\ntype = "markdown"\nsource = "cv.md"\n'), at: CV, line: 'type = "about"' },
  ],
  'page-type-missing': [
    { wrong: withFile(AWARDS, `${files[AWARDS].replace('type = "card"\n', '')}\n[[sections]]\ntype = "markdown"\ncontent = "More"\n`), right: withFile(AWARDS, '[[sections]]\ntype = "markdown"\ncontent = "More"\n'), at: AWARDS, line: 'title = "Awards"' },
    { wrong: edit(CV, 'type = "text"\n', ''), right: edit(ABOUT, 'type = "about"\n', ''), at: CV, line: 'title = "CV"' },
    { wrong: withFile(CV, 'title = "CV"\n'), right: withFile(CV, 'title = "CV"\n[[sections]]\ntype = "markdown"\nsource = "cv.md"\n'), at: CV, line: 'title = "CV"' },
  ],
  'home-type': { wrong: edit(ABOUT, 'type = "about"', 'type = "text"'), at: ABOUT, line: 'type = "text"' },
  'section-type': [
    { wrong: edit(ABOUT, 'type = "list"', 'type = "events"'), right: edit(ABOUT, 'type = "list"', 'type = "timeline"'), at: ABOUT, line: 'type = "events"' },
    { wrong: onePage(edit(ABOUT, 'type = "list"', 'type = "events"')), at: ABOUT, line: 'type = "events"' },
    { wrong: withFile(CV, `${files[CV]}[[sections]]\ntype = "map"\n`), at: CV, line: 'type = "map"' },
  ],
  'source-missing': [
    { wrong: without('content/cv.md'), at: CV, line: 'source = "cv.md"' },
    { wrong: edit(ABOUT, 'source = "news.toml"', 'source = "events.toml"'), right: edit(ABOUT, 'source = "news.toml"', 'source = "awards.toml"'), at: ABOUT, line: 'source = "events.toml"' },
    { wrong: without('content/my.css'), right: config('css = "my.css"', 'css = ""'), at: CONFIG, line: 'css = "my.css"' },
  ],
  'source-similar': { wrong: edit(CV, 'cv.md', 'CV.md'), at: CV, line: 'source = "CV.md"' },
  'source-kind': [
    { wrong: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "custom"\ncomponent = "PaperMap"\nsource = "publications.bib"\n`), components: ['PaperMap'], at: ABOUT, line: 'source = "publications.bib"' },
    { wrong: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "list"\nsource = "cv.md"\n`), at: ABOUT, line: 'source = "cv.md"' },
  ],
  'component-missing': {
    wrong: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "custom"\ncomponent = "Engine"\n`),
    right: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "custom"\ncomponent = "PaperMap"\n[sections.props]\nzoom = 4\n`),
    components: ['PaperMap'], at: ABOUT, line: 'component = "Engine"',
  },
  'component-similar': ['paper-map', 'PaperMap.tsx', 'custom/sections/PaperMap.tsx'].map((name) => (
    { wrong: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "custom"\ncomponent = "${name}"\n`), components: ['PaperMap'], at: ABOUT, line: `component = "${name}"` })),
  'css-place': [
    { wrong: withFile('content_zh/my.css', 'a{}'), at: 'content_zh/my.css' },
    { wrong: files, publicFiles: { ...publicFiles, 'custom.css': 10 }, at: 'public/custom.css' },
  ],
  'no-slash': [
    { wrong: config('"/ada.jpg"', '"ada.jpg"'), right: config('"/ada.jpg"', '"https://example.org/ada.jpg"'), at: CONFIG, line: 'avatar = "ada.jpg"' },
    { wrong: config('href = "/slides.pdf"', 'href = "../slides.pdf#page=2"'), right: config('href = "/slides.pdf"', 'href = "/slides.pdf#page=2"'), at: CONFIG, line: 'href = "../slides.pdf#page=2"' },
  ],
  'section-field': [
    { wrong: edit(ABOUT, 'source = "news.toml"', 'source = "news.toml"\ncolumns = 2'), right: edit(ABOUT, 'source = "news.toml"', 'source = "news.toml"\nlimit = 2'), at: ABOUT, line: 'columns = 2' },
    {
      wrong: edit(ABOUT, 'source = "news.toml"', '[[sections.items]]\ntitle = "Talk"\nimage = "/ada.jpg"'),
      right: edit(ABOUT, 'type = "list"\ntitle = "News"\nsource = "news.toml"', 'type = "cards"\n[[sections.items]]\ntitle = "Talk"\nimage = "/ada.jpg"'),
      at: ABOUT, line: 'image = "/ada.jpg"',
    },
  ],
  'gallery-picture': {
    wrong: edit(ABOUT, 'type = "list"\ntitle = "News"\nsource = "news.toml"', 'type = "gallery"\n[[sections.items]]\ntitle = "Talk"'),
    right: edit(ABOUT, 'type = "list"\ntitle = "News"\nsource = "news.toml"', 'type = "gallery"\n[[sections.items]]\ntitle = "Talk"\nimage = "/ada.jpg"'),
    at: ABOUT, line: '[[sections.items]]',
  },
  'section-no-blog': {
    wrong: edit(ABOUT, 'type = "list"\ntitle = "News"\nsource = "news.toml"', 'type = "posts"'),
    right: { ...blog({ 'hello.md': goodPost, 'other.md': goodPost }), [ABOUT]: `${files[ABOUT]}\n[[sections]]\ntype = "posts"\nlimit = 2\n` },
    at: ABOUT, line: 'type = "posts"',
  },
  'entry-empty': [
    { wrong: withFile('content/news.toml', `${files['content/news.toml']}\n[[news]]\ndate = "2023"\n`), at: 'content/news.toml', line: '[[news]]' },
    { wrong: withFile(AWARDS, `${files[AWARDS]}\n[[items]]\ndate = "2023"\ntitle = ""\n`), right: withFile(AWARDS, `${files[AWARDS]}\n[[items]]\nimage = "/ada.jpg"\n`), at: AWARDS, line: '[[items]]' },
    { wrong: edit(ABOUT, 'source = "news.toml"', '[[sections.items]]\nplace = "London"'), at: ABOUT, line: '[[sections.items]]' },
  ],
  'source-unused': [
    { wrong: edit(ABOUT, 'source = "news.toml"', 'source = "news.toml"\nitems = [{ content = "Hello" }]'), right: edit(ABOUT, 'source = "news.toml"', 'source = "news.toml"\nitems = []'), at: ABOUT, line: 'source = "news.toml"' },
    { wrong: edit(ABOUT, 'source = "bio.md"', 'source = "bio.md"\ncontent = "Hello"'), right: edit(ABOUT, 'source = "bio.md"', 'source = "bio.md"\ncontent = ""'), at: ABOUT, line: 'source = "bio.md"' },
    {
      wrong: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "custom"\ncomponent = "PaperMap"\nsource = "news.toml"\nitems = [{ title = "Hello" }]\n`),
      right: withFile(ABOUT, `${files[ABOUT]}\n[[sections]]\ntype = "custom"\ncomponent = "PaperMap"\nsource = "news.toml"\ncontent = "Hello"\n`),
      components: ['PaperMap'], at: ABOUT, line: 'source = "news.toml"',
    },
  ],
  'section-empty': [
    { wrong: edit(ABOUT, 'source = "bio.md"\n', ''), right: edit(ABOUT, 'source = "bio.md"', 'content = "Hello"'), at: ABOUT, line: 'type = "markdown"' },
    { wrong: edit(ABOUT, 'source = "news.toml"', 'source = ""'), right: edit(ABOUT, 'source = "news.toml"', 'items = [{ date = "2025", content = "Hello" }]'), at: ABOUT, line: 'type = "list"' },
  ],
  'public-missing': [
    { wrong: config('https://github.com/ada-lovelace', '/my-code.html'), right: config('https://github.com/ada-lovelace', 'ada-lovelace'), at: CONFIG, line: 'github = "/my-code.html"' },
    { wrong: config('href = "/slides.pdf"', 'href = "talk-2024.pdf"'), right: config('href = "/slides.pdf"', 'href = "slides.pdf"'), at: CONFIG, line: 'href = "talk-2024.pdf"' },
    { wrong: config('"/ada.jpg"', '"/photo-of-me.png"'), at: CONFIG, line: 'avatar = "/photo-of-me.png"' },
    { wrong: edit('content/cv.md', 'Taught at home', '[Certificate](/certificate.pdf)'), right: edit('content/cv.md', 'Taught at home', '[Home](/) [Notes](https://example.org/notes.pdf) [top](#education) `[a](/b)`'), at: 'content/cv.md', line: '[Certificate](/certificate.pdf).' },
    { wrong: edit('content/cv.md', 'Taught at home', '\n\n/run.mp4\n\nTaught'), right: edit('content/cv.md', 'Taught at home', 'See /run.mp4'), at: 'content/cv.md', line: '/run.mp4' },
    { wrong: edit(AWARDS, '(/publications)', '(/books)'), at: AWARDS, line: 'content = "For the [notes](/books)."' },
    {
      wrong: { ...withFile('content/my.css', '/* url(old.png) */\n@import "fonts.css";'), 'content/fonts.css': 'a{}' },
      right: withFile('content/my.css', '@import url("https://example.org/a.css");\na { background: url(ada.jpg), url("/ada.jpg"), url(#dots), url("data:image/svg+xml,%3Csvg/%3E") }'),
      at: 'content/my.css', line: '@import "fonts.css";',
    },
  ],
  'public-similar': [
    { wrong: edit('content/cv.md', 'Taught at home', '[Slides](slides.pdf)'), right: edit('content/cv.md', 'Taught at home', '[Slides](../slides.pdf)'), at: 'content/cv.md', line: '[Slides](slides.pdf).' },
    { wrong: config('"/ada.jpg"', '"/Ada.JPG"'), at: CONFIG, line: 'avatar = "/Ada.JPG"' },
    { wrong: config('"/ada.jpg"', '"/public/ada.jpg"'), at: CONFIG, line: 'avatar = "/public/ada.jpg"' },
    { wrong: bib('engine.png', 'engine.jpg'), right: bib('{engine.png}', '{{engine.png}}'), at: BIB, line: 'preview = {engine.jpg}' },
  ],

  'link-space': [
    { wrong: edit('content/cv.md', 'Taught at home', 'Taught at\nhome, see [my **CV**](/My CV 2025.pdf)'), right: edit('content/cv.md', 'Taught at home', '[CV](/slides.pdf "My CV"), [CV](/slides.pdf) (/a b), `[CV](/a b)`, [1](a b)'), at: 'content/cv.md', line: '[my **CV**](/My CV 2025.pdf)' },
    { wrong: edit(AWARDS, '(/publications)', '(https://example.org/a b.pdf)'), at: AWARDS, line: 'content = "For the [notes](https://example.org/a b.pdf)."' },
  ],
  'public-path': { wrong: blog({ 'hello.md': `${goodPost}![x](images/a.png)` }), right: blog({ 'hello.md': `${goodPost}![x](/ada.jpg) [y](../other)`, 'other.md': goodPost }), at: POST, line: '![x](images/a.png)' },

  'link-file': [
    { wrong: blog({ 'hello.md': `${goodPost}[a](other.md) [b](other.md#x)`, 'other.md': goodPost }), right: blog({ 'hello.md': `${goodPost}[a](/notes/other#x)`, 'other.md': goodPost }), at: POST, line: '[a](other.md)' },
    { wrong: edit('content/bio.md', '/publications', '/content/cv.md'), at: 'content/bio.md', line: '(/content/cv.md)' },
  ],
  'anchor-missing': [
    { wrong: blog({ 'hello.md': `${goodPost}\n## My results\n\n[a](#results)` }), right: blog({ 'hello.md': `${goodPost}\n## My results\n\n[a](#my-results) [b](#)` }), at: POST, line: '[a](#results)' },
    { wrong: edit('content/cv.md', 'Taught at home', '[a](#studies)'), right: { ...edit('content/cv.md', 'Taught at home', '[a](#education) [b](#more)'), [CV]: `${files[CV]}\n[[sections]]\nid = "more"\ntype = "markdown"\ncontent = "x"\n` }, at: 'content/cv.md', line: '[a](#studies)' },
  ],
  'note-missing': { wrong: blog({ 'hello.md': `${goodPost}\nSo.[^2]` }), right: blog({ 'hello.md': `${goodPost}\nSo.\\[^2] \`[^3]\`` }), at: POST, line: 'So.[^2]' },
  'html-as-text': { wrong: blog({ 'hello.md': `${goodPost}\n<img src="/ada.jpg" width="200">` }), right: blog({ 'hello.md': `${goodPost}\nH<sub>2</sub>O is a List<String><br>\n\n<!-- x -->\n\n\`<img>\`` }), at: POST, line: '<img src=' },
  'table-cells': { wrong: blog({ 'hello.md': `${goodPost}\n| a | b |\n| - | - |\n| \`c|d\` | $|x|$ |` }), right: blog({ 'hello.md': `${goodPost}\n| a | b |\n| - | - |\n| \`c\\|d\` | $x$ |\n| 1 |` }), at: POST, line: '`c|d`' },

  // Formulas
  'formula-brackets': [
    { wrong: blog({ 'hello.md': `${goodPost}\nThe \\(a^2\\) here` }), right: blog({ 'hello.md': `${goodPost}\n$a^2$ and \\[sic\\] and \\[1\\] and \`\\(a^2\\)\`` }), at: POST, line: 'The \\(a^2\\) here' },
    { wrong: blog({ 'hello.md': `${goodPost}\n\\[\nb = 2\n\\]` }), at: POST, line: '\\[' },
  ],
  'formula-open': { wrong: blog({ 'hello.md': `${goodPost}\n$$ x = 1\n\nText` }), right: blog({ 'hello.md': `${goodPost}\n$$ x = 1\n+ 2 $$\n\n\`\`\`\n$$ x\n\`\`\`` }), at: POST, line: '$$ x = 1' },
  'formula-mistake': [
    { wrong: blog({ 'hello.md': `${goodPost}\n$$x\n= 1$$\n\nThe $\\frac{1$ here` }), right: blog({ 'hello.md': `${goodPost}\n$\\frac{1}{2}$ for $5 and $6 { ` }), at: POST, line: 'The $\\frac{1$ here' },
  ],

  // Blog
  'site-address': { wrong: config('url = "https://ada.example.org"\n', ''), at: CONFIG, line: '[site]' },
  'blog-off': { wrong: { ...blog({ 'hello.md': goodPost, 'other.md': goodPost }), [CONFIG]: files[CONFIG] }, right: blog({ 'hello.md': goodPost, 'other.md': goodPost }), at: 'content/notes.toml' },
  'blog-empty': { wrong: blog({}), right: blog({ 'hello.md': goodPost }), at: 'content/notes.toml', line: 'source = "notes"' },
  'post-settings': [
    { wrong: blog({ 'hello.md': goodPost.replace('date: ', 'date:') }), right: blog({ 'hello.md': goodPost.replace('title: Hello', 'title: Hello: again\ncover:\nlinks:') }), at: POST, line: 'date:2025-11-18' },
    { wrong: blog({ 'hello.md': goodPost.replace('title: ', 'title：') }), right: blog({ 'hello.md': `\n${goodPost}` }), at: POST, line: 'title：Hello' },
    { wrong: blog({ 'hello.md': goodPost.replace('[Music]', '[Music') }), at: POST, line: 'tags: [Music' },
  ],
  'post-duplicate': { wrong: blog({ 'hello.md': goodPost.replace('date:', 'title: Lion\ndate:') }), at: POST, line: 'title: Lion' },
  'post-tab': { wrong: blog({ 'hello.md': goodPost.replace('[Music]', '\n\t- Music') }), right: blog({ 'hello.md': goodPost.replace('[Music]', '\n  - Music') }), at: POST, line: '\t- Music' },
  'post-fence': [
    { wrong: blog({ 'hello.md': goodPost.replace('---\nSee', '\nSee') }), right: blog({ 'hello.md': goodPost }), at: POST, line: 'title: Hello' },
    { wrong: blog({ 'hello.md': goodPost.slice(4).replace('---\n', '\n') }), at: POST, line: 'title: Hello' },
    { wrong: blog({ 'hello.md': '+++\ntitle = "Hello"\n+++\nText' }), at: POST, line: '+++' },
  ],
  'post-links': { wrong: blog({ 'hello.md': goodPost.replace('---\nSee', 'links:\n  code: https://example.org\n---\nSee') }), right: blog({ 'hello.md': goodPost.replace('---\nSee', 'links:\n  - url: https://example.org\n---\nSee') }), at: POST, line: 'links:' },
  'blog-folder': {
    wrong: { ...blog({ 'hello.md': goodPost }), 'content_zh/notes.toml': 'type = "blog"\nsource = "notes-zh"\n' },
    right: { ...blog({ 'hello.md': goodPost }), 'content_zh/notes.toml': 'type = "blog"\ntitle = "笔记"\n' },
    at: 'content_zh/notes.toml', line: 'source = "notes-zh"',
  },
  'link-draft': { wrong: blog({ 'hello.md': goodPost, 'other.md': goodPost.replace('title', 'draft: true\ntitle') }), right: blog({ 'hello.md': goodPost, 'other.md': goodPost }), at: POST, line: 'See [the tag](/notes/tags/music) and [the other](/notes/other).[^1]' },
  'post-title': { wrong: blog({ 'hello.md': '---\ndate: 2025-11-18\n---\nText' }), right: { ...blog({ 'hello.md': '---\ndate: 2025-11-18\n---\n# Hello\nText' }), 'content_zh/notes/hello.md': '---\ntitle: ""\n---\n文字' }, at: POST, line: '---' },
  'post-date': [
    { wrong: blog({ 'hello.md': '# Hello' }), right: blog({ '2025-11-18-hello.md': '# Hello' }), at: POST, line: '# Hello' },
    { wrong: blog({ 'hello.md': goodPost.replace('2025-11-18', 'Fall 2025') }), right: blog({ 'hello.md': goodPost.replace('2025-11-18', '2025年11月18日') }), at: POST, line: 'date: Fall 2025' },
  ],
  'post-future': [
    { wrong: blog({ 'hello.md': goodPost.replace('2025-11-18', '2999-05-01') }), right: blog({ 'hello.md': goodPost.replace('2025-11-18', '2999-05-01\ndraft: true') }), at: POST, line: 'date: 2999-05-01' },
    { wrong: blog({ 'hello.md': goodPost.replace('2025-11-18', '2999') }), right: blog({ 'hello.md': goodPost.replace('2025-11-18', new Date().toLocaleDateString('sv-SE')) }), at: POST, line: 'date: 2999' },
  ],
  'post-draft-files': {
    wrong: { ...blog({ 'hello.md': goodPost.replace('tags:', 'draft: true\ntags:') }), 'content_zh/notes/hello.md': '---\ntitle: 你好\n---\n![图](/secret.png)\n' },
    right: blog({ 'hello.md': goodPost.replace('tags:', 'draft: true\ncover: /ada.jpg\ntags:') }),
    at: 'content_zh/notes/hello.md', line: '![图](/secret.png)', publicFiles: { ...publicFiles, 'secret.png': 10 },
  },
  'post-paper': { wrong: blog({ 'hello.md': goodPost.replace('tags:', 'papers: [nobody1900]\ntags:') }), right: { ...blog({ 'hello.md': goodPost.replace('tags:', `papers: [${KEY}, early]\ntags:`) }), 'content/preprints.bib': '@misc{early, title = {Early}}\n' }, at: POST, line: 'papers: [nobody1900]' },
  'post-paper-misspelt': { wrong: blog({ 'hello.md': goodPost.replace('tags:', `papers: [${KEY}x]\ntags:`) }), at: POST, line: `papers: [${KEY}x]` },
  'post-same-address': { wrong: blog({ 'hello.md': goodPost, 'Hello!.md': goodPost }), right: blog({ 'hello.md': goodPost, 'other.md': goodPost }), at: POST },

  // Languages
  'locale-code': [
    { wrong: config('"en", "zh"', '"en", "中文"'), right: withFile('content/config.toml', files[CONFIG].replaceAll('"zh"', '"zh_CN"').replace('zh =', 'zh-cn =')), at: CONFIG, line: 'locales = ["en", "中文"]' },
    { wrong: config('"en", "zh"', '"English", "zh"'), at: CONFIG, line: 'locales = ["English", "zh"]' },
  ],
  'locale-country': { wrong: config('"en", "zh"', '"en", "cn"'), at: CONFIG, line: 'locales = ["en", "cn"]' },
  'locale-name': {
    wrong: { ...config('"en", "zh"', '"en", "zh", "qaa"'), 'content_qaa/bio.md': 'x' }, right: { ...withFile(CONFIG, files[CONFIG].replace('"en", "zh"', '"en", "zh", "pt-br", "fr"').replace('[i18n.labels]', '[i18n.labels]\nfr = "fr"')), 'content_pt-br/bio.md': 'x', 'content_fr/bio.md': 'x' },
    at: CONFIG, line: 'locales = ["en", "zh", "qaa"]',
  },
  'locale-default': { wrong: config('default_locale = "en"', 'default_locale = "fr"'), at: CONFIG, line: 'default_locale = "fr"' },
  'locale-folder': { wrong: config('"en", "zh"', '"en", "zh", "fr"'), right: { ...config('default_locale = "en"', 'default_locale = "zh"') }, at: CONFIG, line: 'locales = ["en", "zh", "fr"]' },

  // Papers
  'bib-duplicate-key': { wrong: bib('ada1844music', 'ada1843notes'), at: BIB, line: '@inproceedings{ada1843notes,' },
  'bib-link': { wrong: bib('https://github.com/ada-lovelace/engine', 'coming soon'), right: bib('https://github.com/ada-lovelace/engine', 'github.com/ada-lovelace/engine'), at: BIB, line: 'code = {coming soon},' },
  'bib-misspelt-field': { wrong: bib('abstract =', 'abstarct ='), right: bib('number =', 'issue ='), at: BIB, line: 'abstarct = {A program for Bernoulli numbers.},' },
  'bib-repeated-field': { wrong: bib('volume = {3},', 'volume = {3},\n  volume = {4},'), at: BIB, line: 'volume = {4},' },
  'bib-missing-field': { wrong: bib('  author = {Ada Lovelace},\n', ''), right: bibText(`${files[BIB]}\n@inproceedings{c, title = {T}, author = {A}, crossref = {vol}}\n@proceedings{vol, title = {V}, year = 1850}\n@set{s, entryset = {c}}`), at: BIB, line: '@inproceedings{ada1844music,' },
  'bib-year': [
    { wrong: bib('year = 1844', 'x = 1'), right: bib('year = 1844', 'date = {1844-01-01}'), at: BIB, line: '@inproceedings{ada1844music,' },
    { wrong: bib('year = {1843}', 'year = {in press}'), at: BIB, line: 'year = {in press},' },
  ],
  'bib-month': { wrong: bib('month = sep', 'month = {autumn}'), right: bib('month = sep', 'month = {September}'), at: BIB, line: 'month = {autumn},' },
  'bib-selected': { wrong: bib('selected = {true}', 'selected = {home}'), right: bib('selected = {true}', 'Selected = {Yes}'), at: BIB, line: 'selected = {home},' },
  'bib-authors': { wrong: bib('Lovelace, Ada* and Menabrea, Luigi', 'Ada Lovelace, Luigi Menabrea, Charles Babbage'), at: BIB, line: 'author = {Ada Lovelace, Luigi Menabrea, Charles Babbage},' },
  'bib-one-author': [
    { wrong: bib('{Ada Lovelace}', '{Ada Lovelace, Alan Turing}'), right: bib('{Ada Lovelace}', '{García Márquez, Gabriel José and Turing, Alan and Lovelace, Ada}'), at: BIB, line: 'author = {Ada Lovelace, Alan Turing},' },
    { wrong: bib('{Ada Lovelace}', '{{Ada Lovelace and Alan Turing}}'), right: bib('{Ada Lovelace}', '{{Analytical Society} and van der Berg, Jan Peter}'), at: BIB, line: 'author = {{Ada Lovelace and Alan Turing}},' },
  ],
  'bib-owner': { wrong: bibText('@article{a, title = {T}, author = {A. A. Lovelace}, year = 1843}'), right: bibText('@book{a, title = {T}, editor = {Lovelace, Ada#}, year = 1843}'), at: CONFIG, line: 'name = "Ada Lovelace"' },
  'bib-latex': {
    wrong: bib('A program', 'A \\foo{program}'), right: bib('A program', '100\\% \\textbf{sure} \\& \\emph{f\\"ast}, $\\foo$ in {\\ensuremath{\\Lambda}}CDM, {\\mnras}'),
    at: BIB, line: 'abstract = {A \\foo{program} for Bernoulli numbers.},',
  },
  'bib-formula': {
    wrong: bib('A program', 'A program for $\\ce{H2O}$'), right: bib('A program', 'From $5 to $10, $\\Lambda_{\\overline{\\rm MS}}$, \\(x^2\\)'),
    at: BIB, line: 'abstract = {A program for $\\ce{H2O}$ for Bernoulli numbers.},',
  },
  'bib-stray-at': { wrong: bibText(`@article ada2000, title = {T}}\n${files[BIB]}`), right: bibText(`Contact ada@example.org\n% @article{old, title = {Old}}\n@string{a = "b"}\n${files[BIB]}`), at: BIB, line: '@article ada2000' },
  'bib-key': { wrong: bib('{ada1844music,', '{ada 1844 music,'), right: bib('{ada1844music,', '{ada1844music ,'), at: BIB, line: '@inproceedings{ada 1844 music,' },
  'bib-key-comma': { wrong: bib('{ada1844music,', '{ada1844music'), at: BIB, line: '@inproceedings{ada1844music' },
  'bib-empty': { wrong: bibText(`@article{todo}\n${files[BIB]}`), at: BIB, line: '@article{todo}' },
  'bib-field': [
    { wrong: bib('title = {Music by Machine}', 'title {Music by Machine}'), at: BIB, line: 'title {Music by Machine},' },
    { wrong: bib('note = {Invited}', 'invited\nnote={Invited}'), at: BIB, line: 'invited' },
  ],
  'bib-bare-value': { wrong: bib('month = sep', 'month = September'), right: bib('year = 1844,', 'year = 1844'), at: BIB, line: 'month = September,' },
  'bib-comma': { wrong: bib('volume = {3},', 'volume = {3}'), at: BIB, line: 'volume = {3}' },
  'bib-unclosed-value': [
    { wrong: bib('title = {Music by Machine},', 'title = {Music by Machine,'), at: BIB, line: 'title = {Music by Machine,' },
    { wrong: bib('journal = {Scientific Memoirs},', 'journal = "Scientific Memoirs,'), at: BIB, line: 'journal = "Scientific Memoirs,' },
  ],
  'bib-unclosed-entry': [
    { wrong: bib('preview = {engine.png}\n}', 'preview = {engine.png}\n'), at: BIB, line: 'preview = {engine.png}' },
    { wrong: bibText(files[BIB].trimEnd().slice(0, -1)), at: BIB, line: 'year = 1844,' },
  ],
  'bib-quote': { wrong: bib('{Music by Machine}', '"The "Music" Machine"'), right: bib('{Music by Machine}', '"The {"}Music{"} Machine"'), at: BIB, line: 'title = "The "Music" Machine",' },
  'bib-closed-early': { wrong: bib('journal = {Scientific Memoirs},', 'journal = {Scientific Memoirs}},'), right: bibText(`${files[BIB]}\n}\n`), at: BIB, line: 'journal = {Scientific Memoirs}},' },
};

const check = (site: Files, publicOnes = publicFiles, components?: string[], otherFiles?: string[]) => checkContent(site, { publicFiles: publicOnes, components, otherFiles });
const lineOf = (site: Files, { file, line }: Issue) => (line ? site[file].split('\n')[line - 1] : undefined);

test('posts are checked like pages', () => {
  const site = blog({
    'hello.md': goodPost.replace('---\nSee', 'covr: x\ncover: /gone.jpg\ndraft: "yes"\n---\nSee'),
    'other.md': goodPost,
  });
  site['content_zh/notes/hello.md'] = '---\ntitle: 你好\n---\n[图](/gone.pdf)\n';
  assert.deepEqual(
    check(site).map(({ file, line, code }) => [file, line, code]),
    [[POST, 5, 'unknown-field'], [POST, 6, 'public-missing'], [POST, 7, 'expects-switch'], ['content_zh/notes/hello.md', 4, 'public-missing']],
  );
});

test('the example site has nothing to report', () => {
  assert.deepEqual(check(files), []);
});

for (const code of Object.keys(rules) as IssueCode[]) {
  test(`${rules[code].severity} ${code}`, () => {
    for (const { wrong, right = files, at, line, publicFiles: publicOnes, components, otherFiles } of [examples[code]].flat()) {
      const found = check(wrong, publicOnes, components, otherFiles);
      const issue = found.find((candidate) => candidate.code === code);
      assert.ok(issue, `expected ${code} in ${at}, found ${found.map((other) => other.code).join(', ') || 'nothing'}`);
      assert.equal(issue.file, at);
      if (line) assert.ok(lineOf(wrong, issue)?.includes(line), `expected “${line}”, found “${lineOf(wrong, issue)}”`);
      else assert.equal(issue.line, undefined);
      assert.ok(!check(right, publicFiles, components).some((candidate) => candidate.code === code), 'the correct version is reported too');

      for (const locale of ['en', 'zh'] as const) {
        const sentence = formatIssue(issue, locale);
        assert.ok(sentence.startsWith(issue.file));
        for (const [placeholder] of rules[code][locale].matchAll(/\{[a-z]+\}/g)) assert.ok(!sentence.includes(placeholder), sentence);
        assert.doesNotMatch(sentence, /undefined|\[object/, sentence);
        assert.match(sentence, locale === 'en' ? /[^.]\.$/ : /。$/);
      }
    }
  });
}
