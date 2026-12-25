# CHANGELOG

## v2.0.0 on Dec 25, 2026

PRISM 2 is a new version from the ground up. Your content files stay valid. The [Migration guide](https://github.com/xyjoey/PRISM/wiki/Migration-guide) shows how to take them over, together with most changes that you made in the code. If your website is a fork, do not use **Sync fork > Discard commits** for this, because that deletes your content.

### New ways to work
- [PRISM Builder](https://prism-builder.jialeliu.com) edits your website in the browser, online without an account or on your computer with `npm run builder`. A downloaded website can be opened and changed again.
- Another program or an AI agent can change the same files while you work in PRISM Builder. What you have open stays open, with your cursor in the same place.
- `npm run check` names mistakes with file, line, and what to do, also in posts and other texts. A website with a serious mistake is not published.
- `npm run upgrade` brings later versions, with their manual, and leaves your content alone. `npm run migrate` takes over a PRISM 1 website, with what you added to the line at the bottom of its pages.
- The website works in every folder and at every address without a setting. PRISM no longer uses Next.js, and builds the example website in a few seconds.
- The documentation is in the [Wiki](https://github.com/xyjoey/PRISM/wiki), in English and Chinese. It starts with a quick start, and shows how to edit with PRISM Builder and with code.

### Papers
- Buttons for PDF, slides, video, arXiv and the publisher's page, next to DOI and code. Add your own with `[[buttons]]`, with any name and icon.
- Links to the homepages of co-authors, from `content/collaborators.toml`.
- Badges, such as `badges = {Best Paper, Oral}`, and a status for papers that are not published yet, such as `status = {under-review}`.
- Options for order, headings by year or type, filters, numbers, pictures, long lists of authors and short names of venues.
- With `paper_pages = true`, a page for each paper that Google Scholar can find.
- All common BibTeX and BibLaTeX is understood. A paper with a mistake is left out with a warning, and the others are shown. Books show their publisher, and those without authors their editors. Copies from arXiv, DBLP, Google Scholar and Zotero can be added as they are, and PRISM Builder looks up several DOIs or arXiv numbers at once.
- The search also covers keywords, summaries, abstracts and publishers, finds names with letters such as ø and ł when they are typed without them, and says how many papers it has found.
- Large collaborations: a list shows 30 authors at first, or as many as `max_authors` says, and names the `collaboration`.
- The BibTeX that visitors copy is your own text, without the fields that only PRISM uses.
- Your name stands out only where it is the whole name. Add other spellings with `aliases`.

### Pages
- Every page can have `[[sections]]`: text, papers, lists, cards, timelines, galleries, posts, buttons, and code from other websites, such as maps and videos.
- Tables, footnotes, task lists, formulas, coloured code with a copy button, boxes for notes and theorems, videos, and pictures with captions in all longer texts.
- News can have a title, a link, a place, tags and badges, like the entries of other lists.
- Cards can have a picture, a link, buttons, tags, and up to three columns. Single cards and pictures can be as wide as the page or half of it, and two sections with half the width stand side by side.
- Components of your own in `custom/sections/`, for people who write React.
- The example website shows all of this once: nine papers with badges, buttons and pages of their own, projects with a gallery and a small simulation, timelines in the CV, and a blog with three posts. PRISM Builder takes it out when you start.

### Blog
- An optional blog with tags, drafts, covers, translations and an RSS feed with full texts. It is a list, one line per post below its year, or cards, and long blogs have a search field.
- Posts are set like articles, with a table of contents that follows the reader, captions for tables, and pictures side by side that open larger.
- A post can name the papers it is about. It shows them at the end, and each paper gets a button that leads to the post.
- Shared links to a post show its picture, title and summary.
- PRISM Builder has a quiet page for writing, with the finished post next to it. Text pasted from websites, Word and Google Docs keeps its headings, lists, links, tables, formulas, and bold and italic words, and the original is shown while you translate.

### Look
- Eight themes in light and dark: classic, clay, mono, silver, indigo, paper, ivy and rosewood. Set your own colours, font, corners, width, spacing, cards and menu in `[theme]`, and write CSS into `content/custom.css`.
- Texts are easier to read in light and dark mode, long names and words fit on phones, and printed pages are black on white without the menu.
- A menu with many entries folds up behind a button on windows of any width.
- Pages come in as one movement, one section after the other, and menus unfold. Visitors whose computer is set to less motion see none of it.
- Everything can be used with a keyboard and a screen reader, and the menu also works without JavaScript. Back, Forward and a reload return to the place on a page where a visitor was.

### Profile, menu and footer
- Many more profiles, such as Bluesky, Mastodon, Semantic Scholar, DBLP, Zhihu and WeChat, and links of your own with `[[links]]`.
- The photo can be round or square, larger or smaller, show another part, and be a link. Position, institution and research interests can have links.
- Menu entries can have an icon, be hidden, and open files and other websites.
- The footer, the words of the interface, and code for the head of every page are settings in `content/config.toml`.

### Languages and search engines
- Shared links show the title and description of the page they lead to.
- Each language has addresses of its own, such as `/zh/cv`, so you can send a link to one of them.
- A translation needs only what is different. Everything that is missing or empty in it comes from `content/`. `false` leaves something out in one language, such as `linkedin = false`. `url` and `favicon` below `[site]` count for all languages.
- The button for languages shows each language by its own name, such as Deutsch or Português, without a setting.
- With `url` below `[site]`, the website gets a `sitemap.xml` and `robots.txt`.

Thanks to [@virgiling](https://github.com/virgiling), whose pull request [#16](https://github.com/xyjoey/PRISM/pull/16) is the origin of the PDF and slides buttons, the links to co-authors and the paper status, and to everybody who sent ideas and reported problems.

## v1.3.4 on Dec 23, 2026
- Fixed avatar, publication previews, and favicon returning 404 when deployed under a `basePath` (e.g., `username.github.io/repo`).
- Fixed pages staying blank until JavaScript loads. Entrance animations now use CSS and respect `prefers-reduced-motion`.
- Fixed exported HTML always using English when `default_locale` is another language.
- Removed the font loaded from `jialeliu.com`. Headings use the system's Georgia, with a self-hosted Gelasio as fallback.
- Renamed the like button's storage key. Existing likes are kept.
- Fixed the Next.js version and the missing i18n example in README.

## v1.3.3 on May 13, 2026
- Fixed disabled i18n mode so browser language and stored locale preferences cannot override the default locale.
- Added inline formatting for BibTeX publication titles, including `\textit`, `\emph`, `\textbf`, `\textsc`, superscript, and subscript commands.

## v1.3.2 on Mar 19, 2026
- Added Markdown rendering for card items.

## v1.3.1 on Feb 24, 2026
- Fixed SSR/client mismatch from font stylesheet toggling. Updated font settings to be deterministic.

## v1.3.0 on Feb 22, 2026
- Added support for i18n. Set `enabled = true` in config.toml to enable this feature.
- Fixed some cases where the navigation bar indicator not working correctly.

## v1.2.1 on Feb 19, 2026
- Updated the navigation bar implementation to make it more responsive, dynamic, and natural.
- The demo site is updated as well.

## v1.2.0 on Dec 6, 2025

- Added GitHub Actions workflow for automatic deployment to GitHub Pages.
- Fixed publication highlighting with site owner name.
- Fixed co-author underline.
- Fixed broken "view all" link when one-page mode is disabled.
- Updated docs and deployment guide.

## v1.1.0 on Nov 23, 2025

- Added support for one-page mode. Set `enable_one_page_mode = true` in config.toml to enable this feature. All subpages will be rendered on the same page.
- Added more flexible settings for social icons. You may leave the config blank to hide the display of any social icon.

## v1.0.0 on Nov 18, 2025

- Initial release
