export type Files = Record<string, string>;

/** A small site in two languages that uses every kind of page, section and field, without a single mistake. */
export const files: Files = {
  'content/config.toml': `[site]
title = "Ada Lovelace"
description = "Mathematician"
url = "https://ada.example.org"
favicon = "/icon.svg"
last_updated = "November 18, 2025"

[author]
name = "Ada Lovelace"
title = "Researcher"
institution = "Analytical Society"
avatar = "/ada.jpg"

[social]
email = "ada@example.org"
location = "London"
location_url = "https://maps.example.org/london"
location_details = ["12 St James's Square", "London"]
google_scholar = "https://scholar.google.com/citations?user=ada"
orcid = "https://orcid.org/0000-0000-0000-0001"
github = "https://github.com/ada-lovelace"
linkedin = "https://www.linkedin.com/in/ada-lovelace"

[features]
enable_likes = true
enable_one_page_mode = false

[i18n]
enabled = true
locales = ["en", "zh"]
default_locale = "en"
mode = "auto"
fixed_locale = "en"
persist = true
switcher = true

[i18n.labels]
en = "English"
zh = "中文"

[[navigation]]
title = "About"
type = "page"
target = "about"
href = "/"

[[navigation]]
title = "Papers"
type = "page"
target = "publications"
href = "/publications"

[[navigation]]
title = "Awards"
type = "page"
target = "awards"
href = "/awards/"

[[navigation]]
title = "CV"
type = "page"
target = "cv"
href = "/cv"

[[navigation]]
title = "Slides"
type = "link"
target = "slides"
href = "/slides.pdf"

[theme]
name = "paper"
accent = "#1e5aa8"
background = "rgb(255 255 250)"
text = "#111"
font = "palatino"
radius = "small"
width = "wide"
density = "compact"
mode = "light"
switcher = false
css = "my.css"

[theme.dark]
accent = "gold"
background = "black"
text = "white"
`,
  'content/about.toml': `type = "about"
title = "About"

[profile]
research_interests = ["Analytical engines", "Music"]

[[sections]]
id = "about"
type = "markdown"
source = "bio.md"
title = "About"

[[sections]]
id = "papers"
type = "publications"
title = "Selected papers"
filter = "selected"
limit = 5

[[sections]]
id = "news"
type = "list"
title = "News"
source = "news.toml"
`,
  'content/my.css': '.font-serif { font-weight: 600; }\n',
  'content/bio.md': `I write programs for the **Analytical Engine**.

See my [papers](/publications), my [slides](/slides.pdf) and ![me](/ada.jpg).
`,
  'content/news.toml': `[[news]]
date = "2025-11"
content = "The engine runs."

[[news]]
date = 2024
content = "The engine is built."
`,
  'content/publications.toml': `type = "publication"
title = "Papers"
description = "All my papers."
source = "publications.bib"
`,
  'content/publications.bib': `@article{ada1843notes,
  title = {Notes on the \\textit{Analytical Engine}},
  author = {Lovelace, Ada* and Menabrea, Luigi},
  journal = {Scientific Memoirs},
  volume = {3},
  number = {1},
  pages = {666--731},
  year = {1843},
  month = sep,
  doi = {10.1000/182},
  url = {https://example.org/notes},
  code = {https://github.com/ada-lovelace/engine},
  abstract = {A program for Bernoulli numbers.},
  description = {The first program.},
  keywords = {engines, programs},
  selected = {true},
  preview = {engine.png}
}

@inproceedings{ada1844music,
  title = {Music by Machine},
  author = {Ada Lovelace},
  booktitle = {Proceedings of the Royal Society},
  note = {Invited},
  year = 1844,
}
`,
  'content/awards.toml': `type = "card"
title = "Awards"
description = "Prizes, with [details](https://example.org)."

[[items]]
title = "First Programmer"
subtitle = "Computing Society"
date = "1980"
content = "For the [notes](/publications)."
tags = ["History", "Programs"]
`,
  'content/cv.toml': `type = "text"
title = "CV"
description = "Curriculum vitae"
source = "cv.md"
`,
  'content/cv.md': `# Education

Taught at home.
`,
  'content_zh/config.toml': `[site]
title = "阿达"

[author]
name = "阿达·洛芙莱斯"

[[navigation]]
title = "论文"
type = "page"
target = "publications"
href = "/publications"
`,
  'content_zh/bio.md': '我为分析机编写程序。\n',
};

export const publicFiles: Record<string, number> = {
  'ada.jpg': 1000,
  'icon.svg': 1000,
  'slides.pdf': 1000,
  'papers/engine.png': 1000,
};

/** The files with one piece of text replaced. */
export function edit(file: string, from: string, to: string): Files {
  if (!files[file].includes(from)) throw new Error(`${file} does not contain ${from}`);
  return { ...files, [file]: files[file].replace(from, () => to) };
}

export const withFile = (file: string, text: string): Files => ({ ...files, [file]: text });

export function without(...names: string[]): Files {
  return Object.fromEntries(Object.entries(files).filter(([file]) => !names.includes(file)));
}
