**English** · [中文](个人信息和链接)

The left side of the home page shows who you are. In [PRISM Builder](Edit-with-PRISM-Builder), your name, photo, contact, links and research interests are under **About you**. The text about you and the news are on the home page below **Pages**, and the like button is under **Site settings**. In the files, most of this is in `content/config.toml`, where the blocks `[author]` and `[social]` already exist: change their lines, and add those that are missing.

The Chinese pages of the example take the name, position, address, research interests and news from the files in `content_zh/`. Change them there, too, or use [only one language](Languages#only-one-language).

## Name, position and photo

Below `[author]` in `content/config.toml`:

```toml content/config.toml [author]
name = "Ada Lovelace"
title = "Researcher"
institution = "[University of Example](https://example.com)"
```

`title` and `institution` can have links, as here, and several lines. Put a text with several lines between `"""` and `"""`.

The photo is in the same block:

```toml content/config.toml [author]
avatar = "/ada.jpg"
avatar_size = 80
avatar_shape = "circle"
avatar_position = "50% 20%"
avatar_link = "/cv"
```

- Upload the photo to the folder `public/`. The file `public/ada.jpg` is written as `/ada.jpg`. A photo about 600 pixels wide is sharp on all screens.
- `avatar_size` is a percentage of the usual size, from 25 to 150. In PRISM Builder it is the slider below the photo.
- `avatar_shape` is `rounded`, `circle` or `square`.
- `avatar_position` says which part of the photo stays in view if it is not square: first from the left, then from the top. `"top"` and `"center"` work, too.
- `avatar_link` opens when visitors click on the photo.

## E-mail and address

Below `[social]` in `content/config.toml`:

```toml content/config.toml [social]
email = "ada@example.com"
location = "London, UK"
location_url = "https://maps.app.goo.gl/example"
location_details = ["Room 123, Science Building", "University Avenue, London"]
```

These are icons under your name. Visitors see the text when they point at an icon or tap on it.

## Profiles on other websites

These lines are also below `[social]` in `content/config.toml`. Write the address of your page, or only your user name or number there. A line that is missing or empty shows no icon. The icons stand in the order in which you write the lines.

```toml content/config.toml [social]
email = "ada@example.com"
google_scholar = "https://scholar.google.com/citations?user=abc123"
orcid = "0000-0002-1825-0097"
github = "ada-lovelace"
linkedin = "https://www.linkedin.com/in/ada-lovelace"
semantic_scholar = "https://www.semanticscholar.org/author/1234567"
bluesky = "ada.bsky.social"
mastodon = "@ada@mastodon.social"
wechat = "ada-lovelace"
phone = "+44 131 650 1000"
```

PRISM also knows `dblp`, `researchgate`, `arxiv`, `openreview`, `huggingface`, `gitlab`, `x`, `threads`, `instagram`, `facebook`, `youtube`, `medium`, `zhihu`, `bilibili`, `weibo`, `xiaohongshu`, `qq`, `telegram`, `whatsapp`, `discord`, `website`, `cv` and `rss`. A name that is shown and not a page, such as the one on WeChat, appears when visitors point at the icon.

## Links of your own

Each link is a block in `content/config.toml`, and stands after the profiles. The example has two of them.

```toml content/config.toml
[[links]]
label = "Our lab"
url = "https://example.com/lab"
icon = "flask-conical"

[[links]]
label = "Office hours"
detail = "Tuesday, 14:00 to 16:00"
icon = "🕑"
```

A link can have an address (`url`), a text that appears on pointing at it (`detail`), or both.

## Icons

Wherever PRISM asks for an `icon`, you can write one of these:

- a name from [v0.lucide.dev/icons](https://v0.lucide.dev/icons), such as `flask-conical` or `book-open`
- the logo of a website that PRISM knows, such as `bluesky`, `orcid`, `google-scholar`, `hugging-face` or `zhihu`
- an emoji, such as `🕑`
- a picture of your own: put `lab.svg` into `public/icons/` and write `/icons/lab.svg`

## Text about you and research interests

The text on the home page is `content/bio.md`. Write it as [Markdown](Blog#what-you-can-write), with an empty line between two paragraphs.

The research interests stand below the photo. They are a list below `[profile]` in `content/about.toml`:

```toml content/about.toml [profile]
research_interests = [
  "Analytical engines",
  "[Bernoulli numbers](https://en.wikipedia.org/wiki/Bernoulli_number)",
]
```

## News

News are blocks in `content/news.toml`. They appear in the order of the file, so put the newest first.

```toml content/news.toml
[[news]]
date = "2026-05"
content = "Our paper on [the Analytical Engine](/publications) was accepted."

[[news]]
date = "2026-01"
content = "I moved to London."
```

An entry can also have a `title`, a `link` for it and the other fields of [items](All-fields#items).

## The like button

The button below the photo is a small greeting. It only remembers the click in the browser of the visitor, and nothing is counted. To take it away, change this line below `[features]` in `content/config.toml`:

```toml content/config.toml [features]
enable_likes = false
```
