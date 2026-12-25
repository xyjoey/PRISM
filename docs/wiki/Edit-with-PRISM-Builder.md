**English** · [中文](用-PRISM-Builder-编辑)

PRISM Builder is the visual editor of PRISM. You fill in forms on the left and see your website on the right. It writes the same text files that you can also [edit with code](Edit-with-code), so you can change between the two at any time.

![PRISM Builder with the form of a paper on the left and the website on the right](images/builder.webp)

## Online or on your computer

| | Online | On your computer |
| --- | --- | --- |
| Open it | [prism-builder.jialeliu.com](https://prism-builder.jialeliu.com) | `npm run builder` in the folder of your website |
| You need | a browser | [Node.js](Quick-start#edit-with-code-on-your-computer) |
| Your content is | in this browser, until you download it | in the folders `content/` and `public/` |
| You publish | the zip file of the finished website | with git, or whatever you use for this folder |

Online, nothing is sent to a server except the DOI or arXiv number of a paper that you look up. Your work stays in this one browser and is lost when you delete its data, so select **Save a copy** now and then. This zip file holds everything, drafts included, and **Open** brings it back on any computer. If **Quick start** appears there, choose **Open its zip file** there.

On your computer, the Builder opens only with the address that `npm run builder` shows, because that address contains a key. Close it with Ctrl+C in the terminal.

**Open** puts another website in the place of yours, and asks first. Online, save a copy if you still need yours. On your computer, your files stay in the folder `old-content`.

## The first five minutes

1. **Quick start** asks in five steps for the languages, for you, your contact, your pages and papers, and the look. Only your name is required, and **Finish now** leaves out the rest. At the end, your website takes the place of the example. To look around first, choose **Look at the example first**.
2. **Next steps** shows what is still missing: a text about yourself, a paper, your links.
3. Click on anything in the preview to edit it. The buttons above the preview show your website as on a phone, and in light and dark.

Everything can be undone with the arrows at the top, or with Ctrl+Z (Command+Z on a Mac). In a dialog or a search field, these keys only change the text there. Changes are saved by themselves. The globe at the top right changes the language of PRISM Builder.

## Where to find things

| On the left | What you do there |
| --- | --- |
| **About you** | Name, photo and its size, e-mail, profiles, research interests |
| **Pages** | Everything on the menu. Select **+** for a new page, and drag pages into another order |
| **Look** | Theme, colours, fonts, light and dark, your own CSS |
| **Co-authors** | Homepages, so that names in your papers become links |
| **Pictures and files** | Upload pictures, PDFs and slides, and find those that nothing uses |
| **Languages** | Add a second language. Tabs above each form then lead from one language to the other |
| **Site settings** | Site title and address, footer, wording, badges, like button, one-page mode, and **Code for every page** for visitor statistics |
| **To check** | Mistakes in your content, in plain words. A click leads to the right place |

[Edit with code](Edit-with-code#where-things-are) names the file that belongs to each of them.

**A new page.** Select **+** next to **Pages** and choose what the page is for, such as Projects, Talks or Teaching. **Hide page** takes a page off the menu and keeps its content.

**Sections.** The home page and all other pages are made of sections, such as text, papers, cards or a timeline. Select **Add section**, and drag sections into the order that you like. If you delete one that other languages have, too, you can choose whether it goes there as well.

**Papers.** Paste a DOI, an arXiv number, a link or BibTeX below **Add a paper**, and select **Find**. You can paste several DOIs and arXiv numbers at once. **Import a BibTeX file** takes all your papers at once, for example from Zotero or Google Scholar. You choose which of them you want, and those that you have already are marked. In the form of a paper you can add buttons for the PDF, the slides or the code, upload files for them, and choose **Add your own** for a button that PRISM does not have. The star puts a paper on the home page. If more papers have a star than the home page shows, a line above the list says so and leads to the number. The citation key is below **Details**, and posts and links follow when you change it.

**Posts.** Add **Your own page: Blog**, then select **New post**.

- Pictures, videos and other files can be pasted or dropped into the text. Text from web pages, Word and Google Docs keeps its headings, lists, tables and formulas. **Insert** adds formulas, code, tables, boxes and videos.
- **More about this post** has the summary, picture, co-authors and related papers.
- A post is a draft until you select **Publish**. **Publish** and **Back to draft** change only the language that is open. Visitors read the original until its translation is published.
- While you translate, **Original** shows the original next to your text.

## When there is a lot to manage

- **Search.** Ctrl+K (Command+K on a Mac) finds pages, posts, papers, co-authors, files and settings. A large website also has a button for it at the top.
- **Many at once.** The lists of papers, posts, pages, files and co-authors can be searched, filtered and sorted as soon as they are long. Choose **Select** to change several entries in one go, for example to add tags and badges, publish posts or delete files.
- **New names.** When you change the address of a page or the name of a file, the links inside your website follow. **Tags and badges** renames tags, badges and keywords everywhere, and makes one out of two. It is on the left of a large website.

## Put the website online

Online, select **Download website**. The Builder then shows the steps for GitHub, Cloudflare and other web space, and [Publishing](Publishing#upload-a-finished-website) explains them in more detail. Keep the zip file: when you want to change something, open it again in the Builder, on this or any other computer. **Download changes** then gives you only the files that are new or different. The content is inside the zip file, in `prism/source.zip`, and so anyone can download it from your website. Drafts are left out, but not the pictures and files that they use.

On your computer, the files are in the folder already. Commit and push them, or run `npm run build` as described in [Edit with code](Edit-with-code#commands).

## Together with code or an AI agent

You can edit the same folder with other programs while the Builder is open. It takes over their changes, and what you are working on stays open. If you and another program change the same file at the same moment, it shows you both changes and asks which one you want to keep. If they are in different places of the file, you can keep both. **Quick start** asks before it replaces what another program has written, and keeps a copy in the folder `old-content`.
