/** For agents that are asked to change a published website, where the pages are all they see at first. */
export const agentsFile = `# This website is made by PRISM

Do not edit the pages (\`*.html\`) or the files in \`prism/\`. PRISM makes them, and the next version of the website replaces them.

- The content is in \`prism/source.zip\`: TOML, Markdown and BibTeX files in \`content/\`, and translations in \`content_<locale>/\`. Anyone can download it, so nothing private belongs in there. Drafts are left out.
- Pictures, PDFs and other files of the owner lie next to the pages. In the project they are in \`public/\`: \`cv.pdf\` here is \`public/cv.pdf\` there.

## Change the website

1. Get PRISM: \`git clone https://github.com/xyjoey/PRISM\`, then \`npm ci\` in that folder. Node.js 22.18 or newer is required.
2. In the PRISM folder, run \`node engine/cli.mjs open <folder or zip of this website>\`. It takes the content out of the website and puts it into \`content/\` and \`public/\`.
3. Edit the content there. \`AGENTS.md\` in the PRISM folder explains how.
4. Run \`node engine/cli.mjs pack --update <folder or zip of this website>\`. It makes a zip with the files to upload, and a list of the old files to delete.

Without a computer that has Node.js, the owner can do all this in the browser: open the zip of this website at https://prism-builder.jialeliu.com.
`;
