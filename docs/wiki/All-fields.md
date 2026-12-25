**English** · [中文](全部字段)

All fields that PRISM knows, file by file. This page is made from the same list that `npm run check` uses. Fields marked with * are needed, all others can be left out.

## Settings of the site

`content/config.toml`

### Site `[site]`

Title, icon and description of the whole site.

| Field | What it is | Value |
| --- | --- | --- |
| `title` * | **Site title**. Shown in the menu bar and in the browser tab. | text |
| `description` | **Site description**. One sentence for search engines and link previews. | text |
| `url` | **Site address**. Where the finished site lives, such as https://username.github.io. | text |
| `favicon` | **Icon**. Small image in the browser tab. Put it in public/ and write its path, such as /favicon.svg. | text |
| `last_updated` | **Last updated**. Date at the bottom of every page. Left empty, it shows the day on which the site was built. | text |

### About you `[author]`

Name, position and photo on the home page.

| Field | What it is | Value |
| --- | --- | --- |
| `name` * | **Your name**. Shown under your photo and highlighted in the author lists of your papers. | text |
| `aliases` | **Other spellings of your name**. Highlighted in your papers too, such as "J. Liu" or your name in another script. | list |
| `title` | **Position**. Such as PhD Student or Assistant Professor. It can have several lines, and links such as `[text](https://example.com)`. | text |
| `institution` | **Institution**. Your university or company. It can have several lines, and links such as `[text](https://example.com)`. | text |
| `avatar` | **Photo**. Put it in public/ and write its path, such as /bio.jpg. | text |
| `avatar_size` | **Size of the photo**. In percent of the usual size, from 25 to 150, such as 80. It is never wider than its column. | number |
| `avatar_shape` | **Shape of the photo**. “rounded” has round corners, “circle” is a circle, “square” has sharp corners. | `rounded`, `circle`, `square` |
| `avatar_position` | **Part of the photo**. Which part stays in view if the photo is not square, such as “center”, “top” or “30% 20%” (from the left and from the top). | text |
| `avatar_link` | **Link of the photo**. Opens when visitors click on the photo. | text |

### Contact `[social]`

Icons under your name, in this order. Empty ones are hidden, and names that PRISM does not know show as text.

| Field | What it is | Value |
| --- | --- | --- |
| `email` | **E-mail**. Shown with “(at)” to keep robots away. Left empty, the icon is hidden. | text |
| `location` | **Location**. City and country. | text |
| `location_url` | **Map link**. Address of the place on a map site. | text |
| `location_details` | **Postal address**. One line per item. Shown when visitors point at the location icon. | list |

| Profiles | Value |
| --- | --- |
| `google_scholar` (Google Scholar), `orcid` (ORCID), `github` (GitHub), `linkedin` (LinkedIn), `semantic_scholar` (Semantic Scholar), `researchgate` (ResearchGate), `arxiv` (arXiv), `openreview` (OpenReview), `huggingface` (Hugging Face), `gitlab` (GitLab), `x` (X), `twitter` (Twitter), `bluesky` (Bluesky), `mastodon` (Mastodon), `threads` (Threads), `instagram` (Instagram), `facebook` (Facebook), `youtube` (YouTube), `medium` (Medium), `zhihu` (Zhihu), `bilibili` (Bilibili), `weibo` (Weibo), `telegram` (Telegram), `whatsapp` (WhatsApp), `phone` (Phone) | The address, or only your name or number there. Left empty, the icon is hidden. |
| `dblp` (DBLP), `wechat` (WeChat), `qq` (QQ), `xiaohongshu` (Xiaohongshu), `discord` (Discord), `website` (Website), `cv` (CV), `rss` (RSS) | The address, or a text to show. Left empty, the icon is hidden. |

### Your own links `[[links]]`

Shown after the contact icons. Every link has the icon and text that you choose.

| Field | What it is | Value |
| --- | --- | --- |
| `label` | **Text**. Name of the link, such as Code. The address if left empty. | text |
| `url` | **Address**. A web address, a page of this site such as /cv, or a file in public/ such as /slides.pdf. | text |
| `icon` | **Icon**. A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg. | text |
| `detail` | **Text on hover**. Shown when visitors point at the link or click on it, such as a name on WeChat. It can have several lines. | text |

### Features `[features]`

Things to switch on or off.

| Field | What it is | Value |
| --- | --- | --- |
| `enable_likes` | **Like button**. Only remembered in the visitor’s own browser. Nothing is counted. | `true` or `false` |
| `enable_one_page_mode` | **One-page mode**. Shows all pages below each other on the home page. The blog keeps its own page. | `true` or `false` |

### Languages `[i18n]`

For sites in more than one language.

