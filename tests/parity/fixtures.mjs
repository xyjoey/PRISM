// The sites to compare. Each one starts from the content of 1.3.4 and changes a few files.
//
// Two things are left out because the engine does them right:
// - Links to .txt files, which 1.3.4 answers with its 404 page.
// - Pictures with an address that does not start at the root of the site. After a click in the menu, 1.3.4 looks for them
//   next to the previous page in Firefox and Safari.
import fs from 'node:fs';
import path from 'node:path';

/** Reads and writes the files of one site. */
class Site {
  constructor(folder) {
    this.folder = folder;
  }

  read(file) {
    return fs.readFileSync(path.join(this.folder, file), 'utf8');
  }

  write(file, text) {
    fs.mkdirSync(path.dirname(path.join(this.folder, file)), { recursive: true });
    fs.writeFileSync(path.join(this.folder, file), text);
  }

  remove(...files) {
    files.forEach((file) => fs.rmSync(path.join(this.folder, file), { recursive: true }));
  }

  replace(file, ...pairs) {
    let text = this.read(file);
    for (const [from, to] of pairs) {
      if (!text.includes(from)) throw new Error(`"${from}" is not in ${file}`);
      text = text.replace(from, () => to);
    }
    this.write(file, text);
  }
}

const onePage = ['enable_one_page_mode = false', 'enable_one_page_mode = true'];

const fixtures = {
  default: {},

  subfolder: {
    base: '/my-repo/',
    make(site) {
      // Before 1.3.4, people had to write the folder into the address of their picture
      site.replace('content/config.toml', ['avatar = "/bio.jpg"', 'avatar = "/my-repo/bio.jpg"']);
      site.replace('content/bio.md', ['[Prof. Advisor One](https://example.com)', '[Prof. Advisor One](/papers/example.png)']);
    },
  },

  chinese: {
    make(site) {
      site.replace('content/config.toml', ['default_locale = "en"', 'default_locale = "zh"'], ['fixed_locale = "en"', 'fixed_locale = "zh"']);
    },
  },

  'one-page': {
    make: (site) => site.replace('content/config.toml', onePage),
  },

  'one-page-subfolder': {
    base: '/my-repo/',
    make: (site) => site.replace('content/config.toml', onePage),
  },

  'one-language': {
    make(site) {
      const config = site.read('content/config.toml');
      const [start, end] = [config.indexOf('[i18n]'), config.indexOf('[[navigation]]')];
      site.write('content/config.toml', config.slice(0, start) + config.slice(end));
      site.remove('content_zh');
    },
  },

  // Contact details were in [author], and there was neither one-page mode nor a choice of languages
  'version-1.0': {
    make(site) {
      const config = site.read('content/config.toml');
      const [social, scholar, features, i18n, navigation] = ['[social]', 'google_scholar', '[features]', '[i18n]', '[[navigation]]'].map((text) =>
        config.indexOf(text),
      );
      const contact = config.slice(config.indexOf('email', social), scholar);
      site.write(
        'content/config.toml',
        [
          `${config.slice(0, social).trimEnd()}\n${contact}`,
          `[social]\n${config.slice(scholar, features)}`,
          '[features]\nenable_likes = true\n\n',
          config.slice(navigation),
        ].join(''),
      );
      if (i18n < features) throw new Error('config.toml has a new layout');
      site.remove('content_zh');
    },
  },

  // As little as possible
  bare: {
    make(site) {
      site.remove('content', 'content_zh', 'public');
      const page = (target) => `\n[[navigation]]\ntitle = "${target}"\ntype = "page"\ntarget = "${target}"\nhref = "/${target}"\n`;
      site.write(
        'content/config.toml',
        `[site]\ntitle = "Bare"\n\n[author]\nname = "Ada"\n\n[social]\n\n[features]\n${['text', 'cards', 'papers'].map(page).join('')}`,
      );
      site.write('content/about.toml', 'type = "about"\n');
      site.write('content/text.toml', 'type = "text"\nsource = "text.md"\n');
      site.write('content/text.md', 'Text\n');
      site.write('content/cards.toml', 'type = "card"\ntitle = ""\nitems = []\n');
      site.write('content/papers.toml', 'type = "publication"\ntitle = "Papers"\nsource = "papers.bib"\n');
      site.write('content/papers.bib', '@article{one, title = {One}, author = {Ada}, year = {2020}}\n');
    },
  },

  edge: { make: makeEdgeCases },
};

const long = 'Pneumonoultramicroscopicsilicovolcanoconiosis'.repeat(4);

