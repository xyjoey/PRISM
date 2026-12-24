**English** · [中文](快速开始)

There are three ways to a website of your own. They all use the same files, so you can change to another way at any time.

| Way | You need | Good if you |
| --- | --- | --- |
| [1. PRISM Builder in the browser](#1-prism-builder-in-the-browser) | a browser | want to fill in forms and see the result at once |
| [2. A copy on GitHub](#2-a-copy-on-github) | a GitHub account | want a website that follows every change by itself |
| [3. On your computer](#3-on-your-computer) | Node.js | edit a lot, or work with an AI agent |

## 1. PRISM Builder in the browser

1. Open [prism-builder.jialeliu.com](https://prism-builder.jialeliu.com). You do not have to sign in, and your content stays in your browser.
2. Follow the five steps of **Quick start**. Only your name is required, and you can change everything later.
3. Add your papers and texts. You see the pages on the right while you type.
4. Select **Download website**. You get a zip file with the finished website.
5. Put it online. [Publishing](Publishing#upload-a-finished-website) shows how to do that on GitHub Pages or Cloudflare.

Keep the zip file. You open it in the Builder again when you want to change something. More about this is in [PRISM Builder](PRISM-Builder).

## 2. A copy on GitHub

You edit the files on github.com, and GitHub makes the website again after each change.

**Make the copy**

1. Sign in on GitHub and open [github.com/xyjoey/PRISM](https://github.com/xyjoey/PRISM).
2. Choose **Use this template > Create a new repository**.
3. Choose the name. With `username.github.io`, where `username` is your name on GitHub, the website will be at `https://username.github.io`. With any other name, such as `homepage`, it will be at `https://username.github.io/homepage`.
4. Leave it **Public**, and select **Create repository**. (GitHub Pages works with private repositories only if you pay for GitHub.)

A fork works as well. After forking, open the **Actions** tab once and switch the workflows on.

**Switch the website on**

1. In your repository, open **Settings > Pages**.
2. Under **Build and deployment > Source**, choose **GitHub Actions**.
3. Open the **Actions** tab, choose **Deploy to GitHub Pages** on the left, and select **Run workflow**.
4. After about two minutes there is a green tick, and the website is online.

**Make your first change**

The example website is in English and Chinese: the English files are in `content/`, and the Chinese ones have the same names in `content_zh/`.

1. Go back to the **Code** tab and open the file `content/config.toml`.
2. Select the pencil at the top right.
3. Change the texts between the quotation marks:
   - below `[site]`, the `title` and `description` of the website. The title stands at the top of every page, and search results show both.
   - below `[author]`, your `name`, `title` (your position) and `institution`.
4. Select **Commit changes**. The website follows by itself after about two minutes.
5. Change the same lines in `content_zh/config.toml`, or use [only one language](Languages#only-one-language). Otherwise the Chinese pages still show the example person.

To add a photo, open the folder `public`, choose **Add file > Upload files**, and drop a picture there, such as `me.jpg`. Then change the line `avatar` below `[author]` in `content/config.toml` to `avatar = "/me.jpg"`.

If there is a mistake in a file, GitHub shows a red cross and sends you an e-mail, and the old website stays online. The message names the file, the line, and what to do.

## 3. On your computer

1. Install Node.js 22.18 or newer from [nodejs.org](https://nodejs.org/en/download).
2. Get PRISM: make a copy on GitHub as in the second way and clone it, or download the [zip file](https://github.com/xyjoey/PRISM/archive/refs/heads/main.zip) and unpack it.
3. Open a terminal in this folder and install the parts that PRISM needs. This is necessary only once:

   ```bash
   npm ci
   ```

4. Start one of the two:

   ```bash
   npm run builder
   ```

   opens PRISM Builder. It changes the files in this folder.

   ```bash
   npm run dev
   ```

   shows the website at http://127.0.0.1:3000/ while you edit the files with a program of your choice.

[Files and commands](Files-and-commands) explains the files, and [Publishing](Publishing) how to put the website online.

## Replace the example content

PRISM comes with the homepage of an example person. PRISM Builder removes the examples when you start. If you edit the files yourself, change these:

- `content/config.toml`: title and description of the website, your name, your links and the menu
- `content/about.toml`, `content/bio.md` and `content/news.toml` for the home page
- `content/publications.bib` and `content/collaborators.toml` for your papers
- `content/projects.toml` with the simulation in `content/ising.html`, `content/teaching.toml` and `content/awards.toml`
- `content/cv.toml` and `content/cv.md` for the CV, and the file `public/cv.pdf`
- the posts in `content/blog/`
- the photo `public/bio.jpg`, and the files of the example in the other folders of `public/`: `papers/`, `pdf/`, `slides/`, `poster/`, `gallery/` and `blog/`. Everything in `public/` goes online, so delete what you do not use.
- the same files in `content_zh/`, if you want Chinese pages

To remove a page that you do not need, delete its block `[[navigation]]` in `content/config.toml` and in `content_zh/config.toml`. Then delete its files, such as `teaching.toml` in both folders.

`npm run check` shows links that lead to a page that is gone. It also names many files that still have a text of the example in them, with one such text for each. Run it again until it finds no more. It does not know every example, so go through the list above as well.
