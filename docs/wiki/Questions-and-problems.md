**English** · [中文](常见问题)

If your question is not here, ask in the [discussions](https://github.com/xyjoey/PRISM/discussions). Say what you did, what you expected, and what happened. For a mistake in PRISM, open an [issue](https://github.com/xyjoey/PRISM/issues).

## The website online

**It does not show my change.** Wait for two minutes and reload the page. On GitHub, look at the **Actions** tab: a yellow dot means that it is still working, and a red cross that there is a mistake in your content. Click on it, then on **Check the content and build the website**, to see the file and the line.

**GitHub says "404, there isn't a GitHub Pages site here".** Look at **Settings > Pages**. If GitHub makes the website from your copy of PRISM, **Source** has to be **GitHub Actions**. If you uploaded a finished website, it has to be **Deploy from a branch**, and `index.html` has to be at the top of the repository and not in a folder.

**There is no workflow in the Actions tab.** In a fork, GitHub switches workflows off until you allow them in that tab.

**I open `index.html` on my computer, and links or buttons do not work.** Browsers allow less to pages that are opened with a double click. Run `npm start` to see the finished website, or put it online.

**A picture or file is missing.** It has to be in `public/`, and its address starts with a slash and leaves out `public`: `public/files/cv.pdf` is `/files/cv.pdf`. Upper and lower case matter online, even if they do not on your computer.

## Papers

**A paper is missing.** Run `npm run check`. It names entries that cannot be read. Usual reasons are a missing comma at the end of a line, and a brace that is not closed.

**My name does not stand out.** The `name` below `[author]` in `content/config.toml` has to be the whole name as in the papers. Add other spellings to `aliases`, such as `aliases = ["A. Lovelace", "Lovelace, A. A."]`.

**I want another order.** Papers are sorted by year and `month`, with the newest first. With `order = "file"` at the top of `content/publications.toml`, they stand as in the `.bib` file.

**How do I show equal contribution and corresponding authors?** Write `#` and `*` behind the names. See [Papers](Papers#add-papers).

## Texts and pages

**The check complains about a line that looks right.** Look at the quotation marks. TOML needs straight ones, `"`, and text programs turn them into curly ones. Also look at the line above, where a quotation mark may be missing.

**A dollar sign turns my text into a formula.** Write `\$` in place of `$`.

**The Chinese pages still show the example person.** The Chinese texts are in `content_zh/`. Change them there, or [use only one language](Languages#only-one-language).

**Can the menu have a second level?** No. Give the [sections](Pages-and-sections#add-a-section) of a page an `id`, and link to them with a menu entry of `type = "link"`, such as `href = "/publications#posters"`.

**How do I count visitors, or show a map of them?** See [Visitor statistics](Menu-footer-and-wording#visitor-statistics).

**Can everybody see my drafts?** Their text is not on the website, but the pictures and files that they use are. If your repository on GitHub is public, people can find them there.

## On your computer

**`npm` is not found, or PRISM says that Node.js is too old.** Install the newest version from [nodejs.org](https://nodejs.org/en/download), and open a new terminal. `node --version` has to show 22.18 or higher.

**Windows says that running scripts is disabled on this system.** Use the **Command Prompt** instead of PowerShell.

**`npm ci` is very slow or stops.** In mainland China, a mirror helps: `npm ci --registry=https://registry.npmmirror.com`

**Another program already uses the port 3000.** Choose another number: `npm run dev -- --port 4000`

**I changed something in `engine/`.** An update replaces that folder. Look first whether [a setting](All-fields), [CSS](Themes-and-CSS#your-own-css) or [a component of your own](Own-components) does the same.

## About PRISM

**What does it cost?** Nothing. PRISM is free software under the [MIT licence](https://github.com/xyjoey/PRISM/blob/main/LICENSE). You may use and change it for any purpose, also for a research group or a company.

**Do I have to keep "Built with PRISM" at the bottom?** Yes, every website shows this small link, so that others can find PRISM. Your own text and links go next to it, see [Menu, footer and wording](Menu-footer-and-wording#the-bottom-of-the-page).

**How can I help?** Tell us what was hard to understand. Corrections of these pages, translations and code are welcome as pull requests. Please do not send your own homepage as a pull request to PRISM.
