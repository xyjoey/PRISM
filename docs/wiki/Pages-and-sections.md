**English** · [中文](页面和区块)

A website has pages, and a page is made of sections: some text, a list of papers, a row of cards. Every kind of section works on every page, and as often as you like.

In [PRISM Builder](Edit-with-PRISM-Builder), select **+** next to **Pages** for a new page, and **Add section** below the form of a page. In the files it works like this:

## Add a page

A page is a file in `content/` and an entry in the menu. For a page about your talks, create the file `content/talks.toml`:

```toml content/talks.toml
type = "card"
title = "Talks"

[[items]]
title = "Programs for the Analytical Engine"
subtitle = "Conference on Computing, London"
date = "2026-06"
content = "Invited talk, with [slides](https://example.com/slides.pdf)."
```

Then add the page to the menu in `content/config.toml`. The place of the block is the place in the menu:

```toml content/config.toml
[[navigation]]
title = "Talks"
type = "page"
target = "talks"
href = "/talks"
```

`target` is the name of the file without `.toml`, and the page is at `/talks`. If your website has a second language, add the entry to `content_<locale>/config.toml` as well.

The first line of the file says what kind of page it is:

| `type` | What the page shows |
| --- | --- |
| `"text"` | A Markdown file, named in `source`. Good for a CV |
| `"card"` | Cards from `[[items]]`. Good for talks, teaching and awards |
| `"publication"` | [Papers](Papers) from a `.bib` file, with search and filters |
| `"blog"` | [Posts](Blog) from a folder |
| `"page"` or no `type` | Only the sections that you add |

To hide a page, write `hidden = true` into its entry in the menu. The page keeps its address, and links to it still work. To remove it, delete the entry and the file, in each language. `npm run check` tells you if something else still needs the page.

## Add a section

Sections are blocks that start with `[[sections]]`. They appear in the order of the file. On the home page, `content/about.toml`, they are the whole page. The Chinese home page of the example has its own list, in `content_zh/about.toml`. On other pages they stand below what the page shows anyway.

A new page with three sections is, for example, the file `content/research.toml`:

```toml content/research.toml
title = "Research"
description = "What I work on."

[[sections]]
type = "markdown"
title = "Overview"
content = """
I study **programs** for machines that do not exist yet.

- Bernoulli numbers
- Music
"""

[[sections]]
id = "papers"
type = "publications"
title = "Papers about engines"
keywords = ["Tensor Networks", "Numerical Analysis"]
limit = 3

[[sections]]
type = "links"
[[sections.links]]
label = "All code"
url = "https://github.com/ada-lovelace"
icon = "github"
[[sections.links]]
label = "Poster"
url = "/poster/existence-of-solutions.pdf"
icon = "image"
```

Its entry in the menu, in `content/config.toml`:

```toml content/config.toml
[[navigation]]
title = "Research"
type = "page"
target = "research"
href = "/research"
```

| `type` | What it shows |
| --- | --- |
| `"markdown"` | Text, from `content` or from a file with `source = "bio.md"` |
| `"publications"` | Papers. Choose them with `filter = "selected"`, `keywords`, `types`, `years` and `limit`. `view = "full"` adds pictures, buttons, search and filters |
| `"list"` | Short entries with a date, such as `source = "news.toml"` |
| `"cards"`, `"timeline"`, `"gallery"` | [Projects, positions and pictures](Projects-timeline-and-pictures) |
| `"posts"` | The newest posts of your [blog](Blog). Choose them with `tag` and `limit`, and their look with `layout` |
| `"links"` | A row of buttons |
| `"embed"` | [A map, a video](Projects-timeline-and-pictures#maps-videos-and-other-code) or other code |

Each section can have a `title` and a `description`. Without a title it follows the section above without a heading. A section with nothing to show is left out. One that has a `source` and also a text or entries of its own shows only its own.

Two sections in a row with `width = "half"` stand side by side. On phones they are below each other.

With an `id`, a section has an address of its own: `/research#papers`, and `/#news` on the home page.

[All fields](All-fields#sections) lists everything that a section can have.

## Show the content of a page in two places

A section can use the file of another page. Added to `content/about.toml`, this shows the first three awards on the home page:

```toml content/about.toml
[[sections]]
type = "cards"
title = "Latest awards"
source = "awards.toml"
limit = 3
```

## All pages on one

In one-page mode, the home page shows all pages below each other, and the menu leads to the places on it. The blog keeps its own page, and a section of the type `posts` shows its latest posts on the home page. Change this line below `[features]` in `content/config.toml`:

```toml content/config.toml [features]
enable_one_page_mode = true
```
