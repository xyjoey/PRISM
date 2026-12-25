<div align="center">
  <img src="./engine/builder/logo.svg" alt="PRISM logo" height="90"/>
</div>

# PRISM

**English** · [中文](README_cn.md) · [Demo](https://prism-demo.pages.dev) · [Documentation](https://github.com/xyjoey/PRISM/wiki) · [Changelog](CHANGELOG.md)

**If you like this project, please give it a star ⭐️**

PRISM makes an academic homepage from a few text files: who you are, your papers, your news, and any other page you like. You can fill in forms in your browser, edit the files yourself, or leave that to an AI agent. The name stands for **P**ortfolio & **R**esearch **I**nterface **S**ite **M**aker.

![The same homepage in the eight themes of PRISM, in light and dark](docs/wiki/images/themes.webp)

## ✨ Features

- **📚 Papers from BibTeX**, with search, filters, buttons for PDF, code and slides, badges, and links to co-authors
- **🧩 Pages made of sections**: text, papers, news, cards, timelines, photo galleries, maps and videos
- **✍️ An optional blog** with formulas, code, boxes, videos, tags, search and RSS. Posts and papers link to each other
- **🎨 Eight themes** in light and dark, with your own colours, fonts and CSS
- **🌍 Several languages** next to each other
- **🔍 A check** that names mistakes with file, line, and what to do
- **⚡️ Ordinary files as the result**, so it is free to host on GitHub Pages, Cloudflare or your university's web space

## 🚀 Quick start

**In your browser.** Open [PRISM Builder](https://prism-builder.jialeliu.com), fill in the forms, and download the finished website. You need no account and nothing to install.

**On GitHub.** Choose **Use this template > Create a new repository** at the top of this page. In your new repository, set **Settings > Pages > Source** to **GitHub Actions**. Then every change of a file in `content/` updates your website.

**On your computer.** With [Node.js](https://nodejs.org/en/download) 22.18 or newer:

```bash
git clone https://github.com/xyjoey/PRISM.git
cd PRISM
npm ci
npm run dev       # edit the files, and watch http://127.0.0.1:3000/
npm run builder   # or edit with PRISM Builder
```

👉 **[Quick start](https://github.com/xyjoey/PRISM/wiki/Quick-start)** in the Wiki explains each way step by step.

## 🛠️ Two ways to edit

Both change the same files, so you can go from one to the other at any time.

- **[With PRISM Builder](https://github.com/xyjoey/PRISM/wiki/Edit-with-PRISM-Builder)**, you fill in forms and see the website next to them, online or on your computer.
- **[With code](https://github.com/xyjoey/PRISM/wiki/Edit-with-code)**, you change the text files in `content/`: TOML for settings, Markdown for texts, BibTeX for papers. AI agents find what they need in [AGENTS.md](AGENTS.md).

## 📦 Migration guide

`npm run migrate -- <your old folder>` writes a new website with your content from PRISM 1 and most of your changes, and leaves the old one as it is. PRISM Builder does the same with the zip file of your repository. The [Migration guide](https://github.com/xyjoey/PRISM/wiki/Migration-guide) shows all steps.

If your website is a fork, do not select **Sync fork > Discard commits** on GitHub, because that deletes your content.

## 📖 Documentation

The [Wiki](https://github.com/xyjoey/PRISM/wiki) is written for people who do not program.

- [Papers](https://github.com/xyjoey/PRISM/wiki/Papers), [pages and sections](https://github.com/xyjoey/PRISM/wiki/Pages-and-sections), [blog](https://github.com/xyjoey/PRISM/wiki/Blog), [themes](https://github.com/xyjoey/PRISM/wiki/Themes-and-CSS), [languages](https://github.com/xyjoey/PRISM/wiki/Languages) and [all fields](https://github.com/xyjoey/PRISM/wiki/All-fields)
- [Publishing](https://github.com/xyjoey/PRISM/wiki/Publishing) on GitHub Pages, Cloudflare, Netlify, Vercel or your own web space
- [Questions and problems](https://github.com/xyjoey/PRISM/wiki/Questions-and-problems)

## 🤝 Help and thanks

Ask in the [discussions](https://github.com/xyjoey/PRISM/discussions), and report mistakes as [issues](https://github.com/xyjoey/PRISM/issues). Pull requests are welcome.

Thanks to everybody who reported problems and sent ideas, and to [@virgiling](https://github.com/virgiling) for the PDF and slides buttons, co-author links and paper status ([#16](https://github.com/xyjoey/PRISM/pull/16)).

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