| Field | What it is | Value |
| --- | --- | --- |
| `enabled` | **More than one language**. Uses the translations in folders such as content_zh/. | `true` or `false` |
| `locales` | **Languages**. Language codes such as en and zh. | list |
| `default_locale` | **Main language**. Its pages have the plain addresses, such as /cv/. Other languages are at addresses such as /zh/cv/. | text |
| `mode` | **First language**. “auto” opens the homepage in the language of the visitor’s browser, “fixed” always starts with one language. | `auto`, `fixed` |
| `fixed_locale` | **Fixed language**. The first language when the mode is “fixed”. | text |
| `persist` | **Remember the choice**. Visitors see the language they chose last time. | `true` (default) or `false` |
| `switcher` | **Language switcher**. Shows a button to change the language. | `true` (default) or `false` |
| `labels` | **Language names**. Names in the language switcher, one per language code. A language without one shows its own name, such as Deutsch. | block |

### Look `[theme]`

Colours, fonts and shape of the whole site.

| Field | What it is | Value |
| --- | --- | --- |
| `name` | **Theme**. The look of the site, each in light and dark. Everything below comes from it until you set it yourself. | `classic`, `clay`, `mono`, `silver`, `indigo`, `paper`, `ivy`, `rosewood` |
| `accent` | **Accent colour**. For buttons, links and your own name. PRISM makes it darker or lighter where it is hard to read. Such as #1e5aa8, rgb(30 90 168) or steelblue. | text |
| `background` | **Background**. Colour of the page. Panels and lines are mixed from it. Such as #1e5aa8, rgb(30 90 168) or steelblue. | text |
| `text` | **Text colour**. Colour of titles, from which the greys are mixed. Such as #1e5aa8, rgb(30 90 168) or steelblue. | text |
| `font` | **Fonts**. For headings and text. Nothing is loaded from other websites. | `georgia`, `source-serif`, `garamond`, `palatino`, `stix`, `system`, `inter`, `geist`, `helvetica`, `atkinson` |
| `radius` | **Round corners**. How round cards, buttons and your photo are. | `none`, `small`, `medium`, `large` |
| `width` | **Page width**. How much of a large screen the pages fill. | `narrow`, `normal`, `wide` |
| `density` | **Spacing**. How much room there is between things. | `compact`, `normal`, `spacious` |
| `cards` | **Cards**. Look of papers, projects and posts: with a line and a shadow, with a line, on a colour, or without a box and with lines between them. | `raised`, `outlined`, `filled`, `plain` |
| `menu` | **Current menu entry**. How the menu marks the page that is open: on a tint of the accent colour, on grey, underlined, or only darker. | `tint`, `grey`, `underline`, `plain` |
| `mode` | **Light or dark**. What visitors see first. “system” follows their device. | `system`, `light`, `dark` |
| `switcher` | **Light and dark button**. Shows a button to change between light and dark. | `true` (default) or `false` |
| `css` | **Your own CSS**. File in content/ with your own styles. custom.css is used without being named here. | text |

### Colours in dark mode `[theme.dark]`

The accent colour above also works in dark mode. Set it here only if you want another one there.

| Field | What it is | Value |
| --- | --- | --- |
| `accent` | **Accent colour**. For buttons, links and your own name. PRISM makes it darker or lighter where it is hard to read. Such as #1e5aa8, rgb(30 90 168) or steelblue. | text |
| `background` | **Background**. Colour of the page. Panels and lines are mixed from it. Such as #1e5aa8, rgb(30 90 168) or steelblue. | text |
| `text` | **Text colour**. Colour of titles, from which the greys are mixed. Such as #1e5aa8, rgb(30 90 168) or steelblue. | text |

### Menu `[[navigation]]`

Pages and links in the menu bar, in this order.

| Field | What it is | Value |
| --- | --- | --- |
| `title` * | **Menu text**. Short name in the menu. | text |
| `type` | **Kind**. “page” for a page of this site, “section” for a section of the home page, such as href = "/#news", “link” for a file or another website. | `page`, `section`, `link` |
| `target` | **Page**. Name of the page’s file without .toml. It is also the page’s address. | text |
| `href` * | **Address**. A slash and the page name, such as /publications, or a full web address. | text |
| `icon` | **Icon**. A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg. | text |
| `hidden` | **Hide**. Leaves the entry out of the menu. Its page keeps its address, so links to it still work. | `true` or `false` |

### Bottom of every page `[footer]`

Your own text and links.

