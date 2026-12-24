**English** · [中文](文件和命令)

Your website is made from text files. This page explains where they are, how to write them, and which commands there are. You do not need it if you use [PRISM Builder](PRISM-Builder).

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

The files in `content/` are:

| File | What is in it |
| --- | --- |
| `config.toml` | Your name, links, menu, theme and languages |
| `about.toml` and `bio.md` | The home page and the text about you |
| `publications.bib` and `publications.toml` | Your papers, and how the list looks |
| `news.toml` | News on the home page |
| `cv.toml` and `cv.md` | The CV |
| `projects.toml`, `teaching.toml`, `awards.toml` | Pages with cards. `ising.html` is the simulation below the projects |
| `blog.toml` and the folder `blog/` | The blog |
| `collaborators.toml` | Homepages of your co-authors |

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
| `npm run builder` | Opens [PRISM Builder](PRISM-Builder) |
| `npm run dev` | Shows the website at http://127.0.0.1:3000/ and follows every change |
| `npm run check` | Lists mistakes with file, line, and what to do |
| `npm run build` | Checks the content and writes the finished website to `out/` |
| `npm start` | Shows the finished website, as visitors will see it |
| `npm run upgrade` | [Gets a new version](Updating-PRISM) of PRISM |
| `npm run migrate` | [Takes over](Move-from-PRISM-1) a PRISM 1 website |
| `node engine/cli.mjs pack` | Writes the finished website into one zip file, as PRISM Builder does |
| `node engine/cli.mjs open my-website.zip` | Takes the content out of such a zip file. What was in `content/`, `public/` and `custom/` before is kept in the folder `old-content/` |

Options stand behind two dashes: `npm run dev -- --port 4000` uses another port. `node engine/cli.mjs help` lists all commands and options.

`npm run check` tells apart three things. An **error** would lose content or break a page, so the website is not built until you correct it. A **warning** is most often a slip. A **hint** is worth a look and can be ignored.

## Work with an AI agent

Claude Code, Codex, Cursor and other agents find the file `AGENTS.md` in the main folder, which explains how your website is made. Start the agent in this folder and say what you want, for example:

- "Add my paper with the DOI 10.1000/182. The PDF is in my Downloads folder."
- "Add a page for my talks. The list is in this document."
- "Translate the pages that have no Chinese version yet."

Ask it to run `npm run check` afterwards, and look at the result with `npm run dev` before you publish.
