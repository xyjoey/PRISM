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
}

const CONFIG = 'content/config.toml';
const ABOUT = 'content/about.toml';
const AWARDS = 'content/awards.toml';
const CV = 'content/cv.toml';
const BIB = 'content/publications.bib';

const config = (from: string, to: string) => edit(CONFIG, from, to);
const bib = (from: string, to: string) => edit(BIB, from, to);
const bibText = (text: string) => withFile(BIB, text);
const onePage = (site: Files): Files => ({ ...site, [CONFIG]: site[CONFIG].replace('enable_one_page_mode = false', 'enable_one_page_mode = true') });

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
  'toml-backslash': { wrong: edit(AWARDS, 'date = "1980"', 'date = "\\1980"'), right: edit(AWARDS, 'date = "1980"', "date = '\\1980'"), at: AWARDS, line: 'date = "\\1980"' },
  'toml-duplicate': [
    { wrong: config('title = "Researcher"', 'title = "Researcher"\ntitle = "Countess"'), at: CONFIG, line: 'title = "Countess"' },
    { wrong: config('[features]', '[author]\n\n[features]'), at: CONFIG, line: '[author]' },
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
  'large-file': { wrong: files, publicFiles: { ...publicFiles, 'talk.mp4': 26 * 1024 * 1024 }, at: 'public/talk.mp4' },
  'template-text': { wrong: config('ada@example.org', 'john.doe@example.com'), at: CONFIG, line: 'email = "john.doe@example.com"' },

  // Fields
  'missing-field': [
    { wrong: config('title = "Ada Lovelace"\n', ''), at: CONFIG, line: '[site]' },
    { wrong: config('target = "cv"\n', ''), at: CONFIG, line: '[[navigation]]' },
    { wrong: edit(CV, 'source = "cv.md"\n', ''), at: CV },
  ],
  'missing-block': [
    { wrong: config('[features]\nenable_likes = true\nenable_one_page_mode = false\n', ''), at: CONFIG },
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
  'misspelt-field': [
    { wrong: config('enable_likes', 'enable_like'), at: CONFIG, line: 'enable_like = true' },
    { wrong: config('last_updated', 'lastUpdated'), at: CONFIG, line: 'lastUpdated = "November 18, 2025"' },
    { wrong: edit(AWARDS, 'subtitle', 'subtilte'), at: AWARDS, line: 'subtilte = "Computing Society"' },
  ],
  'moved-field': [
    { wrong: config('[social]\nemail = "ada@example.org"', 'email = "ada@example.org"\n\n[social]'), at: CONFIG, line: 'email = "ada@example.org"' },
    { wrong: edit(ABOUT, 'title = "About"', 'title = "About"\ndescription = "Me"'), at: ABOUT, line: 'description = "Me"' },
  ],
  'default-only': { wrong: edit('content_zh/config.toml', '[author]', '[features]\nenable_likes = false\n\n[author]'), at: 'content_zh/config.toml', line: '[features]' },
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
  'section-empty': [
    { wrong: edit(ABOUT, 'source = "bio.md"\n', ''), right: edit(ABOUT, 'source = "bio.md"', 'content = "Hello"'), at: ABOUT, line: 'type = "markdown"' },
    { wrong: edit(ABOUT, 'source = "news.toml"', 'source = ""'), right: edit(ABOUT, 'source = "news.toml"', 'items = [{ date = "2025", content = "Hello" }]'), at: ABOUT, line: 'type = "list"' },
  ],
  'public-missing': [
    { wrong: config('https://github.com/ada-lovelace', '/my-code.html'), right: config('https://github.com/ada-lovelace', 'ada-lovelace'), at: CONFIG, line: 'github = "/my-code.html"' },
    { wrong: config('href = "/slides.pdf"', 'href = "talk-2024.pdf"'), right: config('href = "/slides.pdf"', 'href = "slides.pdf"'), at: CONFIG, line: 'href = "talk-2024.pdf"' },
    { wrong: config('"/ada.jpg"', '"/photo-of-me.png"'), at: CONFIG, line: 'avatar = "/photo-of-me.png"' },
    { wrong: edit('content/cv.md', 'Taught at home', '[Certificate](/certificate.pdf)'), right: edit('content/cv.md', 'Taught at home', '[Home](/) [Notes](https://example.org/notes.pdf) [top](#education) `[a](/b)`'), at: 'content/cv.md', line: '[Certificate](/certificate.pdf).' },
    { wrong: edit(AWARDS, '(/publications)', '(/books)'), at: AWARDS, line: 'content = "For the [notes](/books)."' },
    { wrong: edit('content/cv.md', 'Taught at home', '[Slides](slides.pdf)'), right: edit('content/cv.md', 'Taught at home', '[Slides](../slides.pdf)'), at: 'content/cv.md', line: '[Slides](slides.pdf).' },
    {
      wrong: { ...withFile('content/my.css', '/* url(old.png) */\n@import "fonts.css";'), 'content/fonts.css': 'a{}' },
      right: withFile('content/my.css', '@import url("https://example.org/a.css");\na { background: url(ada.jpg), url("/ada.jpg"), url(#dots), url("data:image/svg+xml,%3Csvg/%3E") }'),
      at: 'content/my.css', line: '@import "fonts.css";',
    },
  ],
  'public-similar': [
    { wrong: config('"/ada.jpg"', '"/Ada.JPG"'), at: CONFIG, line: 'avatar = "/Ada.JPG"' },
    { wrong: config('"/ada.jpg"', '"/public/ada.jpg"'), at: CONFIG, line: 'avatar = "/public/ada.jpg"' },
    { wrong: bib('engine.png', 'engine.jpg'), right: bib('{engine.png}', '{{engine.png}}'), at: BIB, line: 'preview = {engine.jpg}' },
  ],

  // Languages
  'locale-default': { wrong: config('default_locale = "en"', 'default_locale = "fr"'), at: CONFIG, line: 'default_locale = "fr"' },
  'locale-folder': { wrong: config('"en", "zh"', '"en", "zh", "fr"'), right: { ...config('default_locale = "en"', 'default_locale = "zh"') }, at: CONFIG, line: 'locales = ["en", "zh", "fr"]' },

  // Papers
  'bib-duplicate-key': { wrong: bib('ada1844music', 'ada1843notes'), at: BIB, line: '@inproceedings{ada1843notes,' },
  'bib-link': { wrong: bib('https://github.com/ada-lovelace/engine', 'coming soon'), right: bib('https://github.com/ada-lovelace/engine', 'github.com/ada-lovelace/engine'), at: BIB, line: 'code = {coming soon},' },
  'bib-lost-field': [
    { wrong: bib('title = {Music', 'Title = {Music'), at: BIB, line: 'Title = {Music by Machine},' },
    { wrong: bib('author = {Ada', 'AUTHOR = {Ada'), at: BIB, line: 'AUTHOR = {Ada Lovelace},' },
  ],
  'bib-field-case': { wrong: bib('volume =', 'Volume ='), right: bib('doi =', 'DOI ='), at: BIB, line: 'Volume = {3},' },
  'bib-misspelt-field': { wrong: bib('abstract =', 'abstarct ='), right: bib('number =', 'issue ='), at: BIB, line: 'abstarct = {A program for Bernoulli numbers.},' },
  'bib-repeated-field': { wrong: bib('volume = {3},', 'volume = {3},\n  volume = {4},'), at: BIB, line: 'volume = {4},' },
  'bib-missing-field': { wrong: bib('  author = {Ada Lovelace},\n', ''), at: BIB, line: '@inproceedings{ada1844music,' },
  'bib-year': [
    { wrong: bib('year = 1844', 'date = {1844-01-01}'), at: BIB, line: '@inproceedings{ada1844music,' },
    { wrong: bib('year = {1843}', 'year = {in press}'), at: BIB, line: 'year = {in press},' },
  ],
  'bib-month': { wrong: bib('month = sep', 'month = {autumn}'), right: bib('month = sep', 'month = {September}'), at: BIB, line: 'month = {autumn},' },
  'bib-selected': { wrong: bib('selected = {true}', 'selected = {True}'), right: bib('selected = {true}', 'selected = {yes}'), at: BIB, line: 'selected = {True},' },
  'bib-authors': { wrong: bib('Lovelace, Ada* and Menabrea, Luigi', 'Ada Lovelace, Luigi Menabrea, Charles Babbage'), at: BIB, line: 'author = {Ada Lovelace, Luigi Menabrea, Charles Babbage},' },
  'bib-latex': [
    { wrong: bib('Luigi', 'Lu{\\"i}gi'), right: bib('Luigi', 'Luïgi'), at: BIB, line: 'author = {Lovelace, Ada* and Menabrea, Lu{\\"i}gi},' },
    { wrong: bib('A program', 'An $\\alpha$ program'), right: bib('A program', '100\\% \\textbf{sure} \\& \\emph{fast}'), at: BIB, line: 'abstract = {An $\\alpha$ program for Bernoulli numbers.},' },
  ],
  'bib-stray-at': [
    { wrong: bibText(`Contact ada@example.org\n${files[BIB]}`), right: bibText(`Contact Ada\n% a comment\n${files[BIB]}`), at: BIB, line: 'Contact ada@example.org' },
  ],
  'bib-commented-out': { wrong: bibText(`% @article{old, title = {Old}}\n${files[BIB]}`), right: bib('@inproceedings', '% @article{old, title = {Old}}\n@inproceedings'), at: BIB, line: '% @article{old, title = {Old}}' },
  'bib-string': { wrong: bibText(`@string{sm = "Scientific Memoirs"}\n${files[BIB]}`), at: BIB, line: '@string{sm = "Scientific Memoirs"}' },
  'bib-comment': [
    { wrong: bibText(`${files[BIB]}\n@Comment{jabref-meta: databaseType:bibtex;}\n`), at: BIB, line: '@Comment{jabref-meta: databaseType:bibtex;}' },
    { wrong: bibText(`@preamble{"x"}\n${files[BIB]}`), at: BIB, line: '@preamble{"x"}' },
  ],
  'bib-parentheses': { wrong: bibText('@article(ada, title = {T}, author = {A}, year = {2000})\n'), right: bibText('@article{ada, title = {T}, author = {A}, year = {2000}}\n'), at: BIB, line: '@article(ada, title = {T}, author = {A}, year = {2000})' },
  'bib-key': [
    { wrong: bib('{ada1844music,', '{ada 1844 music,'), at: BIB, line: '@inproceedings{ada 1844 music,' },
    { wrong: bib('{ada1844music,', '{ada1844music ,'), at: BIB, line: '@inproceedings{ada1844music ,' },
  ],
  'bib-key-comma': { wrong: bib('{ada1844music,', '{ada1844music'), at: BIB, line: '@inproceedings{ada1844music' },
  'bib-empty': { wrong: bibText(`@article{todo}\n${files[BIB]}`), at: BIB, line: '@article{todo}' },
  'bib-field': [
    { wrong: bib('title = {Music by Machine}', 'title {Music by Machine}'), at: BIB, line: 'title {Music by Machine},' },
    { wrong: bib('note = {Invited}', 'invited\nnote={Invited}'), at: BIB, line: 'invited' },
  ],
  'bib-bare-value': [
    { wrong: bib('month = sep', 'month = September'), at: BIB, line: 'month = September,' },
    { wrong: bib('year = 1844,', 'year = 1844'), right: bib('year = 1844,', 'year = {1844}'), at: BIB, line: 'year = 1844' },
  ],
  'bib-comma': { wrong: bib('volume = {3},', 'volume = {3}'), at: BIB, line: 'volume = {3}' },
  'bib-unclosed-value': [
    { wrong: bib('title = {Music by Machine},', 'title = {Music by Machine,'), at: BIB, line: 'title = {Music by Machine,' },
    { wrong: bib('journal = {Scientific Memoirs},', 'journal = "Scientific Memoirs,'), at: BIB, line: 'journal = "Scientific Memoirs,' },
  ],
  'bib-unclosed-entry': [
    { wrong: bib('preview = {engine.png}\n}', 'preview = {engine.png}\n'), at: BIB, line: 'preview = {engine.png}' },
    { wrong: bibText(files[BIB].trimEnd().slice(0, -1)), at: BIB, line: 'year = 1844,' },
  ],
  'bib-quote': { wrong: bib('{Music by Machine}', '"The {"}Music{"} Machine"'), right: bib('{Music by Machine}', '"The {Music} Machine"'), at: BIB, line: 'title = "The {"}Music{"} Machine",' },
  'bib-closed-early': { wrong: bib('journal = {Scientific Memoirs},', 'journal = {Scientific Memoirs}},'), right: bibText(`${files[BIB]}\n}\n`), at: BIB, line: 'journal = {Scientific Memoirs}},' },
  'bib-final-comment': { wrong: bibText(`${files[BIB]}% the end`), right: bibText(`${files[BIB]}% the end\n`), at: BIB, line: '% the end' },
};

const check = (site: Files, publicOnes = publicFiles) => checkContent(site, { publicFiles: publicOnes });
const lineOf = (site: Files, { file, line }: Issue) => (line ? site[file].split('\n')[line - 1] : undefined);

test('the example site has nothing to report', () => {
  assert.deepEqual(check(files), []);
});

for (const code of Object.keys(rules) as IssueCode[]) {
  test(`${rules[code].severity} ${code}`, () => {
    for (const { wrong, right = files, at, line, publicFiles: publicOnes } of [examples[code]].flat()) {
      const found = check(wrong, publicOnes);
      const issue = found.find((candidate) => candidate.code === code);
      assert.ok(issue, `expected ${code} in ${at}, found ${found.map((other) => other.code).join(', ') || 'nothing'}`);
      assert.equal(issue.file, at);
      if (line) assert.ok(lineOf(wrong, issue)?.includes(line), `expected “${line}”, found “${lineOf(wrong, issue)}”`);
      else assert.equal(issue.line, undefined);
      assert.ok(!check(right).some((candidate) => candidate.code === code), 'the correct version is reported too');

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
