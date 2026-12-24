**English** · [中文](更新PRISM)

An update brings new functions and corrections. It replaces PRISM and leaves your content alone. If your website works and you miss nothing, you do not have to update.

This page is for PRISM 2. If your copy has a folder `src/`, see [Move from PRISM 1](Move-from-PRISM-1).

## If you use the online PRISM Builder

There is nothing to do. The online Builder always is the newest version. Open your zip file in it, select **Download website**, and upload the result as usual.

## If you have a copy of PRISM

On your computer, open a terminal in the folder of your website. This shows whether there is a new version, and changes nothing:

```bash
npm run upgrade -- --check
```

This installs it:

```bash
npm run upgrade
```

- **Replaced:** the folder `engine/`, this manual in `docs/wiki/`, the list of packages, and a few files around it, such as `AGENTS.md`.
- **Left alone:** `content/`, `content_zh/` and other translations, `public/`, `custom/` and your `README.md`.

At the end, the command checks your content and shows what is new. Run `npm run dev`, look at your website, then commit and push the changes.

The new version first has to build your website in a separate folder. If that does not work, nothing is changed, and you see why. If your folder is under git, commit your own changes first. If it is not, the command writes a zip file with everything as it was, such as `before-upgrade-2.0.0.zip`.

## If you changed PRISM itself

The command never throws your changes away. Files that you changed in `engine/` and `docs/wiki/` are replaced, and yours are kept in the folder `my-changes/`. Other files that you changed, such as a workflow or `AGENTS.md`, stay as they are. A list at the end names all of them.

Look at each and ask whether you still need the change. Often there is a setting for it: see [All fields](All-fields), [your own CSS](Themes-and-CSS#your-own-css) and [own components](Own-components). What you write there survives every update.

## Choose a version

```bash
npm run upgrade -- --to 2.1.0
```

All versions and what is new in them are in the [changelog](https://github.com/xyjoey/PRISM/blob/main/CHANGELOG.md). In a version such as 2.1.0, the first number changes only if something in your content has to change, too.

Do not use **Sync fork > Discard commits** on GitHub for an update, because that deletes your content.