function makeEdgeCases(site) {
  site.write(
    'content/config.toml',
    `
[site]
title = "A < B > C & \\"D\\" 'E'"
description = "Less < more > & \\"quotes\\" 'single' </title><b>bold</b>"
favicon = "/favicon.svg"

[author]
name = "Ada <O'Neil> & \\"Co\\""
title = "${long}"
institution = "R&D"
avatar = "/no-such-picture.jpg"

[social]
location = "Somewhere"
github = "https://github.com/?a=1&b=<2>"

[features]

[i18n]
enabled = true
locales = ["en", "zh"]
persist = false

[[navigation]]
title = "About & <More>"
type = "page"
target = "about"
href = "/"

[[navigation]]
title = "Papers"
type = "page"
target = "publications"
href = "/publications"

[[navigation]]
title = "No papers"
type = "page"
target = "empty"
href = "/empty"

[[navigation]]
title = "Notes"
type = "page"
target = "notes"
href = "/notes/"

[[navigation]]
title = "Cards"
type = "page"
target = "cards"
href = "/cards"

[[navigation]]
title = "File"
type = "link"
target = "file"
href = "/papers/example.png"

[[navigation]]
title = "Folder"
type = "link"
target = "folder"
href = "/static"

[[navigation]]
title = "No file"
type = "page"
target = "missing"
href = "/missing"

[[navigation]]
title = "Broken"
type = "page"
target = "broken"
href = "/broken"

[[navigation]]
title = "Other type"
type = "page"
target = "other"
href = "/other"

[[navigation]]
title = "Elsewhere"
type = "link"
target = "elsewhere"
href = "https://example.com/a?b=c&d=e"
`,
  );

  site.write('content_zh/config.toml', '[site]\ntitle = "甲 < 乙 & 丙"\n\n[author]\nname = "艾达"\n');

  site.write(
    'content/about.toml',
    `
type = "about"

[[sections]]
id = "bio"
type = "markdown"
source = "bio.md"

[[sections]]
id = "papers"
type = "publications"

[[sections]]
id = "news"
type = "list"
source = "no-such-news.toml"

[[sections]]
id = "unknown"
type = "gallery"
`,
  );
  site.write('content/publications.toml', 'type = "publication"\ntitle = "Papers < & >"\nsource = "publications.bib"\n');
  site.write('content/empty.toml', 'type = "publication"\ntitle = "None yet"\nsource = "no-such-file.bib"\n');
  site.write('content/other.toml', 'type = "gallery"\ntitle = "Pictures"\ndescription = "A type that PRISM does not have"\n');
  site.write('content/broken.toml', 'type = "text"\ntitle = "Never closed\nsource = "notes.md"\n');
  site.write('content/notes.toml', `type = "text"\ntitle = "${long}"\ndescription = "A \\"quoted\\" <text>"\nsource = "./notes.md"\n`);
  site.write(
    'content/cards.toml',
    `
type = "card"
title = "Cards"
description = "**Bold** and [a link](/publications/)"

[[items]]
title = "Only a title"

[[items]]
title = "<b>${long}</b>"
subtitle = "A & B"
date = "May 2024 to the end of the longest year"
content = """
Text with \`code\` and a list:

- one
  1. two
  2. three

> Quote
"""
tags = ["<tag>", "a&b", "${long}"]

[[items]]
title = ""
content = "No title"
tags = []
`,
  );
  site.write('public/static/index.html', '<!DOCTYPE html><title>Static</title><nav></nav><p>A page of its own</p>\n');

  site.write('content/bio.md', `Short.\n\n${long}\n\n# One\n\n## Two\n\n### Three\n\n#### Four\n`);
  site.write(
    'content/notes.md',
    `
<h2 onclick="alert(1)">Raw HTML</h2>

Text with <b>raw</b> HTML, <script>alert(1)</script>, a &copy; sign and &lt;b&gt;.

| A | B |
|---|---|
| 1 | 2 |

![Picture](/papers/example.png "Title") ![Not there](/notes/missing.png)

1. One
   - Nested
     - Deeper

       A paragraph in a list
   - Again
2. Two

* [ ] open
* [x] done

**粗体**中文 *斜体*。 ~~gone~~ https://example.com <https://example.com/?a=1&b=2>

[Hash](#two) [Page](/publications/) [Page without slash](../cards) [Mail](mailto:a@example.com) [Script](javascript:alert(1)) [Reference][ref] [^1]

[ref]: https://example.com/reference "Reference"
[^1]: Footnote

# One
## Two
### Three
#### Four

---

\`\`\`js
const a = '<b>' && "${long}";
\`\`\`

    indented code

Line one  
line two\\
line three

> Quote
>
> > In a quote
`,
  );

  site.write(
    'content/publications.bib',
    String.raw`
% A comment line
@article{accents,
  title = {{\"U}ber {Gr\"o\ss e} and na\"{\i}ve {{BERT}} models: \emph{A} \textbf{study} of H\textsubscript{2}O, x\textsuperscript{2}, \textsc{Caps} \& 5\% <i>more</i>},
  author = {M{\"u}ller, J{\"o}rg and O'Neil, Ada <O'Neil> and Garc{\'\i}a* and {The Big Team}# and Ada*#},
  journal = "Journal of <b>Things</b> \& Others",
  year = 2023,
  month = "3",
  doi = {10.1000/a<b>&c"d},
  abstract = {Less < more > \& "quotes" 'single' $x^2$ ~ \cite{other} --- end.},
  code = {https://example.com/?a=1&b=2},
  selected = {yes},
  preview = {missing picture.png}
}

@InProceedings{no-year,
  title = "Concatenated " # "title",
  author = {Someone, S. and others},
  month = dec,
  booktitle = {Conference {on {Nested} Braces}}
}

@misc{same-year-a, title = {${long}}, author = {A and B and C}, year = {2023}, month = {December}, note = {A note}}

@phdthesis{thesis, author = {Ada}, year = {2020}, keywords = {a, b}}

@online{unknown-type,
  title = {},
  year = {in press},
  preview = {example.png}
}

@book{book, title = {中文《书名》}, author = {张三 and 艾达}, year = {2024}, publisher = {出版社}, url = {https://example.com/}}
`,
  );
}

/** Writes the site into a folder and returns what the comparison needs to know about it. */
export function makeFixture(name, source, folder) {
  const { base = '/', make } = fixtures[name];

  fs.rmSync(folder, { recursive: true, force: true });
  for (const part of ['content', 'content_zh', 'public']) {
    fs.cpSync(path.join(source, part), path.join(folder, part), { recursive: true });
  }
  make?.(new Site(folder));

  return { name, folder, base };
}

export const fixtureNames = Object.keys(fixtures);
