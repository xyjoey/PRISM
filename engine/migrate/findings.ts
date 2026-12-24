// What the owner is told about the move to PRISM 2.
export type Locale = 'en' | 'zh';
/** Taken over as it was, taken over by a rule that can be wrong, or left for the owner */
export type Kind = 'done' | 'look' | 'todo';

const texts = {
  // Look
  'colors': { kind: 'done', en: 'Your colours are settings now: {values}.', zh: '颜色已改成设置：{values}。' },
  'more-colors': { kind: 'done', en: 'More colours ({count}) are in content/custom.css.', zh: '另外 {count} 个颜色写进了 content/custom.css。' },
  'font': { kind: 'done', en: 'Your font is the setting font = "{font}" now.', zh: '字体已改成设置 font = "{font}"。' },
  'font-css': { kind: 'look', en: 'Your fonts ({fonts}) are set in content/custom.css.', zh: '字体（{fonts}）写进了 content/custom.css。' },
  'css': { kind: 'look', en: 'Your style for “{rule}” is in content/custom.css.', zh: '“{rule}”的样式写进了 content/custom.css。' },
  'css-classes': { kind: 'todo', en: 'Style rules for your own components were left out ({count}): {rules}.', zh: '{count} 条样式只属于你自己写的组件，没有带过来：{rules}。' },
  'avatar-shape': { kind: 'done', en: 'The shape of your photo is the setting avatar_shape = "{shape}" now.', zh: '头像形状已改成设置 avatar_shape = "{shape}"。' },
  'avatar-position': { kind: 'done', en: 'The visible part of your photo is the setting avatar_position = "{position}" now.', zh: '头像的裁剪位置已改成设置 avatar_position = "{position}"。' },
  'avatar-size': { kind: 'look', en: 'Your photo had another size. PRISM 2 uses its own.', zh: '你改过头像大小，PRISM 2 用的是自己的大小。' },
  'mode': { kind: 'done', en: 'The website starts {mode}: mode = "{mode}" in [theme].', zh: '默认外观已改成设置：[theme] 里的 mode = "{mode}"。' },
  'no-switcher': { kind: 'done', en: 'There is still no button for light and dark: switcher = false in [theme].', zh: '仍然没有深浅色按钮：[theme] 里的 switcher = false。' },
  'no-language-switcher': { kind: 'done', en: 'There is still no button for languages: switcher = false in [i18n].', zh: '仍然没有语言按钮：[i18n] 里的 switcher = false。' },

  // Head
  'head': { kind: 'done', en: 'Your code for {name} is in [head] of content/config.toml.', zh: '{name} 的代码在 content/config.toml 的 [head] 里。' },
  'verification': { kind: 'done', en: 'The code with which Google knows your website is in [head] of content/config.toml.', zh: 'Google 站点验证码在 content/config.toml 的 [head] 里。' },
  'head-code': { kind: 'todo', en: 'This <{tag}> is put together by code. Copy it to html in [head] of content/config.toml as it should be in the page.', zh: '这段 <{tag}> 是代码拼出来的。请把最终的写法放进 content/config.toml 的 [head] html。' },
  'json-ld': { kind: 'done', en: 'PRISM 2 writes the details for search engines by itself, so your own were left out.', zh: 'PRISM 2 会自动生成给搜索引擎的信息，所以没有带上你写的那份。' },
  'vercel': { kind: 'todo', en: 'Statistics from Vercel came with a package. If you stay with Vercel, put its code for plain HTML into [head] of content/config.toml.', zh: 'Vercel 的访问统计原来靠一个包。如果继续用 Vercel，请把它的 HTML 版代码放进 content/config.toml 的 [head]。' },
  'site-address': { kind: 'done', en: 'The address of your website is the setting url = "{address}" now.', zh: '网站地址已改成设置 url = "{address}"。' },
  'base-path': { kind: 'done', en: 'The folder {base} needs no setting any more. PRISM 2 works in any folder.', zh: '不用再设置子目录 {base}，PRISM 2 放在哪个目录都能用。' },
  'base-links': { kind: 'done', en: 'Links ({count}) no longer start with {base}, because PRISM 2 adds the folder itself.', zh: '{count} 个链接去掉了开头的 {base}，PRISM 2 会自己加上。' },

  // Words
  'words': { kind: 'done', en: 'Your words of the interface ({count}) are in [text] of config.toml: {words}.', zh: '{count} 处界面文字写进了 config.toml 的 [text]：{words}。' },
  'footer-text': { kind: 'look', en: 'The text at the bottom of the pages is in [footer] of content/config.toml: “{text}”.', zh: '页脚文字在 content/config.toml 的 [footer] 里：“{text}”。' },
  'date-of-template': { kind: 'done', en: 'The date at the bottom of the pages was still the one of the PRISM example. Now it is always the day on which your website was made.', zh: '页脚的日期还是 PRISM 示例里的那一天，现在会自动显示生成网站的日期。' },
  'footer-date': { kind: 'done', en: 'The date that you removed at the bottom of the pages stays away: show_date = false.', zh: '你在页脚去掉的更新日期仍然不显示：show_date = false。' },
  'footer-prism': { kind: 'look', en: 'You had removed “Built with PRISM” at the bottom of the pages. PRISM 2 always shows this line.', zh: '你在页脚去掉了“由 PRISM 构建”。PRISM 2 的页脚固定显示这一行。' },

  // Settings
  'contacts': { kind: 'done', en: '{names} moved from [author] to [social].', zh: '{names} 从 [author] 移到了 [social]。' },
  'other-names': { kind: 'look', en: '{field} is part of aliases now, so that this name is highlighted in papers: {names}. If your code showed it under your name, write it into title, which can have several lines.', zh: '{field} 并入了 aliases，论文里的这个名字也会突出显示：{names}。如果以前显示在姓名下面，可以写进 title，它支持多行。' },
  'social-link': { kind: 'look', en: '{field} is a picture, so it became a link in [[links]].', zh: '{field} 是一张图片，已改成 [[links]] 里的链接。' },
  'social-name': { kind: 'done', en: '{field} is called {name} now.', zh: '{field} 现在叫 {name}。' },
  'social-code': { kind: 'look', en: 'The link “{label}” was in the code and is in [[links]] of content/config.toml now.', zh: '链接“{label}”原来写在代码里，现在在 content/config.toml 的 [[links]] 里。' },
  'menu-levels': { kind: 'look', en: 'The menu has one level, so the entries below “{title}” stand next to it.', zh: '菜单只有一层，“{title}”下面的条目已放到同一层。' },
  'menu-dead': { kind: 'todo', en: '“{title}” is not in the menu any more, because there is no content/{target}.toml for it.', zh: '菜单里去掉了“{title}”，因为没有 content/{target}.toml。' },
  'menu-page': { kind: 'done', en: '“{title}” in the menu leads to a page of this website, so its type is "page" now.', zh: '菜单里的“{title}”指向本站页面，类型已改成 "page"。' },

  // Papers
  'paper-field': { kind: 'done', en: 'The field {field} is {name} now.', zh: '字段 {field} 现在叫 {name}。' },
  'paper-button': { kind: 'look', en: 'The field {field} has its own button in papers, set by [[buttons]].', zh: '字段 {field} 有了自己的论文按钮，由 [[buttons]] 设置。' },
  'paper-venue': { kind: 'look', en: 'The field {field} is the short name of the venue now: venue_short.', zh: '字段 {field} 改成了会议/期刊简称 venue_short。' },
  'paper-badge': { kind: 'look', en: 'The field {field} is shown as a small label now: badges.', zh: '字段 {field} 改成了小标签 badges。' },
  'paper-order': { kind: 'todo', en: 'Your code sorted papers by the field {field}. PRISM 2 sorts them by date, or as they are in the file with order = "file".', zh: '你的代码按字段 {field} 排序论文。PRISM 2 按日期排序，也可以用 order = "file" 按文件里的顺序。' },
  'paper-unknown': { kind: 'todo', en: 'Your code showed the field {field}, which PRISM 2 does not show. It is still in the file. Put it into badges or note if visitors should see it.', zh: '你的代码显示过字段 {field}，PRISM 2 不显示。内容还在文件里，想让访客看到就写进 badges 或 note。' },
  'paper-keys': { kind: 'todo', en: 'Your code chose papers by their keys in {field}. In PRISM 2, give these papers the same word in keywords in the .bib file, and write keywords = ["that word"] into a section of the type "publications".', zh: '你的代码按 {field} 里的条目名挑选论文。在 PRISM 2 里，请在 .bib 文件给这些论文的 keywords 写上同一个词，再在 "publications" 类型的区块里写 keywords = ["这个词"]。' },
  'paper-edit': { kind: 'todo', en: 'The paper {entry} could not be changed: {reason}', zh: '论文 {entry} 没能修改：{reason}' },
  'paper-now': { kind: 'look', en: 'Papers show buttons for these fields now, which PRISM 1 left out: {fields}.', zh: 'PRISM 1 没显示的这些字段，现在会显示成论文按钮：{fields}。' },
  'people': { kind: 'done', en: 'Homepages of co-authors ({count}) are in content/collaborators.toml.', zh: '{count} 位合作者的主页写进了 content/collaborators.toml。' },
  'names-in-code': { kind: 'look', en: 'Other spellings of your name were in the code and are in aliases of [author] now: {names}.', zh: '代码里写的其他姓名写法已放进 [author] 的 aliases：{names}。' },

  // Pages
  'page-type': { kind: 'look', en: 'Pages of the type “{type}” were your own. {name} is made of standard sections now.', zh: '“{type}”是你自己写的页面类型，{name} 现在用标准区块显示。' },
  'page-code': { kind: 'todo', en: 'Your own code filled the page {name}. PRISM 2 shows only the texts of its file.', zh: '页面 {name} 的内容来自你自己的代码，PRISM 2 只显示它文件里的文字。' },
  'page-lists': { kind: 'look', en: 'The lists on the page {name} are standard sections now.', zh: '页面 {name} 上的列表现在用标准区块显示。' },
  'page-pdf': { kind: 'done', en: '{field} is a button at the end of the page now.', zh: '{field} 变成了页面末尾的按钮。' },
  'blog': { kind: 'look', en: 'Your posts ({count}) are a blog of PRISM 2 now. Title, date and tags are at the top of each file in {folder}.', zh: '你的 {count} 篇文章现在是 PRISM 2 的博客，标题、日期和标签写在 {folder} 里每个文件的开头。' },
  'blog-drafts': { kind: 'look', en: 'These texts ({count}) were in no list of posts, so they are drafts now, which visitors do not see: {files}. Delete the line draft: true to show one.', zh: '有 {count} 篇文章不在原来的列表里，现在是草稿，访客看不到：{files}。想公开就删掉文件里的 draft: true。' },
  'section-type': { kind: 'look', en: 'Section {number} had your own type “{type}” and is of the type “{better}” now.', zh: '第 {number} 个区块用的是你自己的类型“{type}”，现在改成“{better}”。' },
  'items-file': { kind: 'done', en: 'The entries “{list}” are called [[items]] now, with the field names of PRISM 2.', zh: '“{list}”现在叫 [[items]]，字段名也换成了 PRISM 2 的。' },
  'item-words': { kind: 'look', en: 'These fields are lines in the text of their entries now: {fields}. Each line starts with the name of the field, so change it if visitors should read something else.', zh: '这些字段现在是条目文字里的一行：{fields}。每行以字段名开头，如果想让访客看到别的说法（例如中文），请改一下。' },
  'item-fields': { kind: 'todo', en: 'These fields have no place in PRISM 2 and were left out: {fields}. Add them to content of the entry if visitors should see them.', zh: '这些字段在 PRISM 2 里没有对应的位置，没有带过来：{fields}。想让访客看到就写进条目的 content。' },
  'code-page': { kind: 'look', en: 'Your own page {address} is a text page now. Its words are in {page}. Compare it with the old one.', zh: '你自己写的页面 {address} 变成了文字页面，内容在 {page}，请对照旧页面看一看。' },
  'code-page-hidden': { kind: 'look', en: 'Your own page {address} is a text page now, and the menu leaves it out as before. Its words are in {page}.', zh: '你自己写的页面 {address} 变成了文字页面，和以前一样不在菜单里，内容在 {page}。' },
  'code-page-gaps': { kind: 'todo', en: 'Some parts of {page} are missing ({count}), because only the running code knew them: {parts}.', zh: '{page} 缺了 {count} 处内容，它们只有代码运行时才知道：{parts}。' },

  // Languages
  'languages-split': { kind: 'done', en: 'Texts in several languages have a folder for each language now: {languages}.', zh: '写在一起的多语言内容，现在每种语言一个文件夹：{languages}。' },
  'language-of-template': { kind: 'look', en: 'This language had nothing but the examples of PRISM, so it was left out ({language}).', zh: '这个语言（{language}）里只有 PRISM 的示例，所以没有带过来。' },
  'template-files': { kind: 'look', en: 'Files that were still the examples of PRISM were left out ({count}): {files}. The pages show your own text instead.', zh: '这里有 {count} 个文件还是 PRISM 的示例，没有带过来：{files}。页面会显示你自己的内容。' },
  'comments-lost': { kind: 'look', en: 'This file had to be written anew, and its comments are gone. They are still in the old one.', zh: '这个文件只能重新写一遍，里面的注释没了，旧文件里还有。' },

  // The rest
  'rest-papers': { kind: 'todo', en: 'Your changes to how papers look and are sorted. The papers page has settings for some of it, content/custom.css is for the look.', zh: '你对论文样式和排序的改动。一部分可以在论文页设置，样式可以用 content/custom.css。' },
  'rest-photo': { kind: 'todo', en: 'Your changes around your photo and contacts. See [author], [social] and [[links]].', zh: '你对头像和联系方式部分的改动。可以看看 [author]、[social] 和 [[links]]。' },
  'rest-menu': { kind: 'todo', en: 'Your changes to the menu and the bottom of the page. See [[navigation]], [theme] and [footer].', zh: '你对菜单和页脚的改动。可以看看 [[navigation]]、[theme] 和 [footer]。' },
  'rest-home': { kind: 'todo', en: 'Your changes to the homepage and to standard pages. Most of this can be a section: [[sections]] in content/about.toml or another page.', zh: '你对首页和标准页面的改动。大多可以改成区块：在 content/about.toml 或其他页面里写 [[sections]]。' },
  'rest-page': { kind: 'todo', en: 'Pages that you wrote as code. If one had texts of its own, put them into a file in content/ and add a page for it.', zh: '你用代码写的页面。如果里面有自己的文字，请写进 content/ 里的文件，再为它加一个页面。' },
  'rest-component': { kind: 'todo', en: 'Components of your own. A section, or HTML in a section of the type "embed", may do the same.', zh: '你自己写的组件。也许可以用区块，或 "embed" 类型区块里的 HTML 代替。' },
  'rest-code': { kind: 'todo', en: 'Other changes to the code of PRISM.', zh: '你对 PRISM 代码的其他改动。' },
  'no-effect': { kind: 'done', en: 'Other files that you changed ({count}) are not needed in PRISM 2: {files}.', zh: '另外 {count} 个改过的文件，PRISM 2 用不到：{files}。' },
  'other-files': { kind: 'todo', en: 'These files are not part of the website and were left in the old folder: {files}.', zh: '这些文件不属于网站内容，还留在旧文件夹里：{files}。' },
  'content-files': { kind: 'done', en: 'Pictures and PDFs that your texts lead to are in public/ now, where visitors can open them.', zh: '你的文字里用到的图片和 PDF 已放进 public/，访客可以打开。' },
  'content-files-left': { kind: 'todo', en: 'PRISM showed no such files in content/ to visitors, so they ({count}) are only in the old folder: {files}. Put those that visitors should see into public/.', zh: 'PRISM 不会把 content/ 里的这类文件给访客看，所以这 {count} 个文件只留在旧文件夹里：{files}。想公开的请放进 public/。' },
  'left-files': { kind: 'todo', en: 'These links lead out of the old folder or to nothing, so nothing was copied: {files}.', zh: '这些是指向别处或已失效的链接文件，没有复制：{files}。' },
  'publish-source': { kind: 'look', en: 'This workflow published through a branch. PRISM 2 does it directly, so choose “GitHub Actions” at Settings > Pages > Source on GitHub.', zh: '这个工作流通过分支发布。PRISM 2 直接发布，请在 GitHub 的 Settings > Pages > Source 选择“GitHub Actions”。' },
  'workflow': { kind: 'todo', en: 'Your own work for GitHub was not taken over. If you still need it, copy the file from the old folder and look whether its paths are still right.', zh: '你自己写的 GitHub 工作流没有带过来。还需要的话，请从旧文件夹复制，并检查里面的路径是否还对。' },
  'placeholder': { kind: 'todo', en: 'Your code put something else in place of {word}. Visitors see {word} until you write it there yourself.', zh: '{word} 原来由你的代码替换成别的内容。在你自己写上之前，访客看到的就是 {word}。' },
  'lost': { kind: 'todo', en: 'These texts ({count}) found no place: {texts}. Add them where visitors should see them.', zh: '这 {count} 处文字没有找到位置：{texts}。想让访客看到，请自己加上。' },
  'field-of-code': { kind: 'todo', en: 'PRISM 2 does not use {message}, which your own code read. If visitors saw it, write it into a section or into the text of the page. If not, delete it.', zh: 'PRISM 2 不使用{message}，它原来由你自己的代码读取。访客能看到的内容，请写进区块或页面文字；其他的可以删掉。' },
  'file-of-code': { kind: 'todo', en: 'No page shows this file, which your own code read. If visitors saw it, make it the source of a section, or a page in the menu.', zh: '没有页面显示这个文件，它原来由你自己的代码读取。如果访客能看到它，请把它设为某个区块的 source，或加进菜单。' },
  'failed': { kind: 'todo', en: 'This could not be moved, so it is as it was: {reason}', zh: '这部分没能转换，保持原样：{reason}' },
  'packages': { kind: 'look', en: 'You had added these packages. PRISM 2 does not use them: {names}.', zh: '你加过这些包，PRISM 2 用不到：{names}。' },
  'check': { kind: 'todo', en: '{message}', zh: '{message}' },
} satisfies Record<string, { kind: Kind; en: string; zh: string }>;

export type FindingCode = keyof typeof texts;

/** What is wrong with a file that cannot be migrated at all. */
export const problems = {
  'no-site': {
    en: 'There is no PRISM 1 website in here. Choose the folder of your repository, or its zip: on GitHub, choose Code > Download ZIP.',
    zh: '里面没有找到 PRISM 1 网站。请选择仓库的文件夹，或它的 zip：在 GitHub 上点 Code > Download ZIP。',
  },
  'is-new': {
    en: 'This website uses PRISM 2 already.',
    zh: '这个网站已经在用 PRISM 2 了。',
  },
};

export const kindOf = (code: FindingCode): Kind => texts[code].kind;

export function describeFinding({ code, params }: { code: FindingCode; params: Record<string, string | number> }, locale: Locale): string {
  return texts[code][locale].replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name === 'message' ? locale : name];
    return value === undefined ? whole : String(value);
  });
}
