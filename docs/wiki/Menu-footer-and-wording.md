**English** · [中文](菜单页脚和文字)

All of this is in `content/config.toml`. In [PRISM Builder](Edit-with-PRISM-Builder) it is under **Site settings**, and the pages of the menu are under **Pages**.

A translation has its own title, menu, footer and words in `content_<locale>/config.toml`. In the example website, change them for the Chinese pages in `content_zh/config.toml`. The icon, the address of the website and code for statistics are the same in all languages, so they only stand in `content/config.toml`.

## The menu

The menu is a list of `[[navigation]]` blocks in `content/config.toml`, in the order in which they are shown. An entry leads to a page, a file or another website:

```toml content/config.toml
[[navigation]]
title = "My CV"
type = "page"
target = "cv"
href = "/cv"

[[navigation]]
title = "Lab"
type = "link"
href = "https://example.com/lab"
icon = "flask-conical"

[[navigation]]
title = "Poster"
type = "link"
href = "/poster/existence-of-solutions.pdf"
```

- `title` is what the menu shows.
- For `type = "page"`, `target` names the file in `content/` without `.toml`, and `href` is the same name after a slash. The home page is `/`.
- For `type = "link"`, `href` is a web address or a file in `public/`.
- `icon` is optional and works for both. [Icons](Profile-and-links#icons) lists what you can write there.
- `hidden = true` leaves the entry out of the menu. The page stays online for everybody who has its address, and a translation can still show it.

A menu that does not fit next to the title is behind a button, as on phones.

If the website has a second language, add the entry to the menu in `content_<locale>/config.toml` as well.

## The bottom of the page

At first, the bottom of each page shows only the date of the last update and “Built with PRISM”. For a text of your own, such as a copyright notice, write it below `[footer]` in `content/config.toml`. If this line is not there, add it at the end of the file:

```toml content/config.toml [footer]
text = "© Ada Lovelace. Photo by [Mary Somerville](https://example.com)."
show_date = true
```

Each link next to the text is a block of its own, also in `content/config.toml`:

```toml content/config.toml
[[footer.links]]
label = "Privacy"
url = "https://example.com/privacy"
```

`show_date = false` takes away the date. The date is the day on which the website was made: in PRISM Builder today, and on GitHub the day of the last change. For another text, write `last_updated = "November 2026"` below `[site]`.

## Title, description and icon of the website

Below `[site]` in `content/config.toml`:

```toml content/config.toml [site]
title = "Ada Lovelace"
description = "Researcher at the University of Example."
favicon = "/favicon.svg"
url = "https://username.github.io"
```

- `title` stands at the top left of every page and in the tab of the browser. Search results and the previews of shared links show it as the name of the website.
- `description` describes the home page there. In previews, it also stands for pages without a description of their own.
- `favicon` is the small picture in the tab of the browser. Put yours into `public/`, as `.svg`, `.png` or `.ico`.
- `url` is the address of the finished website. Previews, the RSS feed, `sitemap.xml` and Google Scholar need it.

## Other words

You can replace every word that PRISM itself puts on a page. Write the name of the word, a dot between its parts, and your text:

```toml content/config.toml
[text]
profile.like = "Say hi"
profile.researchInterests = "I think about"
home.viewAll = "Show everything"
publications.buttons.pdf = "Read"
blog.allPosts = "The whole notebook"
```

In a translation, write `[text]` into `content_<locale>/config.toml`. The words of `content/config.toml` are only for the main language.

All names are in the file [`messages.ts`](https://github.com/xyjoey/PRISM/blob/main/engine/site/lib/i18n/messages.ts). If you mistype one, `npm run check` tells you the names that exist.

## Visitor statistics

PRISM counts nobody. Services such as Google Analytics, Cloudflare Web Analytics, Umami or GoatCounter give you a few lines of code. In PRISM Builder, put them into **Code for every page**, or in the file between three single quotation marks, at the end of `content/config.toml`:

```toml content/config.toml
[head]
html = '''
<script defer src="https://example.com/count.js" data-site="abc123"></script>
'''
```

They then are in the head of every page. You can also save them as the file `content/head.html`, without the lines of TOML around them. Meta tags with which Google or Bing check that a website is yours go to the same place.

Some counters show a picture or a map on the page, such as ClustrMaps or MapMyVisitors. They need a place there, so put their code into a [section of the type `embed`](Projects-timeline-and-pictures#maps-videos-and-other-code).

Think about your visitors: in many countries you have to tell them about such services, or ask them first.