| Field | What it is | Value |
| --- | --- | --- |
| `text` | **Text**. Such as a copyright note. Links such as `[text](https://example.com)` work here. | text |
| `show_date` | **Show the date**. When the site was last updated. | `true` (default) or `false` |
| `links` | **Links**. Such as a privacy note or your group. | [Links](#links) |

### Code for every page `[head]`

For visitor statistics, such as Google Analytics or Plausible. Only add code from people you trust.

| Field | What it is | Value |
| --- | --- | --- |
| `html` | **HTML**. Goes into the head of every page. It can also stand in the file content/head.html. | text |

### Badges `[[badges]]`

Text and colour of the badges on papers, cards and posts. Badges that are not listed here work too.

| Field | What it is | Value |
| --- | --- | --- |
| `name` * | **Name**. What you write into the papers, such as Oral in badges = {Oral}. | text |
| `label` | **Text**. Shown to visitors. The name if left empty. | text |
| `color` | **Colour**. Such as green, or #0a7d4f. PRISM keeps it readable in light and dark. | text |

### Themes

| Name | Look |
| --- | --- |
| `classic` | **Classic**. Navy and gold with Georgia headings. The look of PRISM since the first version. |
| `clay` | **Clay**. Ivory paper, near-black ink and a touch of clay, with calm serif headings. |
| `mono` | **Mono**. Black on white and nothing else: large plain headings, soft grey cards, round buttons. |
| `silver` | **Silver**. White cards that float on light grey, tight bold headings, a round photo and clear blue. |
| `indigo` | **Indigo**. Crisp white, deep navy text and an electric indigo. Almost black at night. |
| `paper` | **Paper**. Set like a printed journal: one serif, fine lines instead of boxes, a deep red. |
| `ivy` | **Ivy**. An old university in deep green with Garamond headings, and old gold at night. |
| `rosewood` | **Rosewood**. Warm white with a muted wine red, soft shapes and light serif headings. |

### Fonts

| Name | Letters |
| --- | --- |
| `georgia` | Georgia headings, sans-serif text |
| `source-serif` | Source Serif headings, sans-serif text |
| `garamond` | Garamond headings, sans-serif text |
| `palatino` | Palatino headings, sans-serif text |
| `stix` | STIX, the serif of scientific journals, everywhere |
| `system` | The font of the device everywhere, such as San Francisco |
| `inter` | Inter everywhere |
| `geist` | Geist everywhere |
| `helvetica` | Helvetica or Arial everywhere |
| `atkinson` | Atkinson Hyperlegible, made for easy reading, everywhere |

## Home page

`content/about.toml`

| Field | What it is | Value |
| --- | --- | --- |
| `type` | **Kind of page**. Decides which other fields the page has. | `about` |
| `title` | **Title**. For your own reference. Visitors see the menu text and the site title. | text |
| `sections` | **Sections**. Parts of the page, in this order. | [Sections](#sections) |
| `buttons` | **Buttons**. Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video. | [Buttons of papers](#buttons-of-papers) |

### Profile `[profile]`

More about you, below your photo.

| Field | What it is | Value |
| --- | --- | --- |
| `research_interests` | **Research interests**. A short list under your photo. Links such as `[text](https://example.com)` work here. | list |

## Pages

### Page with sections `type = "page"`

Text, papers, cards, pictures and more, in any order.

| Field | What it is | Value |
| --- | --- | --- |
| `type` | **Kind of page**. Decides which other fields the page has. | `page` |
| `title` | **Title**. Heading of the page and name in the browser tab. Without one, the tab shows the name in the menu. | text |
| `description` | **Description**. Shown below the title. Markdown works here. | text |
| `sections` | **Sections**. Parts of the page, in this order. | [Sections](#sections) |
| `buttons` | **Buttons**. Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video. | [Buttons of papers](#buttons-of-papers) |

### Text page `type = "text"`

Shows a Markdown file. Good for a CV.

| Field | What it is | Value |
| --- | --- | --- |
| `type` * | **Kind of page**. Decides which other fields the page has. | `text` |
| `title` | **Title**. Heading of the page and name in the browser tab. Without one, the tab shows the name in the menu. | text |
| `description` | **Description**. Shown below the title. Markdown works here. | text |
| `source` * | **Markdown file**. File with the text of the page, such as cv.md. | text |
| `sections` | **More sections**. Shown below the rest of the page, in this order. | [Sections](#sections) |

### Cards page `type = "card"`

A list of cards. Good for projects, awards, teaching and services.

| Field | What it is | Value |
| --- | --- | --- |
| `type` * | **Kind of page**. Decides which other fields the page has. | `card` |
| `title` | **Title**. Heading of the page and name in the browser tab. Without one, the tab shows the name in the menu. | text |
| `description` | **Description**. Shown below the title. Markdown works here. | text |
| `columns` | **Columns**. 1, 2 or 3 next to each other. Phones show fewer. | number |
| `image_fit` | **Pictures**. “cover” fills the frame and cuts off the edges, “contain” shows the whole picture, which is good for logos. | `cover`, `contain` |
| `items` * | **Cards**. One card per item, in this order. | [Items](#items) |
| `sections` | **More sections**. Shown below the rest of the page, in this order. | [Sections](#sections) |

### List of papers `type = "publication"`

Shows the entries of a BibTeX file, with search and filters.

| Field | What it is | Value |
| --- | --- | --- |
| `type` * | **Kind of page**. Decides which other fields the page has. | `publication` |
| `title` | **Title**. Heading of the page and name in the browser tab. Without one, the tab shows the name in the menu. | text |
| `description` | **Description**. Shown below the title. Markdown works here. | text |
| `source` * | **BibTeX file**. File with your papers, such as publications.bib. | text |
| `filter` | **Which papers**. “selected” shows only papers with selected = {true} in the .bib file. | `selected`, `all` |
| `keywords` | **Only with these keywords**. Papers that have one of them in their keywords field. | list |
| `types` | **Only these kinds**. Such as journal, conference, preprint or thesis. | list: `journal`, `conference`, `workshop`, `preprint`, `book`, `book-chapter`, `thesis`, `technical-report`, `patent`, `software`, `dataset`, `other` |
| `years` | **Only these years**. Such as 2024 and 2025. | list |
| `buttons` | **Buttons**. Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video. | [Buttons of papers](#buttons-of-papers) |
| `sections` | **More sections**. Shown below the rest of the page, in this order. | [Sections](#sections) |
| `order` | **Order**. “newest” or “oldest” first, or “file” for the order in the .bib file. The newest come first if left empty. | `newest`, `oldest`, `file` |
| `group_by` | **Headings**. “year” puts each year under a heading of its own, “type” each kind of publication. | `year`, `type` |
| `filters` | **Search and filters**. Any of search, year, type and keywords. The first three if left out, and none with []. | list: `search`, `year`, `type`, `keywords` |
| `numbering` | **Numbers**. “up” counts 1, 2, 3 and so on, “down” ends with 1. No numbers if left empty. | `up`, `down` |
| `previews` | **Preview images**. “crop” fills a wide frame, “square” a square one, “whole” shows all of the image, “none” hides it. | `crop`, `square`, `whole`, `none` |
| `max_authors` | **Authors at first**. Longer author lists are cut after so many names, 30 if left out. You are always shown, and a click opens the rest. | number |
| `short_venues` | **Short venues**. Shows venue_short from the .bib file in place of the full name, or a series such as KDD '23. | `true` or `false` |
| `paper_pages` | **A page for each paper**. Titles lead to a page with the abstract, all buttons and the BibTeX. Google Scholar can find these pages. | `true` or `false` |
| `badges` | **Badges**. Like `[[badges]]` in config.toml, and these go first. It is easier to keep all of them there. | blocks |

### Blog `type = "blog"`

Shows the posts of a folder, newest first, with tags.

| Field | What it is | Value |
| --- | --- | --- |
| `type` * | **Kind of page**. Decides which other fields the page has. | `blog` |
| `title` | **Title**. Heading of the page and name in the browser tab. The name in the menu if left empty. | text |
| `description` | **Description**. Shown below the title. Markdown works here. | text |
| `source` | **Folder**. Folder in content/ with one .md file for each post. The name of the page if left empty. | text |
| `layout` | **Layout**. “list” shows title, summary and tags of each post, “years” shows one line for each post below its year, “cards” shows cards with the pictures. “list” if left empty. | `list`, `years`, `cards` |
| `per_page` | **Posts per page**. The other posts are on further pages. 10 if left empty. The layout “years” shows all on one page. | number |

## Parts of pages

### Sections

Parts of the page, in this order.

| Field | What it is | Value |
| --- | --- | --- |
| `id` | **Name**. A short name that no other section has. Links reach the section with it: /#news on the home page, /cv#news on another one. | text |
| `type` * | **Kind of section**. “markdown” for text, “publications” for papers, “list” for news, “cards” for projects, “timeline” for education and positions, “gallery” for pictures, “posts” for the newest posts of your blog, “links” for buttons, “embed” for a map, a video or other HTML, “custom” for a component that you have written yourself. | `markdown`, `publications`, `list`, `cards`, `timeline`, `gallery`, `posts`, `links`, `embed`, `custom` |
| `title` | **Heading**. Shown above the section. Without it, the section has no heading. | text |
| `description` | **Description**. Shown below the title. Markdown works here. | text |
| `width` | **Width**. Two sections with “half” in a row stand side by side. On phones everything is full. | `full`, `half` |
| `source` | **File**. A file with the content of the section, such as bio.md, publications.bib or news.toml. It can also be the file of another page, such as awards.toml. Only for `markdown`, `publications`, `posts`, `embed`, `list`, `cards`, `timeline`, `gallery`, `custom`. | text |
| `content` | **Text**. The text itself, if you do not want a file for it. Markdown works here. Only for `markdown`, `custom`. | text |
| `html` | **HTML**. Code that another website gives you, for example for a map or a video. Only for `embed`. | text |
| `items` | **Items**. Shown in this order. Only for `list`, `cards`, `timeline`, `gallery`, `custom`. | [Items](#items) |
| `links` | **Links**. A row of buttons. Only for `links`, `custom`. | [Links](#links) |
| `limit` | **How many**. Shows only the first ones. Without it, a short list of papers shows 5, posts show 3 and everything else shows all. Only for `publications`, `posts`, `list`, `cards`, `timeline`, `gallery`, `custom`. | number |
| `view` | **Size of the list**. “short” shows titles and authors, “full” adds pictures, buttons, search and filters. Only for `publications`. | `short`, `full` |
| `filter` | **Which papers**. “selected” shows only papers with selected = {true} in the .bib file. Only for `publications`. | `selected`, `all` |
| `keywords` | **Only with these keywords**. Papers that have one of them in their keywords field. Only for `publications`. | list |
| `types` | **Only these kinds**. Such as journal, conference, preprint or thesis. Only for `publications`. | list: `journal`, `conference`, `workshop`, `preprint`, `book`, `book-chapter`, `thesis`, `technical-report`, `patent`, `software`, `dataset`, `other` |
| `years` | **Only these years**. Such as 2024 and 2025. Only for `publications`. | list |
| `order` | **Order**. “newest” or “oldest” first, or “file” for the order in the .bib file. The newest come first if left empty. Only for `publications`. | `newest`, `oldest`, `file` |
| `group_by` | **Headings**. “year” puts each year under a heading of its own, “type” each kind of publication. Only for `publications`. | `year`, `type` |
| `filters` | **Search and filters**. Any of search, year, type and keywords. The first three if left out, and none with []. Only for `publications`. | list: `search`, `year`, `type`, `keywords` |
| `numbering` | **Numbers**. “up” counts 1, 2, 3 and so on, “down” ends with 1. No numbers if left empty. Only for `publications`. | `up`, `down` |
| `previews` | **Preview images**. “crop” fills a wide frame, “square” a square one, “whole” shows all of the image, “none” hides it. Only for `publications`. | `crop`, `square`, `whole`, `none` |
| `max_authors` | **Authors at first**. Longer author lists are cut after so many names, 30 if left out. You are always shown, and a click opens the rest. Only for `publications`. | number |
| `short_venues` | **Short venues**. Shows venue_short from the .bib file in place of the full name, or a series such as KDD '23. Only for `publications`. | `true` or `false` |
| `tag` | **Only with this tag**. Shows only posts that have this tag. Only for `posts`. | text |
| `layout` | **Layout**. “list” shows the title and one line of the summary of each post, “years” shows one line for each post below its year, “cards” shows cards with the pictures. “list” if left empty. Only for `posts`. | `list`, `years`, `cards` |
| `columns` | **Columns**. 1, 2 or 3 next to each other. Phones show fewer. Only for `cards`, `gallery`. | number |
| `image_fit` | **Pictures**. “cover” fills the frame and cuts off the edges, “contain” shows the whole picture, which is good for logos. Only for `cards`, `gallery`. | `cover`, `contain` |
| `component` | **Component**. Name of the file in custom/sections/ without its ending, such as Map for custom/sections/Map.tsx. Only for `custom`. | text |
| `props` | **Values**. Settings for the component, with any names, such as zoom = 4 below a line [sections.props]. Only for `custom`. | block |

### Items

Shown in this order.

| Field | What it is | Value |
| --- | --- | --- |
| `title` | **Title**. Plain text, such as the name of an award, a project or a position. | text |
| `subtitle` | **Subtitle**. Such as the organisation or your role. | text |
| `date` | **Date**. Any form works, such as 2025, 2025-11 or 2021 – Present. | text |
| `place` | **Place**. Such as a city. | text |
| `content` | **Text**. Markdown works here, for example `[text](https://example.com)` for a link. | text |
| `width` | **Width**. “full” takes the whole row, “half” leaves room for another one beside it. Without it, the columns decide. On phones everything is full. Only for `cards`, `gallery`. | `full`, `half` |
| `image` | **Picture**. Put it in public/ and write its path, such as /projects/robot.jpg. Only for `cards`, `timeline`, `gallery`, `custom`. | text |
| `icon` | **Icon**. A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg. Only for `cards`, `timeline`, `custom`. | text |
| `link` | **Link**. Where the title and the picture lead to: a web address, a page such as /cv, or a file such as /slides.pdf. | text |
| `links` | **Buttons**. Links at the bottom, such as Code or Website. Only for `list`, `cards`, `timeline`, `custom`. | [Links](#links) |
| `tags` | **Tags**. Short words at the bottom. Only for `list`, `cards`, `timeline`, `custom`. | list |
| `badges` | **Badges**. Coloured words next to the title, such as Best Demo. `[[badges]]` in config.toml gives them a colour. Only for `list`, `cards`, `timeline`, `custom`. | list |

### Links

In `links = [...]` or in blocks such as `[[sections.links]]`.

| Field | What it is | Value |
| --- | --- | --- |
| `label` | **Text**. Name of the link, such as Code. The address if left empty. | text |
| `url` * | **Address**. A web address, a page of this site such as /cv, or a file in public/ such as /slides.pdf. | text |
| `icon` | **Icon**. A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg. | text |

### Buttons of papers

Your own buttons for papers, besides PDF, DOI, Paper, arXiv, Code, Slides and Video.

| Field | What it is | Value |
| --- | --- | --- |
| `field` * | **BibTeX field**. One word, such as poster. A paper with this field shows the button. The name of a built-in button, such as pdf, changes that one. | text |
| `label` | **Text**. Shown on the button. The name of the field if left empty. | text |
| `icon` | **Icon**. A name from v0.lucide.dev/icons, a logo such as bluesky or zhihu, an emoji, or an image such as /icons/lab.svg. | text |

## Papers

Fields of an entry in the `.bib` file. All other fields are kept in the BibTeX that visitors can copy.

| Field | What it is | Value |
| --- | --- | --- |
| `title` * | **Title**. Allows \textit{}, \textbf{} and similar commands. | text |
| `subtitle` | **Subtitle**. Follows the title after a colon. | text |
| `author` | **Authors**. Joined by “and”. Add `*` after corresponding authors and # after equal contributors. | text |
| `editor` | **Editors**. Joined by “and”. Shown for books without authors. | text |
| `collaboration` | **Collaboration**. Such as ATLAS. Shown after the authors. | text |
| `year` | **Year**. Four digits. | text |
| `month` | **Month**. Such as jun or 6. Sorts papers of the same year. | text |
| `journal` | **Journal**. Name of the journal. | text |
| `booktitle` | **Conference or book**. Name of the proceedings or the book. | text |
| `venue_short` | **Short venue**. Such as NeurIPS. Lists with short_venues = true show it in place of the full name. | text |
| `series` | **Series**. Shown on the page of the paper. A name with a year, such as KDD '23, is the short venue if there is none. | text |
| `publisher` | **Publisher**. Shown for books, and for others without a venue. | text |
| `school` | **University**. Where a thesis was written. | text |
| `institution` | **Institution**. Who published a report. | text |
| `volume` | **Volume**. Volume of the journal or series. | text |
| `number` | **Issue**. Issue of the journal. | text |
| `pages` | **Pages**. Such as 12--34. | text |
| `doi` | **DOI**. Such as 10.1000/182. Adds a DOI button. | text |
| `url` | **Web address**. Page of the paper. Adds a Paper button, unless another button leads there. | text |
| `pdf` | **PDF**. Web address, or the name of a file in public/pdf/. Adds a PDF button. | text |
| `arxiv` | **arXiv**. Such as 2501.01234. Adds an arXiv button. | text |
| `eprint` | **Preprint number**. Used as the arXiv number if the next field says arxiv. | text |
| `archiveprefix` | **Preprint server**. Such as arxiv. | text |
| `code` | **Code**. Address of the source code. Adds a Code button. | text |
| `slides` | **Slides**. Web address, or the name of a file in public/slides/. Adds a Slides button. | text |
| `video` | **Video**. Web address, or the name of a file in public/video/. Adds a Video button. | text |
| `badges` | **Badges**. Short labels such as Best Paper, CCF-A, separated by commas. | text |
| `status` | **Status**. accepted, under-review, submitted, in-preparation, draft or your own words. Left empty, the paper counts as published. | text |
| `abstract` | **Abstract**. Opens with a button. | text |
| `description` | **Summary**. One or two sentences below the authors. | text |
| `note` | **Note**. Shown when there is no summary, unless a program wrote it, such as “Publisher: Springer”. | text |
| `keywords` | **Keywords**. Separated by commas. | text |
| `selected` | **Show on the home page**. true or false. | text |
| `preview` | **Preview image**. File name of an image in public/papers/, or a web address. | text |
| `id` | **Id**. Stands in for a missing citation key. | text |

## Posts

Between two lines `---` at the top of a `.md` file in the folder of the blog.

| Field | What it is | Value |
| --- | --- | --- |
| `title` | **Title**. Heading of the post. | text |
| `date` | **Date**. Puts the posts in order, such as 2025-11-18. | text |
| `updated` | **Last change**. Shown next to the date, if you changed the post later. | text |
| `description` | **Summary**. One or two sentences for the list of posts, where bold text and formulas work. The first paragraph if left empty. | text |
| `authors` | **Authors**. Only for posts by several people or by a guest. You are the author if left empty. | list |
| `tags` | **Tags**. Each tag gets a page with all its posts. | list |
| `cover` | **Picture**. Shown above the post and in the list. Put it in public/ and write its path, such as /blog/picture.jpg. | text |
| `badges` | **Badges**. Coloured words next to the title, such as Best Demo. `[[badges]]` in config.toml gives them a colour. | list |
| `links` | **Links**. Buttons below the title, such as code or slides. | [Links](#links) |
| `papers` | **Papers**. Keys of the papers that the post is about, as in your .bib file. The post shows them, and each paper gets a button to the post. | list |
| `pinned` | **Keep at the top**. Shows the post before all others. | `true` or `false` |
| `draft` | **Draft**. Only you see it, in the preview. The finished site leaves it out. | `true` or `false` |

## Other files

### News `[[news]]` (news.toml)

Shown in this order, so put the newest first. The other fields of items, such as title and link, work here too.

| Field | What it is | Value |
| --- | --- | --- |
| `date` | **Date**. Any form works, such as 2025-11. | text |
| `content` | **News**. One sentence. Links such as `[text](https://example.com)`, `**bold**` and `*italics*` work here. Several lines can have lists and tables. | text |
| `links` | **Buttons**. Links below the news, such as Paper. | [Links](#links) |

### Co-authors `[[people]]` (collaborators.toml)

One block per person.

| Field | What it is | Value |
| --- | --- | --- |
| `name` * | **Name**. As in your papers, first name first or last name first. | text |
| `homepage` | **Homepage**. The name links to this address in your papers. | text |
| `aliases` | **Other spellings**. Such as an abbreviated first name. | list |

## Words of the interface

Put your own words below `[text]`, for example `profile.like = "Say hi"`: in `content/config.toml` for the main language, and in `content_<locale>/config.toml` for each other one. Keep what is in braces, such as `{count}`.

| Name | English | Chinese |
| --- | --- | --- |
| `common.all` | All | 全部 |
| `common.copyToClipboard` | Copy to clipboard | 复制到剪贴板 |
| `common.copied` | Copied | 已复制 |
| `navigation.skipToContent` | Skip to content | 跳到正文 |
| `navigation.mainMenu` | Main menu | 主菜单 |
| `navigation.openMainMenu` | Open main menu | 打开主菜单 |
| `theme.system` | System | 跟随系统 |
| `theme.light` | Light | 浅色 |
| `theme.dark` | Dark | 深色 |
| `theme.currentTheme` | Current theme | 当前主题 |
| `theme.cycleTheme` | Click to cycle theme | 点击切换主题 |
| `profile.email` | Email | 邮箱 |
| `profile.location` | Location | 地址 |
| `profile.workAddress` | Work Address | 办公地址 |
| `profile.click` | Click | 点击 |
| `profile.googleMap` | Google Map | 谷歌地图 |
| `profile.openMap` | Open map | 打开地图 |
| `profile.open` | Open | 打开 |
| `profile.sendEmail` | Send Email | 发送邮件 |
| `profile.researchInterests` | Research Interests | 研究兴趣 |
| `profile.like` | Like | 点赞 |
| `profile.liked` | Liked | 已点赞 |
| `profile.thanks` | Thanks! | 感谢支持！ |
| `home.viewAll` | View All | 查看全部 |
| `publications.searchPlaceholder` | Search publications... | 搜索论文... |
| `publications.filters` | Filters | 筛选 |
| `publications.year` | Year | 年份 |
| `publications.type` | Type | 类型 |
| `publications.noResults` | No publications found matching your criteria. | 未找到符合条件的论文。 |
| `publications.count` | {count} publications | {count} 篇论文 |
| `publications.countOne` | 1 publication | 1 篇论文 |
| `publications.abstract` | Abstract | 摘要 |
| `publications.bibtex` | BibTeX | BibTeX |
| `publications.buttons.pdf` | PDF | PDF |
| `publications.buttons.doi` | DOI | DOI |
| `publications.buttons.url` | Paper | 论文 |
| `publications.buttons.arxiv` | arXiv | arXiv |
| `publications.buttons.code` | Code | 代码 |
| `publications.buttons.slides` | Slides | 幻灯片 |
| `publications.buttons.video` | Video | 视频 |
| `publications.status.accepted` | Accepted | 已录用 |
| `publications.status.under-review` | Under review | 审稿中 |
| `publications.status.submitted` | Submitted | 已投稿 |
| `publications.status.in-preparation` | In preparation | 准备中 |
| `publications.status.draft` | Draft | 草稿 |
| `publications.types.journal` | Journal | 期刊 |
| `publications.types.conference` | Conference | 会议 |
| `publications.types.workshop` | Workshop | 研讨会 |
| `publications.types.book-chapter` | Book Chapter | 书籍章节 |
| `publications.types.book` | Book | 书籍 |
| `publications.types.thesis` | Thesis | 学位论文 |
| `publications.types.preprint` | Preprint | 预印本 |
| `publications.types.patent` | Patent | 专利 |
| `publications.types.technical-report` | Technical Report | 技术报告 |
| `publications.types.software` | Software | 软件 |
| `publications.types.dataset` | Dataset | 数据集 |
| `publications.types.other` | Other | 其他 |
| `publications.keywords` | Keywords | 关键词 |
| `publications.removeFilter` | Remove filter | 取消筛选 |
| `publications.undated` | Without a year | 未注明年份 |
| `publications.moreAuthors` | +{count} more | 另有 {count} 位 |
| `publications.fewerAuthors` | show fewer | 收起 |
| `publications.editedBy` | Edited by | 编者 |
| `publications.otherAuthors` | et al. | 等 |
| `publications.collaboration` | {name} Collaboration | {name} 合作组 |
| `publications.volume` | vol. {number} | 第 {number} 卷 |
| `markdown.footnotes` | Footnotes | 脚注 |
| `markdown.backToText` | Back to the text | 返回正文 |
| `markdown.callouts.note` | Note | 说明 |
| `markdown.callouts.tip` | Tip | 提示 |
| `markdown.callouts.important` | Important | 重要 |
| `markdown.callouts.warning` | Warning | 警告 |
| `markdown.callouts.caution` | Caution | 注意 |
| `markdown.callouts.info` | Info | 信息 |
| `markdown.callouts.todo` | To do | 待办 |
| `markdown.callouts.abstract` | Abstract | 摘要 |
| `markdown.callouts.summary` | Summary | 小结 |
| `markdown.callouts.hint` | Hint | 提示 |
| `markdown.callouts.success` | Success | 成功 |
| `markdown.callouts.question` | Question | 问题 |
| `markdown.callouts.danger` | Danger | 危险 |
| `markdown.callouts.error` | Error | 错误 |
| `markdown.callouts.example` | Example | 示例 |
| `markdown.callouts.theorem` | Theorem | 定理 |
| `markdown.callouts.lemma` | Lemma | 引理 |
| `markdown.callouts.proposition` | Proposition | 命题 |
| `markdown.callouts.corollary` | Corollary | 推论 |
| `markdown.callouts.definition` | Definition | 定义 |
| `markdown.callouts.proof` | Proof | 证明 |
| `markdown.callouts.remark` | Remark | 注 |
| `markdown.playVideo` | Play video | 播放视频 |
| `markdown.enlarge` | Enlarge picture | 放大图片 |
| `markdown.close` | Close | 关闭 |
| `blog.latestPosts` | Latest Posts | 最新文章 |
| `blog.allPosts` | All posts | 全部文章 |
| `blog.noPosts` | There are no posts yet. | 暂无文章。 |
| `blog.pinned` | Pinned | 置顶 |
| `blog.draft` | Draft | 草稿 |
| `blog.updated` | Updated | 更新于 |
| `blog.minutes` | {n} min read | 约 {n} 分钟 |
| `blog.contents` | On this page | 本页内容 |
| `blog.tag` | Tag | 标签 |
| `blog.newer` | Newer | 较新 |
| `blog.older` | Older | 较早 |
| `blog.pages` | Pages | 分页 |
| `blog.pageOf` | Page {page} of {pages} | 第 {page} 页，共 {pages} 页 |
| `blog.onlyIn` | This post is only available in {language}. | 本文暂无中文版，以下为{language}原文。 |
| `blog.feed` | RSS feed | RSS 订阅 |
| `blog.feedHint` | This is an RSS feed. Copy its address into a feed reader to follow new posts. | 这是 RSS 订阅源。将此页网址复制到阅读器，即可订阅新文章。 |
| `blog.allTags` | All tags | 全部标签 |
| `blog.count` | {n} posts | {n} 篇文章 |
| `blog.countOne` | 1 post | 1 篇文章 |
| `blog.aboutTag` | Posts about {tag} | 关于“{tag}”的文章 |
| `blog.backToTop` | Back to top | 返回顶部 |
| `blog.paper` | Paper | 论文 |
| `blog.papers` | Related papers | 相关论文 |
| `blog.button` | Blog | 博客 |
| `blog.search` | Search posts | 搜索文章 |
| `blog.noResults` | No posts found. | 未找到相关文章。 |
| `blog.noSearch` | Search is not available here at the moment. | 此处暂时无法搜索。 |
| `footer.lastUpdated` | Last updated | 最近更新 |
| `notFound.text` | This page could not be found. | 页面不存在。 |
| `notFound.home` | Go to the home page | 返回首页 |
