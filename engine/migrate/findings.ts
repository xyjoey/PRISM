// What the owner is told about the move to PRISM 2.
export type Locale = 'en' | 'zh';
/** Taken over as it was, taken over by a rule that can be wrong, or left for the owner */
export type Kind = 'done' | 'look' | 'todo';

const texts = {
  // Look
  'colors': { kind: 'done', en: 'Your colours are settings now: {values}.', zh: '颜色已转换为设置：{values}。' },
  'more-colors': { kind: 'done', en: 'More colours ({count}) are in content/custom.css.', zh: '另有 {count} 个颜色已写入 content/custom.css。' },
  'font': { kind: 'done', en: 'Your font is the setting font = "{font}" now.', zh: '字体已转换为设置 font = "{font}"。' },
  'font-css': { kind: 'look', en: 'Your fonts ({fonts}) are set in content/custom.css.', zh: '字体（{fonts}）已写入 content/custom.css。' },
  'css': { kind: 'look', en: 'Your style for “{rule}” is in content/custom.css.', zh: '“{rule}”的样式已写入 content/custom.css。' },
  'css-classes': { kind: 'todo', en: 'Style rules for your own components were left out ({count}): {rules}.', zh: '{count} 条样式仅用于自定义组件，未迁移：{rules}。' },
  'avatar-shape': { kind: 'done', en: 'The shape of your photo is the setting avatar_shape = "{shape}" now.', zh: '头像形状已转换为设置 avatar_shape = "{shape}"。' },
  'avatar-position': { kind: 'done', en: 'The visible part of your photo is the setting avatar_position = "{position}" now.', zh: '头像显示区域已转换为设置 avatar_position = "{position}"。' },
  'avatar-width': { kind: 'look', en: 'Your photo had another size. In PRISM 2 you choose it with avatar_size, in percent.', zh: '头像大小曾被修改。在 PRISM 2 中，可通过 avatar_size 以百分比设置。' },
  'avatar-size': { kind: 'done', en: 'The size of your photo is the setting avatar_size = {size} now, in percent.', zh: '头像大小已转换为设置 avatar_size = {size}（百分比）。' },
  'mode': { kind: 'done', en: 'The website starts {mode}: mode = "{mode}" in [theme].', zh: '默认显示模式已转换为设置：[theme] 中的 mode = "{mode}"。' },
  'no-switcher': { kind: 'done', en: 'There is still no button for light and dark: switcher = false in [theme].', zh: '深浅色按钮保持隐藏：[theme] 中的 switcher = false。' },
  'no-language-switcher': { kind: 'done', en: 'There is still no button for languages: switcher = false in [i18n].', zh: '语言按钮保持隐藏：[i18n] 中的 switcher = false。' },

  // Head
  'head': { kind: 'done', en: 'Your code for {name} is in [head] of content/config.toml.', zh: '{name} 的代码已写入 content/config.toml 的 [head]。' },
  'verification': { kind: 'done', en: 'The code with which Google knows your website is in [head] of content/config.toml.', zh: 'Google 站点验证码已写入 content/config.toml 的 [head]。' },
  'head-code': { kind: 'todo', en: 'This <{tag}> is put together by code. Copy it to html in [head] of content/config.toml as it should be in the page.', zh: '此 <{tag}> 由代码拼接生成，请将最终内容写入 content/config.toml 中 [head] 的 html。' },
  'json-ld': { kind: 'done', en: 'PRISM 2 writes the details for search engines by itself, so your own were left out.', zh: '搜索引擎所需的信息由 PRISM 2 自动生成，原有内容未迁移。' },
  'vercel': { kind: 'todo', en: 'Statistics from Vercel came with a package. If you stay with Vercel, put its code for plain HTML into [head] of content/config.toml.', zh: 'Vercel 访问统计原先依赖软件包。如继续使用 Vercel，请将其 HTML 版代码写入 content/config.toml 的 [head]。' },
  'site-address': { kind: 'done', en: 'The address of your website is the setting url = "{address}" now.', zh: '网站地址已转换为设置 url = "{address}"。' },
  'base-path': { kind: 'done', en: 'The folder {base} needs no setting any more. PRISM 2 works in any folder.', zh: '无需再设置子目录 {base}，PRISM 2 可在任意目录中运行。' },
  'base-links': { kind: 'done', en: 'Links ({count}) no longer start with {base}, because PRISM 2 adds the folder itself.', zh: '{count} 个链接已去除开头的 {base}，由 PRISM 2 自动添加。' },

  // Words
  'words': { kind: 'done', en: 'Your words of the interface ({count}) are in [text] of config.toml: {words}.', zh: '{count} 处界面文字已写入 config.toml 的 [text]：{words}。' },
  'footer-text': { kind: 'look', en: 'The text at the bottom of the pages is in [footer] of content/config.toml: “{text}”.', zh: '页脚文字已写入 content/config.toml 的 [footer]：“{text}”。' },
  'date-of-template': { kind: 'done', en: 'The date at the bottom of the pages was still the one of the PRISM example. Now it is always the day on which your website was made.', zh: '页脚日期原为 PRISM 示例中的日期，现自动显示网站的生成日期。' },
  'footer-date': { kind: 'done', en: 'The date that you removed at the bottom of the pages stays away: show_date = false.', zh: '页脚的更新日期保持隐藏：show_date = false。' },
  'footer-prism': { kind: 'look', en: 'You had removed “Built with PRISM” at the bottom of the pages. PRISM 2 always shows this line.', zh: '页脚的“由 PRISM 构建”曾被移除，PRISM 2 固定显示此行。' },

  // Settings
  'contacts': { kind: 'done', en: '{names} moved from [author] to [social].', zh: '{names} 已从 [author] 移至 [social]。' },
  'other-names': { kind: 'look', en: '{field} is part of aliases now, so that this name is highlighted in papers: {names}. If your code showed it under your name, write it into title, which can have several lines.', zh: '{field} 已并入 aliases，论文中的这些姓名同样突出显示：{names}。如原先显示在姓名下方，可写入 title，该字段支持多行。' },
  'social-link': { kind: 'look', en: '{field} is a picture, so it became a link in [[links]].', zh: '{field} 为图片，已转换为 [[links]] 中的链接。' },
  'social-name': { kind: 'done', en: '{field} is called {name} now.', zh: '{field} 已更名为 {name}。' },
  'social-code': { kind: 'look', en: 'The link “{label}” was in the code and is in [[links]] of content/config.toml now.', zh: '链接“{label}”原先写在代码中，已移至 content/config.toml 的 [[links]]。' },
  'menu-levels': { kind: 'look', en: 'The menu has one level, so the entries below “{title}” stand next to it.', zh: '菜单仅支持一级，“{title}”下的条目已移至同一级。' },
  'menu-dead': { kind: 'todo', en: '“{title}” is not in the menu any more, because there is no content/{target}.toml for it.', zh: '菜单项“{title}”已移除，因为缺少 content/{target}.toml。' },
  'menu-page': { kind: 'done', en: '“{title}” in the menu leads to a page of this website, so its type is "page" now.', zh: '菜单项“{title}”指向站内页面，类型已改为 "page"。' },

  // Papers
  'paper-field': { kind: 'done', en: 'The field {field} is {name} now.', zh: '字段 {field} 已更名为 {name}。' },
  'paper-button': { kind: 'look', en: 'The field {field} has its own button in papers, set by [[buttons]].', zh: '字段 {field} 已转换为论文按钮，在 [[buttons]] 中设置。' },
  'paper-venue': { kind: 'look', en: 'The field {field} is the short name of the venue now: venue_short.', zh: '字段 {field} 已转换为会议或期刊简称 venue_short。' },
  'paper-badge': { kind: 'look', en: 'The field {field} is shown as a small label now: badges.', zh: '字段 {field} 已转换为徽章 badges。' },
  'paper-order': { kind: 'todo', en: 'Your code sorted papers by the field {field}. PRISM 2 sorts them by date, or as they are in the file with order = "file".', zh: '原代码按字段 {field} 排列论文。PRISM 2 按日期排列，也可设置 order = "file" 使用文件中的顺序。' },
  'paper-unknown': { kind: 'todo', en: 'Your code showed the field {field}, which PRISM 2 does not show. It is still in the file. Put it into badges or note if visitors should see it.', zh: '原代码显示字段 {field}，PRISM 2 不显示此字段，内容仍保留在文件中。如需显示，请写入 badges 或 note。' },
  'paper-keys': { kind: 'todo', en: 'Your code chose papers by their keys in {field}. In PRISM 2, give these papers the same word in keywords in the .bib file, and write keywords = ["that word"] into a section of the type "publications".', zh: '原代码按 {field} 中的引用名筛选论文。在 PRISM 2 中，请在 .bib 文件中为这些论文的 keywords 添加相同的关键词，并在 "publications" 类型的区块中设置 keywords = ["关键词"]。' },
  'paper-edit': { kind: 'todo', en: 'The paper {entry} could not be changed: {reason}', zh: '论文 {entry} 无法修改：{reason}' },
  'paper-now': { kind: 'look', en: 'Papers show buttons for these fields now, which PRISM 1 left out: {fields}.', zh: '以下字段在 PRISM 1 中未显示，现显示为论文按钮：{fields}。' },
  'people': { kind: 'done', en: 'Homepages of co-authors ({count}) are in content/collaborators.toml.', zh: '{count} 位合作者的主页已写入 content/collaborators.toml。' },
  'names-in-code': { kind: 'look', en: 'Other spellings of your name were in the code and are in aliases of [author] now: {names}.', zh: '代码中的其他姓名写法已移至 [author] 的 aliases：{names}。' },

  // Pages
  'page-type': { kind: 'look', en: 'Pages of the type “{type}” were your own. {name} is made of standard sections now.', zh: '“{type}”为自定义页面类型，{name} 现使用标准区块显示。' },
  'page-code': { kind: 'todo', en: 'Your own code filled the page {name}. PRISM 2 shows only the texts of its file.', zh: '页面 {name} 的内容原由自定义代码生成，PRISM 2 仅显示文件中的文字。' },
  'page-lists': { kind: 'look', en: 'The lists on the page {name} are standard sections now.', zh: '页面 {name} 中的列表现使用标准区块显示。' },
  'page-pdf': { kind: 'done', en: '{field} is a button at the end of the page now.', zh: '{field} 已转换为页面末尾的按钮。' },
  'blog': { kind: 'look', en: 'Your posts ({count}) are a blog of PRISM 2 now. Title, date and tags are at the top of each file in {folder}.', zh: '{count} 篇文章已转换为 PRISM 2 博客，标题、日期和标签位于 {folder} 中各文件的开头。' },
  'blog-drafts': { kind: 'look', en: 'These texts ({count}) were in no list of posts, so they are drafts now, which visitors do not see: {files}. Delete the line draft: true to show one.', zh: '{count} 篇文章原先未列出，现设为草稿，访客不可见：{files}。如需公开，请删除文件中的 draft: true。' },
  'section-type': { kind: 'look', en: 'Section {number} had your own type “{type}” and is of the type “{better}” now.', zh: '第 {number} 个区块原为自定义类型“{type}”，已改为“{better}”。' },
  'items-file': { kind: 'done', en: 'The entries “{list}” are called [[items]] now, with the field names of PRISM 2.', zh: '“{list}”已更名为 [[items]]，字段名已更新为 PRISM 2 的名称。' },
  'item-words': { kind: 'look', en: 'These fields are lines in the text of their entries now: {fields}. Each line starts with the name of the field, so change it if visitors should read something else.', zh: '以下字段已转换为条目正文中的一行：{fields}。每行以字段名开头，如需使用其他名称（例如中文），请修改。' },
  'item-fields': { kind: 'todo', en: 'These fields have no place in PRISM 2 and were left out: {fields}. Add them to content of the entry if visitors should see them.', zh: '以下字段在 PRISM 2 中没有对应位置，未迁移：{fields}。如需显示，请写入条目的 content。' },
  'code-page': { kind: 'look', en: 'Your own page {address} is a text page now. Its words are in {page}. Compare it with the old one.', zh: '自定义页面 {address} 已转换为文字页面，内容位于 {page}，请与旧页面对照检查。' },
  'code-page-hidden': { kind: 'look', en: 'Your own page {address} is a text page now, and the menu leaves it out as before. Its words are in {page}.', zh: '自定义页面 {address} 已转换为文字页面，仍不在菜单中显示，内容位于 {page}。' },
  'code-page-gaps': { kind: 'todo', en: 'Some parts of {page} are missing ({count}), because only the running code knew them: {parts}.', zh: '{page} 缺少 {count} 处内容，这些内容仅在代码运行时生成：{parts}。' },

  // Languages
  'languages-split': { kind: 'done', en: 'Texts in several languages have a folder for each language now: {languages}.', zh: '多语言内容已按语言拆分到各自的文件夹：{languages}。' },
  'language-of-template': { kind: 'look', en: 'This language had nothing but the examples of PRISM, so it was left out ({language}).', zh: '该语言（{language}）仅包含 PRISM 示例，未迁移。' },
  'template-files': { kind: 'look', en: 'Files that were still the examples of PRISM were left out ({count}): {files}. The pages show your own text instead.', zh: '{count} 个文件仍为 PRISM 示例，未迁移：{files}。页面将显示你的内容。' },
  'comments-lost': { kind: 'look', en: 'This file had to be written anew, and its comments are gone. They are still in the old one.', zh: '此文件已重新生成，注释未保留，可在旧文件中查看。' },

  // The rest
  'rest-papers': { kind: 'todo', en: 'Your changes to how papers look and are sorted. The papers page has settings for some of it, content/custom.css is for the look.', zh: '论文样式和排序的改动。部分功能可在论文页面中设置，样式可通过 content/custom.css 调整。' },
  'rest-photo': { kind: 'todo', en: 'Your changes around your photo and contacts. See [author], [social] and [[links]].', zh: '头像和联系方式的改动。请参考 [author]、[social] 和 [[links]]。' },
  'rest-menu': { kind: 'todo', en: 'Your changes to the menu and the bottom of the page. See [[navigation]], [theme] and [footer].', zh: '菜单和页脚的改动。请参考 [[navigation]]、[theme] 和 [footer]。' },
  'rest-home': { kind: 'todo', en: 'Your changes to the homepage and to standard pages. Most of this can be a section: [[sections]] in content/about.toml or another page.', zh: '首页和标准页面的改动。大部分可用区块实现：在 content/about.toml 或其他页面中添加 [[sections]]。' },
  'rest-page': { kind: 'todo', en: 'Pages that you wrote as code. If one had texts of its own, put them into a file in content/ and add a page for it.', zh: '以代码编写的页面。如包含文字内容，请写入 content/ 中的文件，并添加对应的页面。' },
  'rest-component': { kind: 'todo', en: 'Components of your own. A section, or HTML in a section of the type "embed", may do the same.', zh: '自定义组件。可尝试使用区块，或 "embed" 类型区块中的 HTML 代替。' },
  'rest-code': { kind: 'todo', en: 'Other changes to the code of PRISM.', zh: '对 PRISM 代码的其他改动。' },
  'replaced': { kind: 'look', en: 'PRISM 2 does the work of these files of your own now ({count}): {files}.', zh: '以下 {count} 个自定义文件的功能已由 PRISM 2 实现：{files}。' },
  'no-effect': { kind: 'done', en: 'Other files that you changed ({count}) are not needed in PRISM 2: {files}.', zh: '另有 {count} 个修改过的文件，PRISM 2 不再需要：{files}。' },
  'other-files': { kind: 'todo', en: 'These files are not part of the website and were left in the old folder: {files}.', zh: '以下文件不属于网站内容，保留在旧文件夹中：{files}。' },
  'content-files': { kind: 'done', en: 'Pictures and PDFs that your texts lead to are in public/ now, where visitors can open them.', zh: '文字中引用的图片和 PDF 已移至 public/，访客可以访问。' },
  'content-files-left': { kind: 'todo', en: 'PRISM showed no such files in content/ to visitors, so they ({count}) are only in the old folder: {files}. Put those that visitors should see into public/.', zh: 'PRISM 不公开 content/ 中的此类文件，因此以下 {count} 个文件仅保留在旧文件夹中：{files}。如需公开，请放入 public/。' },
  'left-files': { kind: 'todo', en: 'These links lead out of the old folder or to nothing, so nothing was copied: {files}.', zh: '以下链接文件指向外部位置或已失效，未复制：{files}。' },
  'publish-source': { kind: 'look', en: 'This workflow published through a branch. PRISM 2 does it directly, so choose “GitHub Actions” at Settings > Pages > Source on GitHub.', zh: '此工作流通过分支发布，PRISM 2 直接发布，请在 GitHub 的 Settings > Pages > Source 中选择“GitHub Actions”。' },
  'workflow': { kind: 'todo', en: 'Your own work for GitHub was not taken over. If you still need it, copy the file from the old folder and look whether its paths are still right.', zh: '自定义的 GitHub 工作流未迁移。如仍需使用，请从旧文件夹复制，并检查其中的路径。' },
  'placeholder': { kind: 'todo', en: 'Your code put something else in place of {word}. Visitors see {word} until you write it there yourself.', zh: '{word} 原由代码替换为其他内容。填写之前，访客将直接看到 {word}。' },
  'lost': { kind: 'todo', en: 'These texts ({count}) found no place: {texts}. Add them where visitors should see them.', zh: '以下 {count} 处文字未找到对应位置：{texts}。如需显示，请手动添加。' },
  'field-of-code': { kind: 'todo', en: 'PRISM 2 does not use {message}, which your own code read. If visitors saw it, write it into a section or into the text of the page. If not, delete it.', zh: 'PRISM 2 不使用{message}，该内容原由自定义代码读取。如需显示，请写入区块或页面正文，否则可删除。' },
  'file-of-code': { kind: 'todo', en: 'No page shows this file, which your own code read. If visitors saw it, make it the source of a section, or a page in the menu.', zh: '没有页面显示此文件，该文件原由自定义代码读取。如需显示，请将其设为区块的 source，或添加到菜单。' },
  'failed': { kind: 'todo', en: 'This could not be moved, so it is as it was: {reason}', zh: '此部分无法转换，保持原样：{reason}' },
  'packages': { kind: 'look', en: 'You had added these packages. PRISM 2 does not use them: {names}.', zh: '以下软件包在 PRISM 2 中不再使用：{names}。' },
  'check': { kind: 'todo', en: '{message}', zh: '{message}' },
} satisfies Record<string, { kind: Kind; en: string; zh: string }>;

export type FindingCode = keyof typeof texts;

/** What is wrong with a file that cannot be migrated at all. */
export const problems = {
  'no-site': {
    en: 'There is no PRISM 1 website in here. Choose the folder of your repository, or its zip: on GitHub, choose Code > Download ZIP.',
    zh: '未找到 PRISM 1 网站。请选择仓库文件夹或仓库的 zip 文件：在 GitHub 上选择 Code > Download ZIP。',
  },
  'is-new': {
    en: 'This website uses PRISM 2 already.',
    zh: '此网站已使用 PRISM 2。',
  },
};

export const kindOf = (code: FindingCode): Kind => texts[code].kind;

export function describeFinding({ code, params }: { code: FindingCode; params: Record<string, string | number> }, locale: Locale): string {
  return texts[code][locale].replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name === 'message' ? locale : name];
    return value === undefined ? whole : String(value);
  });
}
