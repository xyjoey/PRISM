**English** · [中文](博客)

The blog is optional. It shows posts with the newest first, and it has tags, a table of contents, search, links between posts and papers, and an RSS feed.

![The list of posts, and the beginning of a post](images/blog.webp)

## Switch it on or off

The example website has a blog with three posts. To start your own, delete the files in `content/blog/` and `content_zh/blog/`, and write your first post.

If your website has no blog yet, create the file `content/blog.toml`, which is shown below, and add the blog to the menu in `content/config.toml`:

```toml content/config.toml
[[navigation]]
title = "Blog"
type = "page"
target = "blog"
href = "/blog"
```

If your website has Chinese pages, do the same in `content_zh/config.toml`. In [PRISM Builder](Edit-with-PRISM-Builder), select **+** next to **Pages** and choose **Your own page: Blog**.

To switch the blog off, delete this block again, and the section of the type `posts` in `content/about.toml`. If your website has Chinese pages, as the example does, delete both in `content_zh/config.toml` and `content_zh/about.toml`, too. In PRISM Builder, open the blog and select **Hide page**. The files of the blog can stay for later.

The heading of the page and the sentence below it are in `content/blog.toml`, which looks like this:

```toml content/blog.toml whole
type = "blog"
title = "Blog"
description = "Notes on research and other things."
```

Two more fields change how the posts are shown:

| Field | What it does |
| --- | --- |
| `layout` | `"list"` shows title, beginning and tags of each post. `"years"` shows one line for each post below its year, all on one page. `"cards"` shows cards with the pictures |
| `per_page` | The number of posts on each page of a list or of cards. Without it, 10 |

From 15 posts on, the blog has a search field for titles, summaries, headings and tags.

## Write a post

