**English** · [中文](快速开始)

There are two ways to make and edit your website. Both change the same files, so you can start with one and go on with the other at any time.

| | [With PRISM Builder](#edit-with-prism-builder) | With code |
| --- | --- | --- |
| How you edit | You fill in forms and see the website next to them | You change text files, or an AI agent does it for you |
| Where | in your browser, or on your computer | [on GitHub](#edit-with-code-on-github), or [on your computer](#edit-with-code-on-your-computer) |
| You need | a browser, and Node.js if you use it on your computer | a GitHub account, or Node.js |
| Good if you | want to see the result at once | want a website that follows every change of a file by itself |

If you have a website made with PRISM 1, go to the [Migration guide](Migration-guide).

## Edit with PRISM Builder

1. Open [prism-builder.jialeliu.com](https://prism-builder.jialeliu.com). You do not have to sign in, and your content stays in your browser.
2. Follow the five steps of **Quick start**. Only your name is required, and you can change everything later.
3. Add your papers and texts. You see the pages on the right while you type.
4. Select **Download website**. You get a zip file with the finished website.
5. Put it online. [Publishing](Publishing#upload-a-finished-website) shows how to do that on GitHub Pages or Cloudflare.

Keep the zip file. You open it in PRISM Builder again when you want to change something. [Edit with PRISM Builder](Edit-with-PRISM-Builder) has more about this.

## Edit with code on GitHub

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

[Edit with code](Edit-with-code) goes on from here: the files, the most common changes, and the [texts of the example](Edit-with-code#replace-the-example-content) that you replace with yours.

## Edit with code on your computer

1. Install Node.js 22.18 or newer from [nodejs.org](https://nodejs.org/en/download).
2. Get PRISM: make a copy [on GitHub](#edit-with-code-on-github) and clone it, or download the [zip file](https://github.com/xyjoey/PRISM/archive/refs/heads/main.zip) and unpack it.
3. Open a terminal in this folder and install the parts that PRISM needs. This is necessary only once:

   ```bash
   npm ci
   ```

4. Start the website:

   ```bash
   npm run dev
   ```

5. Open http://127.0.0.1:3000/ in your browser, and change the files in `content/` with a program of your choice. The page follows as soon as you save.

PRISM Builder works in this folder, too, and changes the same files:

```bash
npm run builder
```

[Publishing](Publishing) shows how to put the website online.
