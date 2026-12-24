// A small made-up website of PRISM 1.
import { parse } from 'smol-toml';
import { migrate, type Finding, type Migrated } from '../../engine/migrate/index.ts';

export const oldSite: Record<string, string> = {
  'package.json': '{ "name": "PRISM", "version": "1.3.3", "dependencies": { "next": "15", "react": "19" } }',
  'postcss.config.mjs': 'const config = {\n  plugins: ["@tailwindcss/postcss"],\n};\n\nexport default config;\n',
  'content/config.toml': `[site]
title = "Ada Lovelace"
description = "Mathematician"

[author]
name = "Ada Lovelace"  # my name
title = "Mathematician"
institution = "London"
avatar = "/ada.jpg"

[social]
email = "ada@example.org"

[features]
enable_likes = false
enable_one_page_mode = false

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
`,
  'content/about.toml': 'type = "about"\ntitle = "About"\n\n[[sections]]\nid = "about"\ntype = "markdown"\nsource = "bio.md"\ntitle = "About me"\n',
  'content/bio.md': 'I write programs for the Analytical Engine.\n',
  'content/publications.toml': 'type = "publication"\ntitle = "Papers"\nsource = "publications.bib"\n',
  'content/publications.bib': '@article{notes1843,\n  title = {Notes on the Engine},\n  author = {Ada Lovelace},\n  journal = {Scientific Memoirs},\n  year = {1843}\n}\n',
  'public/ada.jpg': 'a photo',
};

/** Adds text to the end of a file of the old site. */
export const adding = (file: string, text: string) => ({ [file]: `${oldSite[file]}\n${text}` });

export const move = (changes: Record<string, string | Uint8Array> = {}): Migrated => migrate({ ...oldSite, ...changes });

export const codes = ({ report }: Migrated) => report.findings.map(({ code }) => code);
export const find = ({ report }: Migrated, code: Finding['code']) => report.findings.find((finding) => finding.code === code);

/** The data of a TOML file as plain objects. */
export const read = (files: Record<string, string>, file: string) => JSON.parse(JSON.stringify(parse(files[file])));
export const config = (files: Record<string, string>) => read(files, 'content/config.toml');
