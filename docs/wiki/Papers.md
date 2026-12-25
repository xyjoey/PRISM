**English** · [中文](论文)

Your papers stand in one BibTeX file, `content/publications.bib`. PRISM makes the list with search and filters, the buttons, and the BibTeX that visitors can copy from it.

## Add papers

- **In PRISM Builder:** open the page with your papers, paste a DOI, an arXiv number or BibTeX, and select **Find**. **Import a BibTeX file** takes all your papers at once. Buttons and badges of a paper are in its form, and the settings of the list are on the same page. Homepages of co-authors are under **Co-authors**, and the text and colour of badges under **Site settings**.
- **In the file:** export your papers from Zotero, Mendeley, Google Scholar or DBLP as BibTeX, and copy them into `content/publications.bib`. For a single paper, the page of the journal or [doi2bib](https://www.doi2bib.org/) gives you the entry.

A paper looks like this:

![A paper with a picture, its authors, a badge and buttons for PDF, DOI, code and BibTeX](images/paper.webp)

```bibtex content/publications.bib
@inproceedings{lovelace2026engine,
  title       = {Programs for the Analytical Engine},
  author      = {Ada Lovelace#* and Charles Babbage# and Mary Somerville},
  booktitle   = {Conference on Computing},
  year        = {2026},
  month       = jun,
  doi         = {10.1000/182},
  pdf         = {engine.pdf},
  code        = {https://github.com/ada-lovelace/engine},
  badges      = {Best Paper},
  selected    = {true},
  preview     = {engine.png},
  description = {How to compute Bernoulli numbers with a machine.}
}
```

The BibTeX that visitors copy leaves out what is only for PRISM: `pdf`, `code`, `badges`, `selected`, `preview`, `description`, and the marks `#` and `*` behind the names. These fields say how a paper is shown:

| Field | What it does |
| --- | --- |
| `selected = {true}` | Shows the paper on the home page |
| `preview = {engine.png}` | Shows the picture `public/papers/engine.png` |
| `description = {…}` | Shows one or two sentences below the authors |
| `abstract = {…}` | Adds a button that opens the abstract |
| `keywords = {…, …}` | More words that the search finds, and that sections can choose papers by |
| `status = {under-review}` | Marks a paper that is not published yet: `accepted`, `under-review`, `submitted`, `in-preparation`, `draft`, or words of your own |
| `badges = {Best Paper, Oral}` | Adds [badges](#badges) |
| `venue_short = {NeurIPS}` | The short name of the venue, for lists with `short_venues = true` |

**Authors.** Join the names with `and`. Put `*` behind a corresponding author, who then has a †, and `#` behind authors who contributed equally, whose names are then underlined. `collaboration = {ATLAS}` names a large experiment behind the authors. Your own name stands out when it is the `name` below `[author]` in `content/config.toml`. If papers spell it in another way, add that spelling there: `aliases = ["A. Lovelace"]`.

**Formatting.** Titles can hold `\textit{}`, `\textbf{}`, `\textsc{}`, `\textsuperscript{}`, `\textsubscript{}`, accents such as `\"u`, and short formulas between dollar signs. `<i>`, `<sub>` and other HTML from publishers works, too. An empty line in an `abstract` starts a new paragraph.

**Mistakes.** If PRISM cannot read an entry, it leaves out only this one and shows all others. `npm run check` tells you which entry it is and what is wrong.

## Buttons

These fields become buttons. Write a web address, or the name of a file.

| Field | Button | A file name means |
| --- | --- | --- |
| `pdf` | PDF | `pdf = {engine.pdf}` is `public/pdf/engine.pdf` |
| `slides` | Slides | `slides = {talk.pdf}` is `public/slides/talk.pdf` |
| `video` | Video | `video = {talk.mp4}` is `public/video/talk.mp4` |
| `code` | Code | a web address is usual |
| `doi` | DOI | `doi = {10.1000/182}` is enough |
| `arxiv` | arXiv | `arxiv = {2501.01234}` is enough. `eprint` with `archivePrefix = {arXiv}` works, too |
| `url` | Paper | left out if another button leads to the same place |

For a file in another folder of `public/`, start with a slash: `pdf = {/files/engine.pdf}`.

**Your own buttons.** Define a button once, at the end of `content/publications.toml`. Every paper with a field of this name then has it.

```toml content/publications.toml
[[buttons]]
field = "poster"
label = "Poster"
icon = "image"

[[buttons]]
field = "dataset"
label = "Data"
icon = "database"

[[buttons]]
field = "url"
label = "Publisher"
```

A paper with these buttons, in `content/publications.bib`:

```bibtex content/publications.bib
@article{lovelace2025notes,
  title   = {Notes on the Analytical Engine},
  author  = {Ada Lovelace},
  journal = {Scientific Memoirs},
  year    = {2025},
  url     = {https://example.com/notes},
  poster  = {notes.pdf},
  dataset = {https://zenodo.org/records/123456}
}
```

Here, `poster = {notes.pdf}` opens `public/poster/notes.pdf`. The third block changes a button that PRISM has already. For [icons](Profile-and-links#icons) there are names, logos, emoji and pictures of your own.

## Badges

Write `badges = {Best Paper, Oral}` into a paper. A badge works without any further setting. To choose its text or colour, define it in `content/config.toml`. The example does this for three badges:

```toml content/config.toml
[[badges]]
name = "Best Paper"
label = "🏆 Best Paper"
color = "goldenrod"

[[badges]]
name = "Oral"
color = "#0a7d4f"
```

They work for the whole website, also on cards and posts.

## Co-authors

With a homepage in `content/collaborators.toml`, the name of a co-author becomes a link in all your papers.

```toml content/collaborators.toml
[[people]]
name = "Charles Babbage"
homepage = "https://en.wikipedia.org/wiki/Charles_Babbage"
aliases = ["C. Babbage"]
```

Upper and lower case, accents, and the order of first and last name make no difference. If two people have the same name, the first one in the file gets the link.

## How the list looks

All of these lines are optional. They stand in `content/publications.toml`, above the first line in square brackets. The example has some of them already.

```toml content/publications.toml [.]
order = "newest"
group_by = "year"
filters = ["search", "year", "type", "keywords"]
numbering = "down"
previews = "whole"
max_authors = 10
short_venues = true
```

| Setting | Values |
| --- | --- |
| `order` | `"newest"`, `"oldest"`, or `"file"` for the order in the `.bib` file |
| `group_by` | `"year"` or `"type"` puts headings between the papers |
| `filters` | What stands above the list. `[]` shows nothing |
| `numbering` | `"up"` counts 1, 2, 3, and `"down"` ends with 1 |
| `previews` | `"crop"`, `"square"`, `"whole"` or `"none"` |
| `max_authors` | Shortens longer lists of authors, 30 if left out. You are always shown, and a click opens the rest |
| `short_venues` | Shows `venue_short` in place of the full name |

The search finds everything that the list shows about a paper, and its abstract. Accents and special letters are optional: `soren` finds Søren.

A section on another page can show some of your papers, for example all theses. [Pages and sections](Pages-and-sections#add-a-section) explains how.

## A page for each paper

This line stands at the top of `content/publications.toml`, too. The example has it:

```toml content/publications.toml [.]
paper_pages = true
```

Titles in the list then lead to a page with the abstract, all buttons and the BibTeX. Its address ends with the citation key, such as `/publications/lovelace2026engine`. Google Scholar can find papers on these pages if they have an abstract. For the link to a PDF in `public/`, it also needs the address of your website, `url` below `[site]` in `content/config.toml`.

## Several lists

Each page of the type `publication` has its own `.bib` file, so patents or talks can have a list of their own. The page is the file `content/patents.toml`:

```toml content/patents.toml
type = "publication"
title = "Patents"
source = "patents.bib"
```

The patents are in `content/patents.bib`:

```bibtex content/patents.bib
@patent{lovelace2024machine,
  title  = {A Machine for Bernoulli Numbers},
  author = {Ada Lovelace},
  year   = {2024},
  number = {GB1234567}
}
```

The entry in the menu is in `content/config.toml`:

```toml content/config.toml
[[navigation]]
title = "Patents"
type = "page"
target = "patents"
href = "/patents"
```
