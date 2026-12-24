# CHANGELOG

## v2.0.0 (unreleased)
- Papers can have buttons for their PDF, slides, video, arXiv page and URL, next to DOI and Code. Write `pdf = {my-paper.pdf}` in `publications.bib` and put the file into `public/pdf/`, or write a web address.
- You can add buttons of your own to papers, with your own name and an icon: any Lucide icon, an emoji or an image. Define them with `[[buttons]]` in `content/publications.toml`. The same block changes the text or icon of the buttons that PRISM has already.
- PRISM has an optional blog, with tags, drafts, a table of contents, translations and RSS. Take away the `#` in front of its menu entry in `content/config.toml` and write your posts into `content/blog/`.
- Markdown can hold tables, footnotes, task lists, formulas, coloured code and pictures with captions, on all pages. Bold and italic text works next to Chinese, Japanese and Korean marks. Links to pages of your own site open in the same tab.
- With `url` below `[site]`, the site gets a `sitemap.xml` and `robots.txt` for search engines.
- Names of co-authors can be links to their homepages. List them in `content/collaborators.toml`.
- Papers that are not published yet can show a status, such as `status = {under-review}`.
- The BibTeX that visitors copy is your own text, without the fields that only PRISM uses.
- PRISM reads all common BibTeX: field names in any letter case, `@string`, `crossref`, parentheses, comments, LaTeX accents and short formulas, and the field names of BibLaTeX. A paper with a mistake in it is left out with a warning, and the others are shown.
- Your name is only highlighted where it is the whole name. Add other spellings with `aliases` in `[author]`.
- Lists of papers have options for order, headings, filters, numbers, pictures, long author lists and short venues. The search also finds keywords, and the address keeps search and filters. Books without authors show their editors.
- Papers can have badges, such as `badges = {Best Paper, Oral}`.
- With `paper_pages = true`, each paper gets a page of its own that Google Scholar can find.
- Choose one of five themes in `[theme]` of `content/config.toml`: classic, paper, modern, blackboard and iris. You can also set your own colours, fonts, corners, page width and spacing, and whether visitors start in light or dark mode.
- Your own CSS goes into `content/custom.css`.
- Text is easier to read in light and dark mode, and links in the accent colour are darker for that. Long names no longer push the menu button off the screen of a phone.
- Printed pages are black on white, without the menu.
- Every page can have `[[sections]]`, not only the homepage. New kinds of sections are cards, timeline, gallery, links and embed. Papers in a section can be chosen by keyword, type and year.
- Cards can have a picture, a link, buttons, and up to three columns.
- Many more links for your profile, such as Bluesky, Mastodon, Semantic Scholar, DBLP and WeChat, and `[[links]]` for your own.
- The photo can be round, square or a link. Position and institution can have several lines and links, and research interests can be links.
- Menu entries can have an icon, be hidden, and open files and other websites. The bottom of the page, the words of the interface and code for the head of the page can be set in `config.toml`.
- A translated page only needs the fields that are different. The others come from `content/`.
- Based on #16 by [@virgiling](https://github.com/virgiling), thank you!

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
