**English** · [中文](用代码编辑)

Your website is made from text files. You can change them on github.com, with any program on your computer, or let an [AI agent](#work-with-an-ai-agent) do it. [Quick start](Quick-start#edit-with-code-on-github) shows how to begin.

[PRISM Builder](Edit-with-PRISM-Builder) writes the same files, so you can use both.

## Where things are

| Folder | What is in it |
| --- | --- |
| `content/` | Everything that you write, in your main language |
| `content_zh/`, `content_de/` and so on | Translations, see [Languages](Languages) |
| `public/` | Pictures, PDFs and other files. `public/cv.pdf` is `/cv.pdf` on your website |
| `custom/` | [Components of your own](Own-components), for people who write code |
| `engine/` | PRISM itself. An [update](Updating-PRISM) replaces it, so leave it as it is |
| `out/` | The finished website. Every build makes it again, so do not edit it |

After you opened the zip file of a website, there is also `prism.json`. PRISM Builder needs it for **Download changes**.

In the example website, `content/` is in English and `content_zh/` in Chinese. If you need no Chinese pages, see [Only one language](Languages#only-one-language).

This is where everything stands. The last column is the same place in PRISM Builder.

| What | In the files of `content/` | In PRISM Builder |
| --- | --- | --- |
| [Name, photo, links, research interests](Profile-and-links) | `config.toml`, blocks `[author]`, `[social]` and `[[links]]`, and `about.toml`, block `[profile]` | **About you** |
| Text about you, sections of the home page | `bio.md` and `about.toml` | **Pages**, the home page |
| News | `news.toml` | **Pages**, the home page |
| [Papers](Papers) | `publications.bib`, and `publications.toml` for the look of the list | **Pages**, your papers |
| [Co-authors](Papers#co-authors) | `collaborators.toml` | **Co-authors** |
| [Blog](Blog) | `blog.toml` and the folder `blog/` | **Pages**, the blog |
| CV | `cv.toml` and `cv.md` | **Pages**, the CV |
| [Projects, teaching, awards](Projects-timeline-and-pictures) | `projects.toml`, `teaching.toml`, `awards.toml`. `ising.html` is the simulation below the projects | **Pages** |
| [Menu](Menu-footer-and-wording#the-menu) | `config.toml`, blocks `[[navigation]]` | **Pages** |
| [Theme, colours, fonts](Themes-and-CSS) | `config.toml`, block `[theme]`, and `custom.css` | **Look** |
| [Languages](Languages) | `config.toml`, block `[i18n]` | **Languages** |
| [Title, footer, wording](Menu-footer-and-wording) | `config.toml`, blocks `[site]`, `[footer]` and `[text]` | **Site settings** |

## The most common changes

**Your name and position** are below `[author]` in `content/config.toml`. Change the lines that are there:

```toml content/config.toml [author]
name = "Ada Lovelace"
title = "Researcher"
```

**News.** Put a new block at the top of `content/news.toml`:

```toml content/news.toml
[[news]]
date = "2026-12"
content = "Our [new paper](/publications) has been accepted."
```

**A paper.** Copy its BibTeX into `content/publications.bib`. With `selected`, it is on the home page, too:

```bibtex content/publications.bib
@article{lovelace2026engine,
  title    = {Programs for the Analytical Engine},
  author   = {Ada Lovelace and Charles Babbage},
  journal  = {Journal of Examples},
  year     = {2026},
  selected = {true}
}
```

**A new page** is a file and a block in the menu, as [Pages and sections](Pages-and-sections#add-a-page) shows.

**Another look** is the `name` below `[theme]` in `content/config.toml`:

```toml content/config.toml [theme]
name = "clay"
```

If your website has Chinese pages, change the name, the news and the menu in `content_zh/` as well. Papers and the look are the same for all languages.

## How to write the files

**TOML** files, such as `config.toml`, hold settings. A setting has a name, an equals sign and a value:

```toml content/config.toml
[text]
profile.like = "Say hello"
home.viewAll = "See all"

[[links]]
label = "Our lab"
url = "https://example.com/lab"
```

- Text stands in straight quotation marks: `"like this"`. Text with several lines stands between `"""` and `"""`.
- `true`, `false` and numbers stand without quotation marks.
- A list stands in square brackets, with commas between its items: `aliases = ["A. Lovelace", "A. A. Lovelace"]`.
- A name in square brackets, such as `[text]`, starts a block. What follows belongs to it until the next block.
- **Each of these blocks can stand only once in a file.** `[site]`, `[author]`, `[social]`, `[features]`, `[theme]`, `[i18n]` and `[footer]` are already in `content/config.toml`. If these pages say "below `[site]`", find that line in your file and write the new line under it. If the setting is there already, change it and do not add a second one.
- A name in double brackets, such as `[[links]]`, starts one entry of a list. Write it again for each further entry. New entries can stand at the end of the file.
- Lines that belong to no block stand at the top of the file, above the first name in brackets.
- Everything behind a `#` is a note for yourself. To switch on an example that starts with `#`, delete that sign in each of its lines.

**Markdown** files, such as `bio.md`, hold text. `**bold**`, `*italic*`, `[link](https://example.com)`, `## Heading`, and `- ` for a list are enough for most pages. [Blog](Blog#what-you-can-write) shows what else works.

**BibTeX** files hold papers, see [Papers](Papers).

To link to a page of your own website, write its address with a slash in front: `[my papers](/publications)`. Files in `public/` work the same way: `[my slides](/slides/talk.pdf)`. Upper and lower case matter.

## Commands

Run them in a terminal in the folder of your website.

| Command | What it does |
| --- | --- |
| `npm ci` | Installs what PRISM needs. Once at the start, and after an update |
| `npm run builder` | Opens [PRISM Builder](Edit-with-PRISM-Builder) |
| `npm run dev` | Shows the website at http://127.0.0.1:3000/ and follows every change |
| `npm run check` | Lists mistakes with file, line, and what to do |
| `npm run build` | Checks the content and writes the finished website to `out/` |
| `npm start` | Shows the finished website, as visitors will see it |
| `npm run upgrade` | [Gets a new version](Updating-PRISM) of PRISM |
| `npm run migrate` | [Takes over](Migration-guide) a PRISM 1 website |
| `node engine/cli.mjs pack` | Writes the finished website into one zip file, as PRISM Builder does |
| `node engine/cli.mjs open my-website.zip` | Takes the content out of such a zip file. What was in `content/`, `public/` and `custom/` before is kept in the folder `old-content/` |

Options stand behind two dashes: `npm run dev -- --port 4000` uses another port. `node engine/cli.mjs help` lists all commands and options.

`npm run check` tells apart three things. An **error** would lose content or break a page, so the website is not built until you correct it. A **warning** is most often a slip. A **hint** is worth a look and can be ignored.

## Replace the example content

PRISM comes with the homepage of an example person. **Quick start** in PRISM Builder removes it. If you edit the files yourself, change these:

- `content/config.toml`: title and description of the website, your name, your links and the menu
- `content/about.toml`, `content/bio.md` and `content/news.toml` for the home page
- `content/publications.bib` and `content/collaborators.toml` for your papers
- `content/projects.toml` with the simulation in `content/ising.html`, `content/teaching.toml` and `content/awards.toml`
- `content/cv.toml` and `content/cv.md` for the CV, and the file `public/cv.pdf`
- `content/blog.toml` and the posts in `content/blog/`
- the photo `public/bio.jpg`, the icon `public/favicon.svg`, and the files of the example in the other folders of `public/`: `papers/`, `pdf/`, `slides/`, `poster/`, `gallery/` and `blog/`. Everything in `public/` goes online, so delete what you do not use.
- the same files in `content_zh/`, if you want Chinese pages

To remove a page that you do not need, delete its block `[[navigation]]` in `content/config.toml` and in `content_zh/config.toml`. Then delete its files, such as `teaching.toml` in both folders.

`npm run check` shows links that lead to a page that is gone. It also names many files that still have a text of the example in them, with one such text for each. Run it again until it finds no more. It does not know every example, so go through the list above as well.

## Work with an AI agent

Claude Code, Codex, Cursor and other agents find the file `AGENTS.md` in the main folder, which explains how your website is made. Start the agent in this folder and say what you want, for example:

- "Add my paper with the DOI 10.1000/182. The PDF is in my Downloads folder."
- "Add a page for my talks. The list is in this document."
- "Translate the pages that have no Chinese version yet."

Ask it to run `npm run check` afterwards, and look at the result with `npm run dev` before you publish.
