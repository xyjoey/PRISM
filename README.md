<div align="center">
  <img src="./logo.png" alt="PRISM Logo" height="100"/>
</div>

# PRISM

**English** · [中文](README_cn.md) · [Demo](https://prism-demo.pages.dev)  · [Changelog](CHANGELOG.md)

**If you like this project, please give it a star ⭐️**

PRISM stands for **P**ortfolio & **R**esearch **I**nterface **S**ite **M**aker. It is a modern, configurable, and high-performance personal website template built with Next.js, Tailwind CSS, and TypeScript. It is designed for researchers, developers, and academics to showcase their work, publications, and portfolio with ease.

Feel free to customize your own version of PRISM with coding agents.

![PRISM Preview](screenshot.png)

## ✨ Features

*   **📄 Configuration-Driven**: Manage your entire site's content using simple `TOML`, `Markdown`, and `BibTeX` files in the `content/` directory. No code changes required for content updates!
*   **📚 BibTeX Support**: Directly render your publications from a `.bib` file. Includes search, filtering (Year, Type), and automatic citation generation.
*   **🎨 Modern Design**: Clean, responsive UI with a beautiful serif/sans-serif typography pairing, smooth animations (Framer Motion), and Dark Mode support.
*   **⚡️ High Performance**: Built on Next.js 15 with Turbopack. Static export ensures blazing fast load times and easy deployment.
*   **🔍 SEO Optimized**: Dynamic metadata generation for every page.
*   **🧩 Dynamic Routing**: Easily add new pages by simply creating a config file.

## 🚀 Getting Started

### Prerequisites

*   Node.js 22 or later
    *   **Important**: Please download and install Node.js manually from [https://nodejs.org/en/download](https://nodejs.org/en/download).
    *   Better not to use the pre-installed version on your system, as it may be outdated or incompatible.
*   npm, pnpm, or yarn

### Installation

1.  **Clone the repository:**

    ```bash
    git clone https://github.com/xyjoey/PRISM.git
    cd PRISM
    ```

2.  **Install dependencies:**

    ```bash
    npm install
    ```

3.  **Run the development server:**

    ```bash
    npm run dev
    ```

    Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## 🛠️ Configuration

All content lives in the `content/` directory.

### 1. Global Site Config (`content/config.toml`)
Configure your site title, author details, social links, and navigation menu here. The file also has examples for links of your own, the shape of your photo, the bottom of the page, other words for the interface and visitor statistics.

```toml
[site]
title = "Your Name"
description = "Personal website of Your Name"
url = "https://your-website.com"

[author]
name = "Your Name"
title = "PhD Student / Researcher"
# ...

[features]
enable_likes = true
```

**Colours and fonts**: choose a theme and change what you like. Every line is optional.

```toml
[theme]
name = "classic"       # classic, paper, modern, blackboard or iris
accent = "#1e5aa8"     # links and buttons; background and text can be set too
font = "georgia"       # georgia, palatino, stix, helvetica or atkinson
radius = "medium"      # none, small, medium or large
width = "normal"       # narrow, normal or wide
density = "normal"     # compact, normal or spacious
mode = "system"        # what visitors see first: system, light or dark
switcher = true        # the button for light and dark

[theme.dark]           # other colours in dark mode
accent = "gold"
```

Text in your colours is made darker or lighter where it would be hard to read. For anything else, write CSS into `content/custom.css`. Pictures and fonts for it belong in `public/`.

### 2. Homepage (`content/about.toml`)
Customize the "About" section, "News", and "Selected Publications" on the homepage.

### 3. Publications (`content/publications.bib`)
Export your publications from Google Scholar, Zotero, or Mendeley to `content/publications.bib`. PRISM automatically parses this file to generate your Publications page. These extra fields in the bib file change how a paper is shown:

| Field | What it does |
| --- | --- |
| `selected = {true}` | Shows the paper on the homepage. |
| `preview = {image.png}` | Shows an image from `public/papers/`. |
| `description = {...}` | Shows a short text below the venue. |
| `pdf`, `slides`, `video`, `code` | Adds a button. Write a web address, or the name of a file: `pdf = {my-paper.pdf}` opens `public/pdf/my-paper.pdf`, `slides = {talk.pdf}` opens `public/slides/talk.pdf`. For files in other folders of `public/`, start with a slash: `pdf = {/files/my-paper.pdf}`. |
| `doi`, `url`, `arxiv` | Adds a button. `eprint` with `archivePrefix = {arXiv}` works too. |
| `status` | For papers that are not published yet: `accepted`, `under-review`, `submitted`, `in-preparation`, `draft`, or your own words. |

**Your own buttons**: define a button once at the end of `content/publications.toml`, with a name and, if you like, an icon. Each paper with a field of that name gets it, here with `poster = {my-poster.pdf}` for the file `public/poster/my-poster.pdf`:

```toml
[[buttons]]
field = "poster"
label = "Poster"
icon = "image"   # a name from https://v0.lucide.dev/icons, an emoji, or an image
```

To use an image of your own, put it into `public/`, for example as `public/icons/poster.svg`, and write `icon = "/icons/poster.svg"`. It can be an `.svg`, `.png`, `.jpg` or `.webp` file.

With `field = "pdf"`, `"code"` and so on, you change the text or icon of a button that PRISM has already. A translation in `content_<locale>/publications.toml` only needs the `field` and what is different.

**Co-authors**: list their homepages in `content/collaborators.toml`, and their names become links:

```toml
[[people]]
name = "Ada Lovelace"
aliases = ["A. Lovelace"]   # other spellings, optional
homepage = "https://example.com"
```

Upper and lower case, accents and the order of first and last name make no difference. If two people have the same name, the first one in the file gets the link.

Publication titles support a subset of BibTeX inline formatting commands, including `\textit{}`, `\emph{}`, `\textbf{}`, `\textsc{}`, `\textsuperscript{}` and `\textsubscript{}`.

### 4. Adding New Pages
To add a new page (e.g., "Projects"), create a TOML file in `content/` (e.g., `content/projects.toml`) and add it to the `navigation` list in `content/config.toml`.

Supported page types:
*   `text`: Renders Markdown content (Great for CVs, Bio).
*   `card`: Renders a list of cards (Great for Projects, Awards). Content of each card item supports Markdown.
*   `blog`: Lists the posts of a folder, newest first, with tags and an RSS feed. Each post is one `.md` file in `content/blog/`, such as `hello-world.md`, which is also its address. To see the sample post, take away the `#` in front of the blog's menu entry in `content/config.toml`. RSS and `sitemap.xml` need the address of your site: `url = "https://…"` below `[site]`.
*   `publication`: Renders the full publications list with filters.

Every page, and the homepage too, can have `[[sections]]`. A page that only consists of sections needs no `type`:

```toml
title = "Projects"

[[sections]]
type = "cards"
title = "Robots"
columns = 2

[[sections.items]]
title = "Walking robot"
date = "2026"
content = "It walks."
image = "/projects/robot.jpg"
link = "https://example.com"
```

| `type` | What it shows |
| --- | --- |
| `markdown` | Text from `content`, or from a file with `source = "bio.md"`. |
| `publications` | Papers. Choose them with `filter = "selected"`, `keywords`, `types`, `years` and `limit`. `view = "full"` adds search and filters. |
| `list` | Short entries with a date, such as `source = "news.toml"`. |
| `cards`, `timeline`, `gallery` | `[[sections.items]]` with `title`, `subtitle`, `date`, `place`, `content`, `image`, `icon`, `link`, `links` and `tags`. All of them are optional, but a gallery only shows entries with an `image`. |
| `posts` | The newest posts of your blog. Choose them with `tag` and `limit`. |
| `links` | Buttons from `[[sections.links]]` with `label`, `url` and `icon`. |
| `embed` | HTML of your own, such as a map or a video, from `html` or from a file with `source = "map.html"`. Scripts in it work too. |

An `id` makes a place that you can link to: `/projects#robots`. A section with nothing to show is left out.

Markdown can hold tables, footnotes, task lists, code with colours, and formulas such as `$x^2$` or `$$…$$`. `![Text](/photo.jpg "Caption")` shows a picture with a caption.

### 5. I18N Support (`content_<locale>/`)
PRISM now supports i18n, i.e., multi-language.

*   Default language lives in `content/`.
*   Additional languages live in `content_<locale>/` (for example: `content_zh/`, `content_en/`).
*   Keep the same filenames across directories. Example:
    *   `content/cv.md` (default)
    *   `content_zh/cv.md`
*   If a localized file is missing, PRISM automatically falls back to the default `content/` version. A field that you leave out in a localized page file comes from there too.

Configure language behavior in `content/config.toml`:

```toml
[i18n]
enabled = true            # set to false for a single-language site
locales = ["en", "zh"]
default_locale = "en"
mode = "auto"             # "auto": follow the browser language; "fixed": start with fixed_locale
fixed_locale = "en"
persist = true            # remember the visitor's choice
switcher = true           # show the language switcher

[i18n.labels]
en = "English"
zh = "中文"
```

## 📦 Deployment

PRISM is optimized for static deployment.

```bash
npm run build
```

This generates a static `out/` directory that can be hosted anywhere.

👉 **[Read the full Deployment Guide](docs/deployment.md)** for instructions on deploying to **GitHub Pages** and **Cloudflare Pages**.

## 📂 Project Structure

```
PRISM/
├── content/              # All user-editable content (TOML, BibTeX, MD)
├── public/               # Static assets (images, papers)
├── src/
│   ├── app/              # Next.js App Router
│   ├── components/       # React components
│   ├── lib/              # Utility functions (parsers, config loaders)
│   └── types/            # TypeScript definitions
├── next.config.ts        # Next.js configuration
└── tailwind.config.ts    # Tailwind CSS configuration
```

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

Thanks to [@virgiling](https://github.com/virgiling) for the PDF and slides buttons, co-author links and paper status ([#16](https://github.com/xyjoey/PRISM/pull/16)).

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
