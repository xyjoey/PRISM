import type { BibProblemCode } from './bibtex-reader.ts';

/** error: content is lost or a page breaks. warning: something looks wrong. hint: worth a look. */
export type Severity = 'error' | 'warning' | 'hint';

interface Rule {
  severity: Severity;
  en: string;
  zh: string;
}

const siteRules = {
  // The files
  'config-missing': {
    severity: 'error',
    en: 'This file is missing, but every site needs it, so copy it from the PRISM template.',
    zh: '缺少必需的文件，请从 PRISM 模板中复制。',
  },
  'toml-syntax': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, so check that text is in quotes and that every bracket is closed, here and in the lines above.',
    zh: '无法解析“{text}”，请检查此行及上方几行：文字需放在引号中，括号需成对。',
  },
  'toml-open-text': {
    severity: 'error',
    en: 'The quotes in “{text}” do not come in pairs, so add the missing one, or put text with an apostrophe into double quotes.',
    zh: '“{text}”中的引号未成对，请补全；文字包含撇号时请使用双引号。',
  },
  'toml-quotes': {
    severity: 'error',
    en: 'PRISM cannot read “{text}” because of curly quotes or full-width signs, so type plain " , = and [ ] instead.',
    zh: '“{text}”中包含弯引号或全角符号，请改为英文半角的 " , = 和 [ ]。',
  },
  'toml-backslash': {
    severity: 'error',
    en: 'PRISM cannot read the backslash in “{text}”, so write it twice (\\\\) or use single quotes around the text.',
    zh: '无法解析“{text}”中的反斜杠，请写作 \\\\，或将文字放在单引号中。',
  },
  'toml-duplicate': {
    severity: 'error',
    en: '“{text}” was already used above, so delete one of the two.',
    zh: '“{text}”在上方已出现，请删除其中一处。',
  },
  'toml-duplicate-block': {
    severity: 'error',
    en: 'The block {text} is already further up, so move the lines below this one to the end of that block, and delete this line.',
    zh: '上方已有 {text} 块，请将此行以下的内容移至该块末尾，并删除此行。',
  },
  'toml-single-brackets': {
    severity: 'error',
    en: 'Each entry of a list starts with double brackets, so write [[{name}]] instead of {text}.',
    zh: '列表的每一项以双方括号开头，请将 {text} 改为 [[{name}]]。',
  },
  'toml-colon': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, so write = instead of the colon.',
    zh: '无法解析“{text}”，请将冒号改为 =。',
  },
  'toml-switch': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, so write true or false in small letters, or put quotes around the word if it is a text.',
    zh: '无法解析“{text}”，开关请填写小写的 true 或 false，文字请放在引号中。',
  },
  'merge-marks': {
    severity: 'error',
    en: 'Two versions of this file were not merged completely, so keep the right one of the two parts, and delete the other and the lines with <<<<<<<, ======= and >>>>>>>.',
    zh: '此文件的两个版本尚未合并完成，请在两部分中保留正确的一份，删除另一份以及 <<<<<<<、======= 和 >>>>>>> 所在的行。',
  },
  'encoding': {
    severity: 'warning',
    en: 'Some characters are garbled, so open the original file and save it as “UTF-8”.',
    zh: '部分文字为乱码，请打开原文件并另存为“UTF-8”编码。',
  },
  'unused-file': {
    severity: 'hint',
    en: 'Nothing on the site uses this file, so add it to the menu or to a page, or delete it.',
    zh: '此文件未被使用，请将其添加到菜单或页面，或将其删除。',
  },
  'unused-folder': {
    severity: 'warning',
    en: 'The folder {folder}/ is not used, so add “{locale}” to the locales in [i18n] and set enabled = true, or delete the folder.',
    zh: '文件夹 {folder}/ 未被使用，请在 [i18n] 的 locales 中添加“{locale}”并设置 enabled = true，或删除此文件夹。',
  },
  'folder-name': {
    severity: 'error',
    en: 'PRISM does not find the folder {folder}/, so rename it to {expected}/.',
    zh: '未找到文件夹 {folder}/，请将其重命名为 {expected}/。',
  },
  'file-ending': {
    severity: 'warning',
    en: 'PRISM does not read this file, so rename it to end in {ending}.',
    zh: 'PRISM 不读取此文件，请将文件后缀改为 {ending}。',
  },
  'large-file': {
    severity: 'warning',
    en: 'The file has {size} MB, but GitHub’s upload page and Cloudflare Pages accept at most 25 MB, so make it smaller.',
    zh: '文件大小为 {size} MB，超出 GitHub 网页上传和 Cloudflare Pages 的 25 MB 限制，请压缩文件。',
  },
  'template-text': {
    severity: 'hint',
    en: '“{text}” is still the example text of the template, so replace it with your own or delete it.',
    zh: '“{text}”为模板示例，请替换或删除。',
  },

  // Fields
  'missing-field': {
    severity: 'error',
    en: '{field} is missing, so add it.',
    zh: '{field}未填写，请补充。',
  },
  'missing-block': {
    severity: 'error',
    en: 'The part {block} is missing and no page can be built without it, so add it.',
    zh: '缺少生成网页所必需的 {block} 部分，请补充。',
  },
  'expects-text': {
    severity: 'error',
    en: '{field} has to be one text in quotes, such as "Some text".',
    zh: '{field}应为带引号的文字，例如 "文字"。',
  },
  'expects-one-text': {
    severity: 'warning',
    en: '{field} is a list, whose parts are shown without a space between them, so write it as one text in quotes.',
    zh: '{field}为列表，各部分会直接相连，中间没有空格，请改为一段带引号的文字。',
  },
  'expects-one-value': {
    severity: 'error',
    en: '{field} holds several values in brackets, but only one fits here, so write just that one.',
    zh: '{field}包含多个值，此处仅支持一个，请保留其中一个。',
  },
  'expects-list': {
    severity: 'error',
    en: '{field} has to be a list in brackets, such as ["One", "Two"].',
    zh: '{field}应为方括号中的列表，例如 ["一", "二"]。',
  },
  'expects-blocks': {
    severity: 'error',
    en: '{field} has to be a list whose items each start with a line [[{name}]] in double brackets.',
    zh: '{field}应为列表，每一项以 [[{name}]] 一行开头。',
  },
  'expects-table': {
    severity: 'error',
    en: '{field} has to be a block of its own that starts with a line [{name}].',
    zh: '{field}应单独成块，以 [{name}] 一行开头。',
  },
  'expects-switch': {
    severity: 'warning',
    en: '{field} has to be true or false without quotes.',
    zh: '{field}应为 true 或 false，不带引号。',
  },
  'expects-number': {
    severity: 'warning',
    en: '{field} has to be a number without quotes, such as {example}.',
    zh: '{field}应为不带引号的数字，例如 {example}。',
  },
  'percent': {
    severity: 'warning',
    en: '{field} is a percentage from {min} to {max}, such as 80, so {value} does not work.',
    zh: '{field}为百分比，范围为 {min} 至 {max}，例如 80。{value} 无效。',
  },
  'list-name': {
    severity: 'error',
    en: 'The [[{found}]] items are not shown, because the list has to be called [[{expected}]] here, so rename them.',
    zh: '[[{found}]] 的内容不会显示，此处的列表名称应为 [[{expected}]]，请重命名。',
  },
  'unknown-value': {
    severity: 'warning',
    en: '{field} is “{value}”, but PRISM only knows {allowed}, so choose one of these.',
    zh: '{field}的值“{value}”无效，可选值为 {allowed}。',
  },
  'unknown-field': {
    severity: 'warning',
    en: 'PRISM does not know {field} and does not show it, so delete it if you do not need it yourself.',
    zh: '{field}不会显示，因为 PRISM 不支持此字段。如无需要，可将其删除。',
  },
  'misplaced-field': {
    severity: 'warning',
    en: '{field} has no effect there, because it is a setting of the whole page, so move it to the top of the file, above the first line in square brackets.',
    zh: '{field}在此处无效，因为它属于整个页面的设置，请将其移至文件开头、第一个带方括号的行之前。',
  },
  'misspelt-field': {
    severity: 'warning',
    en: 'PRISM does not know {field}, so change it to “{suggestion}” if that is what you mean.',
    zh: '{field}为未知名称，如需使用“{suggestion}”，请修改。',
  },
  'moved-field': {
    severity: 'warning',
    en: '{field} is not shown on the site, so move it to {place}.',
    zh: '{field}不会显示在网站上，请移至 {place}。',
  },
  'default-only': {
    severity: 'warning',
    en: '{field} has no effect in a translation, so set it in content/config.toml.',
    zh: '{field}在译文中无效，请在 content/config.toml 中设置。',
  },
  'email': {
    severity: 'warning',
    en: '{field} is “{value}”, which does not look like an e-mail address, so check it.',
    zh: '{field}的值“{value}”不是有效的邮箱地址，请检查。',
  },
  'color': {
    severity: 'warning',
    en: '{field} is “{value}”, which PRISM cannot read as a colour, so write it like "#1e5aa8", or leave it out to get the colour of the theme.',
    zh: '{field}的值“{value}”不是有效的颜色，请使用 "#1e5aa8" 格式，或将其删除以使用主题颜色。',
  },
  'web-address': {
    severity: 'warning',
    en: 'The link “{value}” does not lead anywhere, so write the full address with https:// in front.',
    zh: '链接“{value}”无法打开，请填写以 https:// 开头的完整网址。',
  },
  'date': {
    severity: 'warning',
    en: '{field} is “{value}”, which is not a clear date, so write it like 2025-11 or November 2025.',
    zh: '{field}的值“{value}”不是有效的日期，请使用 2025-11 或 2025年11月 格式。',
  },

  // Menu and pages
  'menu-name': {
    severity: 'warning',
    en: 'This menu entry has no name, so the menu shows the title of its page or its address. Write a name between the quotation marks.',
    zh: '此菜单项没有名称，菜单中显示页面标题或网址，请在引号中填写名称。',
  },
  'page-missing': {
    severity: 'error',
    en: 'The menu entry “{title}” leads to a page that does not exist, so create {page} or delete the entry.',
    zh: '菜单项“{title}”指向的页面不存在，请新建 {page}，或删除此菜单项。',
  },
  'page-similar': {
    severity: 'error',
    en: 'The menu entry “{title}” leads to a page that does not exist, so change its target to “{suggestion}” or create {page}.',
    zh: '菜单项“{title}”指向的页面不存在，请将 target 改为“{suggestion}”，或新建 {page}。',
  },
  'page-translation-only': {
    severity: 'warning',
    en: 'The page “{title}” exists only as {page}, so visitors in other languages see that version until you add content/{name}.',
    zh: '页面“{title}”只有 {page}，其他语言的访客也会看到此版本，请补充 content/{name}。',
  },
  'page-not-built': {
    severity: 'error',
    en: 'The menu entry “{title}” leads nowhere, because only pages in the menu of content/config.toml are built, so add one with target = "{target}" there.',
    zh: '菜单项“{title}”无法打开，因为只有 content/config.toml 菜单中的页面才会生成，请在其中添加 target = "{target}" 的菜单项。',
  },
  'page-kind': {
    severity: 'error',
    en: 'The menu entry “{title}” leads nowhere, because pages of this site need type = "page", so write that here.',
    zh: '菜单项“{title}”无法打开，因为站内页面的 type 必须为 "page"，请修改。',
  },
  'page-address': {
    severity: 'error',
    en: 'The menu entry “{title}” leads to {href}, but its page is at {expected}, so write href = "{expected}".',
    zh: '菜单项“{title}”指向 {href}，但页面位于 {expected}，请改为 href = "{expected}"。',
  },
  'address-sign': {
    severity: 'error',
    en: 'No link can lead to the page “{title}”, because its name has the sign {sign} in it, so give it another file name and target.',
    zh: '页面“{title}”的名称包含 {sign}，网址无法打开，请更换文件名和 target。',
  },
  'address-reserved': {
    severity: 'error',
    en: 'PRISM needs the address /{address} itself, so give the page “{title}” another file name and target.',
    zh: '网址 /{address} 由 PRISM 保留，请更换页面“{title}”的文件名和 target。',
  },
  'address-language': {
    severity: 'error',
    en: 'The page “{title}” cannot be at /{locale}/, because the pages in the language “{locale}” are there, so give it another file name and target.',
    zh: '页面“{title}”不能位于 /{locale}/，该网址用于“{locale}”语言的页面，请更换文件名和 target。',
  },
  'language-folder': {
    severity: 'warning',
    en: 'The pages in the language “{locale}” are at /{locale}/ and can replace your files in {folder}, so give {folder} another name.',
    zh: '“{locale}”语言的页面均位于 /{locale}/，可能覆盖 {folder} 中的文件，请重命名 {folder}。',
  },
  'address-taken': {
    severity: 'error',
    en: 'The pages “{title}” and “{other}” have the same address /{address}, so give one of them another file name and target.',
    zh: '页面“{title}”和“{other}”的网址均为 /{address}，请更换其中一个的文件名和 target。',
  },
  'address-file': {
    severity: 'error',
    en: 'The page “{title}” and your file {found} have the same address, so rename one of them.',
    zh: '页面“{title}”与文件 {found} 的网址相同，请重命名其中一个。',
  },
  'address-public': {
    severity: 'warning',
    en: 'The page “{title}” replaces your file {found} at the same address, so rename one of them.',
    zh: '页面“{title}”会覆盖同一网址上的文件 {found}，请重命名其中一个。',
  },
  'page-type': {
    severity: 'error',
    en: 'The page stays empty because its type is “{value}”, so write one of {allowed}.',
    zh: '此页面不会显示内容，因为 type 的值“{value}”无效，可选值为 {allowed}。',
  },
  'page-type-missing': {
    severity: 'error',
    en: 'This page does not show its content because it has no type, so add a first line such as type = "{example}", with one of {allowed}.',
    zh: '此页面未设置 type，不会显示内容，请在第一行添加 type，例如 type = "{example}"，可选值为 {allowed}。',
  },
  'home-type': {
    severity: 'error',
    en: 'The home page shows only sections, so write type = "about" here and give this content a page of its own.',
    zh: '首页仅显示区块，请在此设置 type = "about"，并将这些内容移至单独的页面。',
  },
  'section-type': {
    severity: 'error',
    en: '{field} is “{value}”, so this section is not shown until you write one of {allowed}.',
    zh: '{field}的值“{value}”无效，此区块不会显示，可选值为 {allowed}。',
  },
  'source-missing': {
    severity: 'error',
    en: '{field} names a file that does not exist, so create content/{value} or correct the name.',
    zh: '{field}指向的文件不存在，请新建 content/{value}，或修正文件名。',
  },
  'source-similar': {
    severity: 'error',
    en: '{field} names a file that does not exist, so write “{suggestion}” instead of “{value}”.',
    zh: '{field}指向的文件不存在，请将“{value}”改为“{suggestion}”。',
  },
  'source-kind': {
    severity: 'error',
    en: '{field} names a file that a “{type}” section cannot read, so name one with another ending ({allowed}) instead of “{value}”.',
    zh: '“{type}”区块无法读取{field}中的“{value}”，请使用后缀为 {allowed} 的文件。',
  },
  'component-missing': {
    severity: 'error',
    en: '{field} names a component that does not exist, so create custom/sections/{name}.tsx or correct the name.',
    zh: '{field}指向的组件不存在，请新建 custom/sections/{name}.tsx，或修正名称。',
  },
  'component-similar': {
    severity: 'error',
    en: '{field} names a component that does not exist, so write “{suggestion}” instead of “{value}”.',
    zh: '{field}指向的组件不存在，请将“{value}”改为“{suggestion}”。',
  },
  'css-place': {
    severity: 'warning',
    en: 'This file has no effect, because PRISM reads your own CSS only from content/, so move its styles into content/{name}.',
    zh: '此文件无效，因为 PRISM 仅读取 content/ 中的自定义 CSS，请将样式移至 content/{name}。',
  },
  'section-field': {
    severity: 'warning',
    en: '{field} changes nothing, because sections of type “{type}” do not use it.',
    zh: '{field}无效，“{type}”类型的区块不使用此字段。',
  },
  'gallery-picture': {
    severity: 'warning',
    en: 'This entry is not shown, because a gallery only shows pictures, so give it an “image”, or delete it.',
    zh: '此项不会显示，因为“gallery”区块仅显示图片，请添加“image”或将其删除。',
  },
  'entry-empty': {
    severity: 'warning',
    en: 'Visitors see at most a date here, because this entry has no text, so add “content”, or delete it.',
    zh: '此项没有文字，访客最多只能看到日期，请填写“content”或将其删除。',
  },
  'section-empty': {
    severity: 'warning',
    en: 'This section shows nothing, because it has no content, so add one of {fields}, or delete it.',
    zh: '此区块没有内容，不会显示，请填写 {fields} 中的一项，或将其删除。',
  },
  'source-unused': {
    severity: 'warning',
    en: 'The content of “{value}” is not shown, because the section has content of its own, so delete one of the two.',
    zh: '“{value}”中的内容不会显示，因为区块中已直接填写内容，请删除其中一处。',
  },
  'section-no-blog': {
    severity: 'warning',
    en: 'This section shows nothing, because the menu has no blog, so add a page of type “blog” to the menu, or delete the section.',
    zh: '此区块不会显示，因为菜单中没有博客，请在菜单中添加“blog”类型的页面，或删除此区块。',
  },
  'no-slash': {
    severity: 'warning',
    en: '{field} is “{value}”, which does not work on every page, so write it with a slash in front: “{suggestion}”.',
    zh: '{field}的值“{value}”在部分页面上无效，请在开头添加斜杠：“{suggestion}”。',
  },
  'public-missing': {
    severity: 'warning',
    en: '“{value}” does not exist, so put the file into public/ or correct the path.',
    zh: '“{value}”不存在，请将文件放入 public/，或修正路径。',
  },
  'public-similar': {
    severity: 'warning',
    en: '“{value}” does not exist, so write “{suggestion}” if that is the file you mean.',
    zh: '“{value}”不存在，如需使用“{suggestion}”，请修改。',
  },

  'public-path': {
    severity: 'warning',
    en: '“{value}” does not lead to a file, so put the file into public/ and write its path from there with a slash in front, such as “{suggestion}”.',
    zh: '“{value}”没有对应的文件，请将文件放入 public/，并填写以斜杠开头的路径，例如“{suggestion}”。',
  },
  'link-space': {
    severity: 'warning',
    en: 'The link to “{value}” shows up as text because of the space in it, so write “{suggestion}”.',
    zh: '链接“{value}”包含空格，会显示为普通文字，请写作“{suggestion}”。',
  },

  'link-file': {
    severity: 'warning',
    en: '“{value}” is the name of a file, and visitors read it as a page, so write “{suggestion}”.',
    zh: '“{value}”为文件名，访客看到的是由此生成的页面，请改为“{suggestion}”。',
  },
  'anchor-missing': {
    severity: 'warning',
    en: 'No heading of this text is at “{value}”, so correct the link. A heading “My results” is at #my-results.',
    zh: '此文中没有地址为“{value}”的标题，请修正链接。例如，标题“My results”的地址为 #my-results。',
  },
  'note-missing': {
    severity: 'warning',
    en: 'The note {value} has no text, so visitors see only these signs. Add a line such as {value}: Text of the note.',
    zh: '脚注 {value} 没有内容，访客只能看到这个标记，请添加一行，例如 {value}: 脚注内容。',
  },
  'html-as-text': {
    severity: 'warning',
    en: 'Visitors see “{text}” as it is written, because a text is Markdown and not HTML, so write for example ![](/photo.jpg) for a picture, or use a section of the type “embed”.',
    zh: '“{text}”会按原样显示，因为正文使用 Markdown 而不是 HTML。图片等请改用 Markdown，例如 ![](/photo.jpg)，或使用“embed”类型的区块。',
  },
  'table-cells': {
    severity: 'warning',
    en: 'This row has {count} cells and the table only {columns} columns, so the rest is not shown. Write \\| for a line within a cell, also in code and formulas.',
    zh: '此行有 {count} 个单元格，而表格只有 {columns} 列，多出的内容不会显示。单元格内的竖线请写作 \\|，代码和公式中同样如此。',
  },

  // Formulas
  'formula-brackets': {
    severity: 'warning',
    en: '“{text}” is shown without being drawn as a formula, so write dollar signs instead of the brackets: $…$ within a line, $$…$$ for a formula on its own.',
    zh: '“{text}”不会显示为公式，请将括号改为美元符号：行内公式使用 $…$，独立公式使用 $$…$$。',
  },
  'formula-open': {
    severity: 'warning',
    en: 'The formula that starts with $$ here never ends and shows up as plain text, so add $$ after its last line, and leave no empty line inside.',
    zh: '以 $$ 开始的公式没有结尾，会显示为普通文字，请在公式最后一行之后添加 $$，中间不要留空行。',
  },
  'formula-mistake': {
    severity: 'warning',
    en: 'PRISM cannot draw the formula “{text}” and shows it in red as you wrote it, so check its brackets and commands, or write \\$ if you mean the dollar sign.',
    zh: '公式“{text}”无法显示，网页上会以红色显示原文，请检查括号和命令；如需显示美元符号，请写作 \\$。',
  },

  // Blog
  'site-address': {
    severity: 'hint',
    en: 'PRISM does not know the address of your site and leaves out sitemap.xml and the links between translations for search engines, and the RSS feed of a blog, so add url = "https://…" below [site] once you know it.',
    zh: '未设置网站地址，因此不会生成 sitemap.xml、各语言页面的对应关系和博客 RSS，请在 [site] 中添加 url = "https://…"。',
  },
  'blog-off': {
    severity: 'hint',
    en: 'This blog is switched off, because no menu entry leads to it, so add one with target = "{target}" when you want to show it.',
    zh: '此博客未启用，因为菜单中没有对应的页面，如需显示，请添加 target = "{target}" 的菜单项。',
  },
  'blog-empty': {
    severity: 'warning',
    en: 'The blog has no posts yet, so write one into a file such as {folder}/hello.md.',
    zh: '博客暂无文章，请新建文章，例如 {folder}/hello.md。',
  },
  'blog-folder': {
    severity: 'warning',
    en: '{field} has no effect in a translation, so put the translated posts into {folder}/, under the same names as the originals.',
    zh: '{field}在译文中无效，请将翻译后的文章放入 {folder}/，文件名与原文相同。',
  },
  'post-settings': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, so start each setting on a line of its own with its name, a colon and a space, such as title: "My post", and close all quotes and brackets, here and in the lines above.',
    zh: '无法解析“{text}”，每项设置应单独成行并从行首开始，名称后使用英文冒号和空格，例如 title: "我的文章"；请同时检查此行及上方几行的引号和括号是否成对。',
  },
  'post-duplicate': {
    severity: 'error',
    en: 'The setting “{text}” is already further up, so delete one of the two.',
    zh: '设置“{text}”在上方已出现，请删除其中一处。',
  },
  'post-tab': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, because a tab character stands in front of it, so use spaces instead.',
    zh: '无法解析“{text}”，因为此行使用了制表符缩进，请改用空格。',
  },
  'post-fence': {
    severity: 'error',
    en: 'The settings of this post need a line of --- above them and another one below them, so add what is missing.',
    zh: '文章设置的上方和下方均需一行 ---，请补充缺少的一行。',
  },
  'post-links': {
    severity: 'error',
    en: '{field} has to be a list, so write “- label: Code” for each link and “  url: https://…” on the line below it.',
    zh: '{field}应为列表，每个链接先写一行“- label: 代码”，下一行写“  url: https://…”。',
  },
  'link-draft': {
    severity: 'warning',
    en: '“{value}” is a draft and not on the finished site, so take the link out or publish that post too.',
    zh: '“{value}”为草稿，不包含在发布的网站中，请删除此链接，或发布该文章。',
  },
  'post-title': {
    severity: 'warning',
    en: 'The post has no title and shows its file name instead, so add a line such as title: "My post" between the --- lines at the top.',
    zh: '文章没有标题，将显示文件名，请在开头的两行 --- 之间添加标题，例如 title: "我的文章"。',
  },
  'post-date': {
    severity: 'warning',
    en: 'The post has no date that PRISM can sort by and comes last, so write one such as date: 2025-11-18 between the --- lines at the top.',
    zh: '文章没有有效日期，将排在最后，请在开头的两行 --- 之间添加日期，例如 date: 2025-11-18。',
  },
  'post-future': {
    severity: 'hint',
    en: 'This date is in the future, but the post is public already, so write draft: true if it should wait.',
    zh: '日期晚于今天，但文章已经公开，如需延后发布，请设置 draft: true。',
  },
  'post-draft-files': {
    severity: 'hint',
    en: 'Everything in public/ is on the finished site, also the files of drafts such as “{value}”, so add them later if nobody may see them yet.',
    zh: 'public/ 中的文件全部公开，包括草稿使用的“{value}”，如需保密，请在发布文章时再添加。',
  },
  'post-paper': {
    severity: 'warning',
    en: 'No paper has the key “{key}”, so take it out, or write the key that stands behind @article{ or another type in your .bib file.',
    zh: '没有引用名为“{key}”的论文，请删除，或填写 .bib 文件中 @article{ 等类型后面的引用名。',
  },
  'post-paper-misspelt': {
    severity: 'warning',
    en: 'No paper has the key “{key}”, so write “{suggestion}” if you mean that one.',
    zh: '没有引用名为“{key}”的论文，如果指的是“{suggestion}”，请改正。',
  },
  'post-same-address': {
    severity: 'warning',
    en: 'This post and {other} would have the same address, so this one is at {address} until you rename one of the files.',
    zh: '此文章与 {other} 的网址相同，暂时使用 {address}，请重命名其中一个文件。',
  },

  // Languages
  'locale-code': {
    severity: 'error',
    en: '“{locale}” is not the code of a language, so write one such as en, zh or pt-br. A name of your own can stand below [i18n.labels].',
    zh: '“{locale}”不是有效的语言代码，请使用 en、zh、pt-br 等代码。自定义名称可写入 [i18n.labels]。',
  },
  'locale-country': {
    severity: 'warning',
    en: '“{locale}” is a country and not a language, so browsers and search engines do not understand it. Write “{suggestion}” instead, and call the folder content_{suggestion}/.',
    zh: '“{locale}”是国家代码而非语言代码，浏览器和搜索引擎无法识别，请改为“{suggestion}”，并将文件夹重命名为 content_{suggestion}/。',
  },
  'locale-name': {
    severity: 'warning',
    en: 'The button for languages shows only “{locale}”, because no language with this code is known, so correct it, or write the name below [i18n.labels].',
    zh: '“{locale}”没有对应的语言名称，语言按钮仅显示此代码，请修正，或在 [i18n.labels] 中填写名称。',
  },
  'locale-default': {
    severity: 'warning',
    en: '{field} is “{value}”, which is not in the list of locales, so PRISM uses “{used}” until you add it or correct it.',
    zh: '{field}的值“{value}”不在 locales 列表中，将改用“{used}”，请补充或修正。',
  },
  'locale-folder': {
    severity: 'warning',
    en: 'The language “{locale}” has no translation, so add the folder content_{locale}/ or take it out of the locales.',
    zh: '语言“{locale}”暂无译文，请新建文件夹 content_{locale}/，或将其从 locales 中移除。',
  },

  // Papers
  'bib-duplicate-key': {
    severity: 'warning',
    en: 'The citation key {entry} is also used in line {other}, so give one of the two papers another key.',
    zh: '引用名 {entry} 与第 {other} 行重复，请修改其中一个。',
  },
  'bib-link': {
    severity: 'warning',
    en: 'The paper {entry} shows no button for {name}, because “{value}” is neither a web address nor the name of a file, so write one like https://example.com or paper.pdf.',
    zh: '论文 {entry} 不显示 {name} 按钮，因为“{value}”不是有效的网址或文件名，请使用 https://example.com 或 paper.pdf 格式。',
  },
  'bib-misspelt-field': {
    severity: 'warning',
    en: 'PRISM does not know “{found}” in the paper {entry}, so change it to “{name}” if that is what you mean.',
    zh: '论文 {entry} 中的“{found}”为未知名称，如需使用“{name}”，请修改。',
  },
  'bib-repeated-field': {
    severity: 'warning',
    en: 'The paper {entry} has “{name}” twice and only the last one counts, so delete the other.',
    zh: '论文 {entry} 中的“{name}”重复，仅最后一个有效，请删除另一个。',
  },
  'bib-missing-field': {
    severity: 'warning',
    en: 'The paper {entry} has no {name}, so add it.',
    zh: '论文 {entry} 缺少 {name}，请补充。',
  },
  'bib-year': {
    severity: 'warning',
    en: 'The paper {entry} has no year that PRISM can read and is listed without one, so add year = {2024} with the right year.',
    zh: '论文 {entry} 的年份无法识别，页面不会显示年份，请填写年份，例如 year = {2024}。',
  },
  'bib-month': {
    severity: 'warning',
    en: 'PRISM cannot read the month “{value}” of the paper {entry} and sorts it as January, so write it like jun or 6.',
    zh: '论文 {entry} 的月份“{value}”无法识别，排序时按一月处理，请使用 jun 或 6 格式。',
  },
  'bib-selected': {
    severity: 'warning',
    en: 'The paper {entry} has selected = {{value}}, which PRISM reads as “no”, so write true to show it on the home page.',
    zh: '论文 {entry} 的 selected = {{value}} 会被视为“否”，如需在首页显示，请填写 true。',
  },
  'bib-authors': {
    severity: 'warning',
    en: 'The authors of {entry} are not joined by “and”, so PRISM has to guess where a name ends. Please write them like Ada Lovelace and Alan Turing.',
    zh: '论文 {entry} 的作者之间未使用 and 分隔，识别结果可能有误，请使用 Ada Lovelace and Alan Turing 格式。',
  },
  'bib-one-author': {
    severity: 'warning',
    en: 'PRISM reads “{value}” in {entry} as the name of one author, so if there are several, join them with “and”.',
    zh: '论文 {entry} 中的“{value}”会被视为一位作者，如包含多位作者，请使用 and 分隔。',
  },
  'bib-owner': {
    severity: 'hint',
    en: 'Your name “{value}” is in none of the papers in {source}, so it does not stand out there. If they spell it in another way, add that spelling below your name, such as aliases = ["J. Liu"].',
    zh: '{source} 的论文中未找到姓名“{value}”，因此不会突出显示。如论文使用其他写法，请在姓名下方添加一行，例如 aliases = ["J. Liu"]。',
  },
  'bib-latex': {
    severity: 'warning',
    en: 'PRISM does not know the LaTeX command {command} in the {name} of {entry}, so type the character itself, such as ü or β.',
    zh: '论文 {entry} 的 {name} 包含不支持的 LaTeX 命令 {command}，请直接输入对应字符，例如 ü 或 β。',
  },
  'bib-formula': {
    severity: 'warning',
    en: 'PRISM cannot turn the formula {text} in the {name} of {entry} into text and shows it as you wrote it, so write it in a simpler way, such as $x^2$ or H$_2$O.',
    zh: '论文 {entry} 的 {name} 中的公式 {text} 无法转换为文字，会按原文显示，请使用更简单的写法，例如 $x^2$ 或 H$_2$O。',
  },
} satisfies Record<string, Rule>;

