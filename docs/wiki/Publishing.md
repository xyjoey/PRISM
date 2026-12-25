**English** · [中文](发布网站)

A PRISM website is a folder of files. Any service that can show files on the web can host it, and those on this page are free for a personal homepage.

| You have | Good choice |
| --- | --- |
| A copy of PRISM on GitHub | [GitHub Pages](#github-pages), which follows every change |
| The zip file from PRISM Builder | [Upload it](#upload-a-finished-website) to GitHub or Cloudflare |
| Web space at your university | [Copy the folder](#any-other-web-space) there |

What you publish is public. A website that you download from PRISM Builder also carries your content along, in the file `prism/source.zip`, so that the Builder can open it again. Comments in your files and hidden pages are in there, too. Drafts of posts are not, but the pictures and files that they use are part of the website, like everything in `public/`.

## GitHub Pages

For a repository that holds PRISM and your content. [Quick start](Quick-start#edit-with-code-on-github) shows how to get one.

1. Open **Settings > Pages** in your repository. Under **Build and deployment > Source**, choose **GitHub Actions**.
2. Open the **Actions** tab. In a fork, first switch the workflows on there.
3. Choose **Deploy to GitHub Pages** on the left, and select **Run workflow**.

After about two minutes the website is online. From then on, each change to the repository updates it. You find the address in **Settings > Pages**.

- A repository named `username.github.io` appears at `https://username.github.io`, and one named `homepage` at `https://username.github.io/homepage`. Both work without any setting in PRISM.
- The repository has to be public, unless you pay for GitHub.
- If something is wrong with your content, the old website stays online. The **Actions** tab shows a red cross, and a click on it leads to the file and the line.

## Upload a finished website

For the zip file that you get from **Download website** in PRISM Builder, or for the folder `out/` that `npm run build` makes.

### To GitHub

1. On GitHub, create a new repository named `username.github.io`, with your own user name, and leave it **Public**.
2. Unpack the zip file on your computer.
3. In the repository, choose **uploading an existing file**, or later **Add file > Upload files**. Open the unpacked folder, select everything in it, and drag it onto the page. Drag the contents and not the folder itself: `index.html` has to be at the top.
4. Wait until all files are listed, and select **Commit changes**.
5. Open **Settings > Pages**. Under **Source**, keep **Deploy from a branch**, choose `main` and `/ (root)`, and select **Save**.

After a few minutes the website is at `https://username.github.io`. GitHub takes 100 files at a time, and at most 25 MB for each file. If your website has more files, the Builder offers **Download in parts**. Upload the contents of each folder in that zip file, one after the other.

**To update it**, open the zip file of your website in PRISM Builder, change what you like, and select **Download changes**. The new zip file contains the files to upload and `HOW-TO-UPDATE.txt`, which also lists the files to delete. Then select **Download website** as well, and keep that zip file for the next time.

Without the Builder, upload the whole website the same way. The new files replace the old ones. Delete pages that you do not want any longer, and keep the file `CNAME` if there is one.

### To Cloudflare

1. Sign in at [dash.cloudflare.com](https://dash.cloudflare.com/) and open **Workers & Pages**.
2. Select **Create application**, then **Get started**, and choose **Drag and drop your files**.
3. Enter a name. The website will be at `https://name.pages.dev`.
4. Drop the zip file there, and select **Deploy site**.

**To update it**, open the project, select **Create a new deployment**, and drop the zip file of the whole website there.

## Cloudflare, Netlify and Vercel with Git

These services make the website from your repository on GitHub after each change, as GitHub Pages does. The repository can be private there. Connect it and enter:

| | Cloudflare Pages | Netlify | Vercel |
| --- | --- | --- | --- |
| Where | **Create application**, continue to **Pages**, then **Import an existing Git repository** | **Add new project**, then import it from GitHub | **Add New > Project** |
| Framework | None | None | Other |
| Build command | `npm run build` | `npm run build` | `npm run build` |
| Output folder | `out` | `out` | `out` |

Cloudflare recommends its newer product Workers for new projects. It needs one more file in your repository, `wrangler.jsonc`, with the name of your project in it:

```json
{
  "name": "my-homepage",
  "compatibility_date": "2026-01-01",
  "assets": { "directory": "./out", "not_found_handling": "404-page" }
}
```

Then connect the repository under **Workers & Pages > Create application > GitHub**, with `npm run build` as the build command and `npx wrangler deploy` as the deploy command.

## Any other web space

Many universities give you a folder for a homepage, often reached with a program such as FileZilla, or with a network drive.

1. Get the finished website: the unpacked zip file from PRISM Builder, or the folder `out/` after `npm run build`.
2. Copy everything in it into the folder for your homepage, often called `public_html` or `www`.

With a terminal, one line does it:

```bash
rsync -av --delete out/ ada@example.com:public_html/
```

`--delete` removes files at the other end that the website does not have. Leave it out if other things are in that folder.

**In a subfolder.** The website works at any address, also at `https://example.com/~ada/`, because its links are relative. Only the page that tells visitors that an address does not exist needs to know where it is. For it, write the whole address into **Site address** below **Site settings** in PRISM Builder, or below `[site]` in `content/config.toml`:

```toml content/config.toml [site]
url = "https://example.com/~ada"
```

## Your own domain

If you have a domain, such as `example.com`, set it up at the service where your website is:

- **GitHub Pages:** open **Settings > Pages**, write the domain into **Custom domain**, and select **Save**. Then sign in where you bought the domain, and add the records of the table below. When GitHub has found them, switch on **Enforce HTTPS**. That can take a day.
- **Cloudflare, Netlify, Vercel:** open the project and look for **Custom domains** or **Domains**. The page guides you through the steps.

| Domain | Record | Value for GitHub Pages |
| --- | --- | --- |
| `www.example.com` | `CNAME` | `username.github.io` |
| `example.com` | four times `A` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` |

You need no file `CNAME` in your copy of PRISM. If you upload finished websites to GitHub, it makes one in your repository, and you must keep it.

At the end, tell PRISM the new address, so that shared links, the RSS feed and search engines use it. In PRISM Builder, write it into **Site address** below **Site settings**, and download the website again. In the files, it stands below `[site]` in `content/config.toml`:

```toml content/config.toml [site]
url = "https://www.example.com"
```

## So that others find you

- Fill in the address and the description of your website: below **Site settings** in PRISM Builder, or as `url` and `description` below `[site]` in `content/config.toml`. PRISM then makes a `sitemap.xml` for search engines.
- Link to your website from your page at the university, Google Scholar, ORCID and GitHub.
- Google and Bing can take some weeks. With [Google Search Console](https://search.google.com/search-console) you can speed it up. The meta tag that it gives you goes to the [head of the pages](Menu-footer-and-wording#visitor-statistics).
