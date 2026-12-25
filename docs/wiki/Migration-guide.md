**English** · [中文](迁移指南)

PRISM 2 reads the content files of PRISM 1. Your papers, texts, pictures and links come along, and so do most changes that you made in the code, such as colours, the shape of your photo, or more links. Your old website is not touched, so you can try this at any time.

You have PRISM 1 if your copy has a folder `src/`.

**If your website is a fork:** do not use **Sync fork** on GitHub to get PRISM 2, and never select **Discard commits** there. That deletes your content.

## In the browser

1. Open your repository on GitHub and choose **Code > Download ZIP**.
2. Open [PRISM Builder](https://prism-builder.jialeliu.com) and select **Open its zip file**. Choose the zip file, which you do not have to unpack. If the Builder shows a website already, select **Open** at the top.
3. Read the list of what was taken over and what needs a look. Then look through your pages.
4. Select **Download website** and [put it online](Publishing#upload-a-finished-website), or select **Save a copy** to continue later.

If you have only the finished website and no longer the files that it was made from, this does not work, because PRISM 1 did not store them in the website.

## On your computer

1. Get PRISM 2: [download the zip file](https://github.com/xyjoey/PRISM/archive/refs/heads/main.zip) and unpack it, or clone the repository. Put it next to the folder of your old website.
2. If you also changed files on github.com, run `git pull` in your old folder first. Then open a terminal in the folder of PRISM 2, and run the two commands below. Instead of `../my-old-website`, write the path of your folder, or of the zip file from GitHub.

   ```bash
   npm ci
   npm run migrate -- ../my-old-website --out ../my-new-website
   ```

3. Go to the new folder and start the new website:

   ```bash
   cd ../my-new-website
   npm ci
   npm run dev
   ```

4. Read the file `MIGRATION.md` in this folder. It lists what was taken over, what you should look at, and what you have to do yourself, with file and line. Code that was not taken over, and components of your own, are kept in the folder `old-code/`. When you are done, delete both, and `MIGRATION_cn.md`, too.

## Put the new website online

The address stays the same if the new files go into your old repository.

**With a terminal.** The hidden folder `.git` connects a folder with its repository on GitHub. Copy it from your old folder into the new one. Nothing is deleted, and your old folder stays as it is. In the new folder, run:

```bash
cp -R ../my-old-website/.git .
```

In the Command Prompt of Windows, write this instead: `xcopy /E /H /I /Q ..\my-old-website\.git .git`

Then publish the new files. The old ones are still in the history of the repository.

```bash
git add -A
git commit -m "Move to PRISM 2"
git push
```

**Without a terminal.**

1. On GitHub, open **Settings** of the old repository and give it another name, such as `old-homepage`.
2. [Make a new copy of PRISM](Quick-start#edit-with-code-on-github) with the name that the old one had, but do not switch the website on yet.
3. The new copy holds the example website. Delete its folders `content`, `content_zh` and `public`: open the folder, then choose **Delete directory** in the menu with the three dots.
4. Choose **Add file > Upload files**, and drop the same folders of your new website there, and the folder `custom`, if there is one. GitHub takes 100 files at a time. If you used PRISM Builder, the folders are in the zip file that you get from **Save a copy**.
5. Switch the website on, as [Quick start](Quick-start#edit-with-code-on-github) describes.

What else to know:

- If GitHub built your website before, **Settings > Pages** can stay as it is. If you uploaded the folder `out/` yourself, continue that way with the new one.
- If your website is at Cloudflare, Netlify or Vercel, set the framework to **None** or **Other**, the build command to `npm run build`, and the output folder to `out`.

## What is different

| PRISM 1 | PRISM 2 |
| --- | --- |
| Colours and fonts in `src/app/globals.css` | [`[theme]`](Themes-and-CSS) in `content/config.toml`, or `content/custom.css` |
| `basePath` in `next.config.ts` | Not necessary. The website works in every folder |
| Changes in `src/components/` | Mostly [sections](Pages-and-sections) and [settings](All-fields), else [components of your own](Own-components) |
| Analytics in `src/app/layout.tsx` | [`[head]`](Menu-footer-and-wording#visitor-statistics) in `content/config.toml` |
| All languages at the same address | A [folder for each further language](Languages#addresses), such as `/zh/cv` |
| Updates by merging | [`npm run upgrade`](Updating-PRISM) |

The classic theme looks like PRISM 1. Small things differ, because texts are easier to read and pages load faster.

If something is missing in your new website, please tell us in the [discussions](https://github.com/xyjoey/PRISM/discussions).
