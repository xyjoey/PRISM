# PRISM

An academic homepage, made from text files. Most requests are content edits: change files in `content/` and `public/`, and leave the rest alone. `docs/wiki/` explains everything with examples (also at https://github.com/xyjoey/PRISM/wiki), and `docs/wiki/All-fields.md` lists every field.

## Commands

- `npm run check` lists problems with file and line. Run it after every edit and correct what your edit caused. `npm run --silent check -- --format json` prints the same for programs.
- `npm run dev` shows the website at http://127.0.0.1:3000/ and follows every change.
- `npm run build` checks the content and writes the website to `out/`. `npm start` shows the result.
- `npm run builder` opens the visual editor for the owner. It takes over edits that you make at the same time.
- `npm run upgrade` gets a new version of PRISM. `npm run migrate -- <folder or zip>` takes over a PRISM 1 website, which has a folder `src/`.
- `node engine/cli.mjs open <zip>` takes the content out of a website that was downloaded from PRISM Builder, and `node engine/cli.mjs pack` makes such a zip. What was in `content/`, `public/` and `custom/` before goes to `old-content/`.
- `node engine/cli.mjs help` lists all commands and options.
- If packages are missing, run `npm ci` first. Node.js 22.18 or newer is required.

## Rules for content

- Never invent facts. Take DOI, venue, pages, dates and co-authors from the owner, a file, or a page you opened. Leave out what you do not know, and say so.
- Keep the entries, fields and comments that you were not asked to change.
- `content/` is the default language. `content_zh/` and other `content_<locale>/` folders hold translations under the same file names. A file that is missing or empty there is taken from `content/`, and so is a field that is missing or empty in a page file or in `config.toml`. `false` leaves something out there, as in `linkedin = false`. Pages of the other languages are at `/<locale>/cv`, but links in the content are always written `/cv`. When you change a file that has a translation, change both, or tell the owner which one is behind.
- Link a file in `public/` from the root of the site: `public/cv.pdf` is `/cv.pdf`. Upper and lower case matter.
- Do not edit `out/`. Every build replaces it.
- Commit or push only when asked, because a push can publish the website. Pull requests with someone's own content never go to `xyjoey/PRISM`.

## Add a paper

Fetch the entry instead of writing it: `curl -sLH "Accept: application/x-bibtex" https://doi.org/<doi>` or `curl -sL https://arxiv.org/bibtex/<id>`. Compare title and authors with what the owner told you. Add it to `content/publications.bib` and complete it like this:

```bibtex
@inproceedings{lovelace2026engine,
  title     = {Programs for the Analytical Engine},
  author    = {Ada Lovelace#* and Charles Babbage# and Mary Somerville},
  booktitle = {Conference Name},
  year      = {2026},
  month     = jun,
  doi       = {10.1000/example},
  selected  = {true},
  preview   = {engine.png}
}
```

- `code`, `slides`, `video`, `status`, `badges` and `description` are optional. `badges = {Best Paper, Oral}` shows small labels, with text and colour in the `[[badges]]` of `content/config.toml`. A PDF in `public/pdf/` is `pdf = {name.pdf}`.
- `#` marks equal contribution and `*` a corresponding author. `selected` shows the paper on the homepage. `preview` is a picture in `public/papers/`.
- Papers are sorted by date. The owner's name stands out when it matches `name` or one of the `aliases` in `[author]` of `content/config.toml`.
- Ask whether the paper also belongs in `content/news.toml` and `content/cv.md`.

## Other common edits

- Bio: `content/bio.md`. Research interests and the sections of the homepage: `content/about.toml`.
- Name, position, photo, e-mail and links: `[author]` and `[social]` in `content/config.toml`. The name of the website, at the top of every page and in search results, is `title` in `[site]`.
- Look: `[theme]` in `content/config.toml` sets the theme, `accent`, `font`, `radius`, `width`, `density` and `mode`. For anything else write `content/custom.css`, which is loaded after PRISM's own styles.
- News: a `[[news]]` block with `date` and `content` at the top of `content/news.toml`.
- Menu: the `[[navigation]]` blocks in `content/config.toml`, in the order they are shown. A translation has its own full list in `content_<locale>/config.toml`, so change that too.
- Post: add `content/blog/<address>.md` that starts with `title`, `date: 2025-11-18` and `tags: [One, Two]` between two lines `---`. `draft: true` keeps it out of the finished site, and `papers: [lovelace2026engine]` links it with papers by their keys. A translation is `content_<locale>/blog/<address>.md` and may leave out what stays the same. A website without a blog first needs a menu block with `type = "page"`, `target = "blog"` and `href = "/blog"`, and `content/blog.toml` with `type = "blog"` and `title`.
- New page: create `content/talks.toml` and add a menu block with `title = "Talks"`, `type = "page"`, `target = "talks"` and `href = "/talks"`. Without a menu block the page is not built; with `hidden = true` in it, the menu leaves the page out. Start the file with `type = "card"` and `title`, then one `[[items]]` block for each card, as in `content/awards.toml`. For running text use `type = "text"` and `source = "talks.md"`, as in `content/cv.toml`.
- Language: in `[i18n]` of `content/config.toml`, set `enabled = true` and add the code to `locales`, as in `locales = ["en", "pt-br"]`. Then create `content_pt-br/` with the translated files, first of all `config.toml` with `[site]`, `[author]` and the whole menu, `about.toml` and `bio.md`. The button for languages shows the name that a language has for itself, and `[i18n.labels]` can replace it. PRISM's own words, such as “Search”, exist only in English and Chinese. For any other language, write them below `[text]` in `content_<locale>/config.toml`. See `docs/wiki/Languages.md`.
- Page that the owner does not need: delete its `[[navigation]]` block in every `config.toml`, then its files. For the blog, delete the `posts` section in `about.toml` too.
- Section: a `[[sections]]` block at the end of any page file, with `type` = `markdown`, `publications`, `list`, `cards`, `timeline`, `gallery`, `posts`, `links` or `embed`. See `docs/wiki/Pages-and-sections.md`.

## Changing PRISM itself

- `content/`, `public/` and `custom/` belong to the owner. `engine/` is PRISM, and an upgrade replaces it, so tell the owner before you change anything there. Look for a field, CSS in `content/custom.css`, or a component in `custom/sections/` first (`docs/wiki/Own-components.md`).
- `engine/site/` draws pages and holds components, styles and content loading, `engine/schema/` defines all content fields, `engine/node/` holds the commands. After a change of the schema, run `node docs/reference.ts`.
- Code in `engine/site/`, `engine/schema/` and `engine/edit/` also runs in browsers: no `node:` imports. Node runs the `.ts` files in `engine/node/`, `engine/schema/` and `engine/edit/` directly: import them with their ending, and use no enums.
- Before you finish: `npm run typecheck && npm run lint && npm test && npm run build`. If pages can look or work differently, also run `npm run test:browser`, which needs `npx playwright install chromium` once.