// The website leaves out what it cannot read, and shows all other papers
const bibRules: Record<BibProblemCode, Rule> = {
  'bib-stray-at': {
    severity: 'warning',
    en: '“{text}” looks like the start of a paper, but there is no { behind the type, so write it like @article{smith2024, title = {…}}.',
    zh: '“{text}”疑似论文条目的开头，但类型后缺少 {，请使用 @article{smith2024, title = {…}} 格式。',
  },
  'bib-key': {
    severity: 'warning',
    en: 'The citation key “{key}” has a space in it or after it, so take the space out and put the comma right behind the key.',
    zh: '引用名“{key}”包含空格，请删除空格，并将逗号紧跟在引用名之后。',
  },
  'bib-key-comma': {
    severity: 'warning',
    en: 'A comma is missing after the citation key {entry}, so add it.',
    zh: '引用名 {entry} 后缺少逗号，请补充。',
  },
  'bib-empty': {
    severity: 'warning',
    en: 'The paper {entry} has no fields, so fill it in or delete it.',
    zh: '论文 {entry} 没有内容，请补充或删除。',
  },
  'bib-field': {
    severity: 'warning',
    en: 'PRISM cannot read “{text}” in the paper {entry}, so write it like title = {My paper}, with a comma at the end.',
    zh: '无法解析论文 {entry} 中的“{text}”，请使用 title = {论文标题}, 格式，以逗号结尾。',
  },
  'bib-bare-value': {
    severity: 'warning',
    en: 'The {field} of {entry} needs braces, so write {field} = {{value}}.',
    zh: '论文 {entry} 的 {field} 需放在花括号中，请改为 {field} = {{value}}。',
  },
  'bib-comma': {
    severity: 'warning',
    en: 'A comma is missing after the {field} of {entry}, so add it.',
    zh: '论文 {entry} 的 {field} 后缺少逗号，请补充。',
  },
  'bib-unclosed-value': {
    severity: 'warning',
    en: 'The {field} of {entry} is not closed and hides what comes after it, so add the missing brace or quote at its end.',
    zh: '论文 {entry} 的 {field} 没有结束，后续内容也被包含在内，请在末尾补充花括号或引号。',
  },
  'bib-unclosed-entry': {
    severity: 'warning',
    en: 'The paper {entry} is not closed, so check its braces and add the missing } at its end.',
    zh: '论文 {entry} 没有结束，请检查花括号是否成对，并在末尾补充缺少的 }。',
  },
  'bib-quote': {
    severity: 'warning',
    en: 'The {field} of {entry} contains quotes inside quotes, so put the whole text into braces instead: {field} = {…}.',
    zh: '论文 {entry} 的 {field} 在引号内再次使用了引号，请改用花括号包裹全部文字：{field} = {…}。',
  },
  'bib-closed-early': {
    severity: 'warning',
    en: 'The paper {entry} ends here because of an extra brace, and the fields after it are lost, so delete that brace.',
    zh: '论文 {entry} 因多余的花括号提前结束，后续内容会丢失，请删除多余的花括号。',
  },
};

export const rules = { ...siteRules, ...bibRules };
export type IssueCode = keyof typeof rules;