In PRISM Builder, open the blog and select **New post**. [Edit with PRISM Builder](Edit-with-PRISM-Builder#where-to-find-things) tells more about it. With code, each post is a file in `content/blog/`. Its name is its address: `my-first-post.md` is at `/blog/my-first-post`. Use small letters, digits and hyphens.

This is the file `content/blog/my-first-post.md`:

```markdown content/blog/my-first-post.md
---
title: My first post
date: 2026-06-12
description: Why I started to write.
tags: [Notes, Teaching]
---

This is the **first paragraph** of the post.
```

Between the two lines `---` stand the settings. Only `title` and `date` are needed.

| Setting | What it does |
| --- | --- |
| `title` | The heading. Put it into quotation marks if it has a colon in it |
| `date` | The posts are sorted by it. Write it as year, month and day. A post does not wait for its day: with a date in the future it is public at once, unless it is a draft |
| `updated` | The day of a later change |
| `description` | One or two sentences for the list, for shared links, and below the title. Without it, the list shows the beginning of the post |
| `authors` | Names, for posts by several people or by a guest, such as `[Ada Lovelace, Mary Somerville]`. Without it, you are the author |
| `tags` | Each tag has a page with all its posts |
| `cover` | A picture above the post and in the list, such as `/blog/engine.jpg` for the file `public/blog/engine.jpg` |
| `draft: true` | Keeps the post out of the website while you are still writing. `npm run dev` and PRISM Builder show it |
| `pinned: true` | Keeps the post at the top of the list |
| `badges` | [Badges](Papers#badges) next to the title |
| `links` | Buttons below the title, as in the next example |
| `papers` | The papers that the post is about, by their keys in your `.bib` files, such as `[lovelace1843notes]`. The post shows them, and each paper gets a button **Blog** that leads to the post |

A post with buttons, `content/blog/summer-school.md`:

```markdown content/blog/summer-school.md
---
title: "Summer school: a report"
date: 2026-08-30
badges: [Report]
links:
  - label: Slides
    url: /slides/existence-of-solutions.pdf
  - label: Code
    url: https://github.com/ada-lovelace/summer-school
    icon: github
---

It was warm.
```

The title can have formulas and emphasis too, such as `title: "Why $e^{i\\pi} = -1$"`. Write each `\` twice between quotation marks.

Only the text of a draft stays out of the website. The pictures and files that it uses are in `public/`, and everything in there is public. If nobody may see them yet, or know their names, add them when you publish the post. On GitHub, everybody can also read the drafts themselves in a public repository.

## What you can write

This works in posts, in all other `.md` files, and in the texts of pages, sections, cards and timelines. Some texts can do less:

- News and other entries of a list are one sentence with bold, italics, links and formulas. An entry of several lines, between `"""`, can have everything below.
- Captions in a gallery, research interests and the lines below your name are always one sentence.
- Titles, subtitles, dates and tags of news, cards and timelines are plain text.

````markdown content/blog/everything.md
---
title: Everything
date: 2026-07-01
---

**Bold**, *italic*, ~~deleted~~, `code`, and a [link](https://example.com).
A footnote stands at the end of the page.[^1]

## A heading

- A list
- with tasks:
  - [x] done
  - [ ] still open

1. A list
2. with numbers

> A quotation

| Method | Error |
| :----- | ----: |
| Euler  |  0.12 |
| Heun   |  0.03 |

A formula in the text, $e^{i\pi} + 1 = 0$, and one by itself:

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

```python
def greet(name):
    return f"Hello, {name}"
```

![The Analytical Engine](https://example.com/engine.jpg "This is the caption.")

[^1]: Here it is.
````

- Pictures of your own belong into `public/`: write `![Description](/blog/engine.jpg "Caption")` for the file `public/blog/engine.jpg`. The caption is optional.
- `*emphasis*` is in italics, and in Chinese with dots below the characters.
- Write `%20` for each space in an address: `[CV](/My%20CV.pdf)` leads to `public/My CV.pdf`.
- Put `\` in front of a dollar sign that does not start a formula: `\$5`.
- These HTML elements work: `<b>`, `<i>`, `<del>`, `<sub>`, `<sup>`, `<kbd>`, `<mark>`, `<br>`, and `<details>` with `<summary>` for a part that is folded away. All other HTML shows up as it is written. For a map or a form, add a [section of the type `embed`](Projects-timeline-and-pictures#maps-videos-and-other-code) to a page.

### Boxes

A quotation that starts with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` becomes a coloured box, as on GitHub. Text behind it is the title. With `-` the box is closed at first, and any other word, such as `[!THEOREM]`, makes a plain box. Here are two for a post or a page such as `content/cv.md`:

```markdown content/cv.md
> [!TIP] Before you start
> Install Python 3.12 or newer.

> [!PROOF]- Proof of theorem 1
> By induction over $n$.
```

### Code with a title

A title stands behind the language, in a post as in `content/cv.md`:

````markdown content/cv.md
```python title="greet.py"
print("Hello")
```
````

Every block of code has a button that copies it.

### Videos

Put the address of a video on YouTube, Vimeo or Bilibili alone in a paragraph. The address of a file in `public/` that ends in `.mp4` or `.webm`, such as `/blog/experiment.mp4`, works in the same way. A picture that links to a video is shown until the video starts. In a post or in `content/cv.md`:

```markdown content/cv.md
https://www.youtube.com/watch?v=aqz-KE-bpKQ

[![The first run](https://example.com/run.jpg "What happens after an hour.")](https://vimeo.com/76979871)
```

The website of the video learns about a visitor only when the visitor starts it.

### Pictures and tables in a post

- Pictures in the same paragraph stand beside each other, in as many rows as they need. A picture that is larger than its place opens in full size with a click.
- A paragraph such as `Table 1: Errors of both methods` directly above or below a table becomes its caption.

## Translations

A translation is a file with the same name in the folder of the other language, such as `content_zh/blog/my-first-post.md`. Settings that you leave out there, for example the date, come from the original. So does `draft: true`, and with `draft: false` a translation is published before its original. As long as a translation has only settings, such as its title, the text of the original follows below them, with a note. A post that has no translation is shown in its own language, with a note.

## RSS and the home page

Feed readers find the feed at `/rss.xml`, with the whole text of the ten newest posts. A link to a post that somebody shares shows its picture and its description. For both, PRISM needs the address of your website, below `[site]` in `content/config.toml`:

```toml content/config.toml [site]
url = "https://username.github.io"
```

The home page of the example shows the two newest posts. In `content/about.toml`, `limit` in the section of the type `posts` says how many there are. Such a section works on every page, also with the posts about only one topic. This one is for the end of `content/teaching.toml`:

```toml content/teaching.toml
[[sections]]
type = "posts"
title = "Posts about numerics"
tag = "Numerics"
limit = 3
```

The section shows the date, the title and one line of the summary for each post. With `layout = "cards"` it shows cards with pictures, and with `tag = "Teaching"` only the posts with this tag.
