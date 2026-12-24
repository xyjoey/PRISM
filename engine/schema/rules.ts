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
    zh: '缺少这个文件，而每个网站都需要它，请从 PRISM 模板里复制一份。',
  },
  'toml-syntax': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, so check that text is in quotes and that every bracket is closed, here and in the lines above.',
    zh: '读不懂“{text}”，请检查这一行和它上面几行：文字要放在引号里，括号要成对。',
  },
  'toml-open-text': {
    severity: 'error',
    en: 'The quotes in “{text}” do not come in pairs, so add the missing one, or put text with an apostrophe into double quotes.',
    zh: '“{text}”里的引号没有成对，请补上缺少的引号；文字里有撇号时请用双引号括起来。',
  },
  'toml-quotes': {
    severity: 'error',
    en: 'PRISM cannot read “{text}” because of curly quotes or full-width signs, so type plain " , = and [ ] instead.',
    zh: '“{text}”里有弯引号或全角符号，请改成英文半角的 " , = 和 [ ]。',
  },
  'toml-backslash': {
    severity: 'error',
    en: 'PRISM cannot read the backslash in “{text}”, so write it twice (\\\\) or use single quotes around the text.',
    zh: '读不懂“{text}”里的反斜杠，请写两遍（\\\\），或者把文字放在单引号里。',
  },
  'toml-duplicate': {
    severity: 'error',
    en: '“{text}” was already used above, so delete one of the two.',
    zh: '“{text}”在上面已经出现过，请删掉其中一处。',
  },
  'toml-duplicate-block': {
    severity: 'error',
    en: 'The block {text} is already further up, so move the lines below this one to the end of that block, and delete this line.',
    zh: '上面已经有 {text} 这个块，请把这一行下面的内容移到那个块的末尾，再删掉这一行。',
  },
  'encoding': {
    severity: 'warning',
    en: 'Some characters are garbled, so open the original file and save it as “UTF-8”.',
    zh: '有些文字是乱码，请打开原来的文件，另存为“UTF-8”。',
  },
  'unused-file': {
    severity: 'hint',
    en: 'Nothing on the site uses this file, so add it to the menu or to a page, or delete it.',
    zh: '网站上没有地方用到这个文件，请把它加到菜单或页面里，或者删掉。',
  },
  'unused-folder': {
    severity: 'warning',
    en: 'The folder {folder}/ is not used, so add “{locale}” to the locales in [i18n] and set enabled = true, or delete the folder.',
    zh: '文件夹 {folder}/ 没有用到，请在 [i18n] 的 locales 里加上“{locale}”并写 enabled = true，或者删掉这个文件夹。',
  },
  'folder-name': {
    severity: 'error',
    en: 'PRISM does not find the folder {folder}/, so rename it to {expected}/.',
    zh: 'PRISM 找不到文件夹 {folder}/，请把它改名为 {expected}/。',
  },
  'large-file': {
    severity: 'warning',
    en: 'The file has {size} MB, but GitHub’s upload page and Cloudflare Pages accept at most 25 MB, so make it smaller.',
    zh: '文件有 {size} MB，而 GitHub 网页上传和 Cloudflare Pages 最多接受 25 MB，请把它变小。',
  },
  'template-text': {
    severity: 'hint',
    en: '“{text}” is still the example text of the template, so replace it with your own or delete it.',
    zh: '“{text}”还是模板里的示例，请换成你自己的内容或删掉。',
  },

  // Fields
  'missing-field': {
    severity: 'error',
    en: '{field} is missing, so add it.',
    zh: '{field}还没有写，请补上。',
  },
  'missing-block': {
    severity: 'error',
    en: 'The part {block} is missing and no page can be built without it, so add it.',
    zh: '缺少 {block} 这一部分，没有它就生成不了网页，请补上。',
  },
  'expects-text': {
    severity: 'error',
    en: '{field} has to be one text in quotes, such as "Some text".',
    zh: '{field}要写成一段带引号的文字，例如 "文字"。',
  },
  'expects-one-text': {
    severity: 'warning',
    en: '{field} is a list, whose parts are shown without a space between them, so write it as one text in quotes.',
    zh: '{field}写成了列表，各部分会连在一起显示，中间没有空格，请写成一段带引号的文字。',
  },
  'expects-one-value': {
    severity: 'error',
    en: '{field} holds several values in brackets, but only one fits here, so write just that one.',
    zh: '{field}用括号写了多个值，而这里只能写一个，请只留一个。',
  },
  'expects-list': {
    severity: 'error',
    en: '{field} has to be a list in brackets, such as ["One", "Two"].',
    zh: '{field}要写成方括号里的列表，例如 ["一", "二"]。',
  },
  'expects-blocks': {
    severity: 'error',
    en: '{field} has to be a list whose items each start with a line [[{name}]] in double brackets.',
    zh: '{field}要写成列表，每一项都用双方括号的 [[{name}]] 一行开头。',
  },
  'expects-table': {
    severity: 'error',
    en: '{field} has to be a block of its own that starts with a line [{name}].',
    zh: '{field}要单独成一段，用 [{name}] 一行开头。',
  },
  'expects-switch': {
    severity: 'warning',
    en: '{field} has to be true or false without quotes.',
    zh: '{field}只能写 true 或 false，不带引号。',
  },
  'expects-number': {
    severity: 'warning',
    en: '{field} has to be a number without quotes, such as 5.',
    zh: '{field}要写成不带引号的数字，例如 5。',
  },
  'list-name': {
    severity: 'error',
    en: 'The [[{found}]] items are not shown, because the list has to be called [[{expected}]] here, so rename them.',
    zh: '[[{found}]] 的内容不会显示，这里的列表要叫 [[{expected}]]，请改名。',
  },
  'unknown-value': {
    severity: 'warning',
    en: '{field} is “{value}”, but PRISM only knows {allowed}, so choose one of these.',
    zh: '{field}写的是“{value}”，而 PRISM 只认识 {allowed}，请从中选一个。',
  },
  'unknown-field': {
    severity: 'warning',
    en: 'PRISM does not know {field} and does not show it, so delete it if you do not need it yourself.',
    zh: '{field}不会显示，因为 PRISM 不认识它，自己用不到的话可以删掉。',
  },
  'misplaced-field': {
    severity: 'warning',
    en: '{field} has no effect there, because it is a setting of the whole page, so move it to the top of the file, above the first line in square brackets.',
    zh: '{field}写在这里不起作用，因为它是整个页面的设置，请把它移到文件开头，放在第一个带方括号的行之前。',
  },
  'misspelt-field': {
    severity: 'warning',
    en: 'PRISM does not know {field}, so change it to “{suggestion}” if that is what you mean.',
    zh: '{field}是 PRISM 不认识的名称，如果你想写的是“{suggestion}”，请改过来。',
  },
  'moved-field': {
    severity: 'warning',
    en: '{field} is not shown on the site, so move it to {place}.',
    zh: '{field}不会显示在网站上，请移到 {place} 里。',
  },
  'default-only': {
    severity: 'warning',
    en: '{field} has no effect in a translation, so set it in content/config.toml.',
    zh: '{field}写在翻译里不起作用，请写在 content/config.toml 里。',
  },
  'email': {
    severity: 'warning',
    en: '{field} is “{value}”, which does not look like an e-mail address, so check it.',
    zh: '{field}是“{value}”，不像邮箱地址，请检查一下。',
  },
  'color': {
    severity: 'warning',
    en: '{field} is “{value}”, which PRISM cannot read as a colour, so write it like "#1e5aa8", or leave it out to get the colour of the theme.',
    zh: '{field}是“{value}”，PRISM 认不出这个颜色，请写成 "#1e5aa8" 这样，或者删掉它，改用主题的颜色。',
  },
  'web-address': {
    severity: 'warning',
    en: 'The link “{value}” does not lead anywhere, so write the full address with https:// in front.',
    zh: '链接“{value}”点了打不开，请写完整的网址，以 https:// 开头。',
  },
  'date': {
    severity: 'warning',
    en: '{field} is “{value}”, which is not a clear date, so write it like 2025-11 or November 2025.',
    zh: '{field}是“{value}”，看不出是什么日期，请写成 2025-11 或 2025年11月 这样。',
  },

  // Menu and pages
  'page-missing': {
    severity: 'error',
    en: 'The menu entry “{title}” leads to a page that does not exist, so create {page} or delete the entry.',
    zh: '菜单里的“{title}”指向的页面不存在，请新建 {page}，或者删掉这个菜单项。',
  },
  'page-similar': {
    severity: 'error',
    en: 'The menu entry “{title}” leads to a page that does not exist, so change its target to “{suggestion}” or create {page}.',
    zh: '菜单里的“{title}”指向的页面不存在，请把 target 改成“{suggestion}”，或者新建 {page}。',
  },
  'page-translation-only': {
    severity: 'warning',
    en: 'The page “{title}” exists only as {page}, so visitors in other languages see that version until you add content/{name}.',
    zh: '页面“{title}”只有 {page}，其他语言的访客也会看到它，请补上 content/{name}。',
  },
  'page-not-built': {
    severity: 'error',
    en: 'The menu entry “{title}” leads nowhere, because only pages in the menu of content/config.toml are built, so add one with target = "{target}" there.',
    zh: '菜单里的“{title}”点了打不开，因为只有 content/config.toml 的菜单里有的页面才会生成，请在那里也加一个 target = "{target}" 的菜单项。',
  },
  'page-kind': {
    severity: 'error',
    en: 'The menu entry “{title}” leads nowhere, because pages of this site need type = "page", so write that here.',
    zh: '菜单里的“{title}”点了打不开，因为本站页面的 type 必须是 "page"，请在这里改过来。',
  },
  'page-address': {
    severity: 'error',
    en: 'The menu entry “{title}” leads to {href}, but its page is at {expected}, so write href = "{expected}".',
    zh: '菜单里的“{title}”指向 {href}，而它的页面在 {expected}，请写成 href = "{expected}"。',
  },
  'address-sign': {
    severity: 'error',
    en: 'No link can lead to the page “{title}”, because its name has the sign {sign} in it, so give it another file name and target.',
    zh: '页面“{title}”的名字里有 {sign}，这样的网址打不开，请给它换一个文件名和 target。',
  },
  'address-reserved': {
    severity: 'error',
    en: 'PRISM needs the address /{address} itself, so give the page “{title}” another file name and target.',
    zh: 'PRISM 自己要用 /{address} 这个网址，请给页面“{title}”换一个文件名和 target。',
  },
  'address-language': {
    severity: 'error',
    en: 'The page “{title}” cannot be at /{locale}/, because the pages in the language “{locale}” are there, so give it another file name and target.',
    zh: '页面“{title}”不能放在 /{locale}/，因为那里是“{locale}”语言的页面，请给它换一个文件名和 target。',
  },
  'language-folder': {
    severity: 'warning',
    en: 'The pages in the language “{locale}” are at /{locale}/ and can replace your files in {folder}, so give {folder} another name.',
    zh: '“{locale}”语言的页面都在 /{locale}/ 下面，可能会盖掉你放在 {folder} 里的文件，请给 {folder} 改名。',
  },
  'address-taken': {
    severity: 'error',
    en: 'The pages “{title}” and “{other}” have the same address /{address}, so give one of them another file name and target.',
    zh: '页面“{title}”和“{other}”的网址都是 /{address}，请给其中一个换一个文件名和 target。',
  },
  'address-file': {
    severity: 'error',
    en: 'The page “{title}” and your file {found} have the same address, so rename one of them.',
    zh: '页面“{title}”和你自己的文件 {found} 网址相同，请给其中一个改名。',
  },
  'address-public': {
    severity: 'warning',
    en: 'The page “{title}” replaces your file {found} at the same address, so rename one of them.',
    zh: '页面“{title}”会盖掉同一网址上你自己的文件 {found}，请给其中一个改名。',
  },
  'page-type': {
    severity: 'error',
    en: 'The page stays empty because its type is “{value}”, so write one of {allowed}.',
    zh: '这个页面不会显示内容，因为它的 type 是“{value}”，请改成 {allowed} 之一。',
  },
  'page-type-missing': {
    severity: 'error',
    en: 'The page stays empty because it has no type, so add a first line such as type = "text", with one of {allowed}.',
    zh: '这个页面没有写 type，不会显示内容，请在第一行加上 type = "text" 这样的一行，可选 {allowed}。',
  },
  'home-type': {
    severity: 'error',
    en: 'The home page shows only sections, so write type = "about" here and give this content a page of its own.',
    zh: '首页只显示区块，请在这里写 type = "about"，并把这些内容放到单独的页面里。',
  },
  'section-type': {
    severity: 'error',
    en: '{field} is “{value}”, so this section is not shown until you write one of {allowed}.',
    zh: '{field}是“{value}”，这个区块不会显示，请改成 {allowed} 之一。',
  },
  'source-missing': {
    severity: 'error',
    en: '{field} names a file that does not exist, so create content/{value} or correct the name.',
    zh: '{field}指向的文件不存在，请新建 content/{value}，或者改正文件名。',
  },
  'source-similar': {
    severity: 'error',
    en: '{field} names a file that does not exist, so write “{suggestion}” instead of “{value}”.',
    zh: '{field}指向的文件不存在，请把“{value}”改成“{suggestion}”。',
  },
  'source-kind': {
    severity: 'error',
    en: '{field} names a file that a “{type}” section cannot read, so name one with another ending ({allowed}) instead of “{value}”.',
    zh: '“{type}”区块读不了{field}写的“{value}”，请换成其他后缀（{allowed}）的文件。',
  },
  'component-missing': {
    severity: 'error',
    en: '{field} names a component that does not exist, so create custom/sections/{name}.tsx or correct the name.',
    zh: '{field}指向的组件不存在，请新建 custom/sections/{name}.tsx，或者改正名称。',
  },
  'component-similar': {
    severity: 'error',
    en: '{field} names a component that does not exist, so write “{suggestion}” instead of “{value}”.',
    zh: '{field}指向的组件不存在，请把“{value}”改成“{suggestion}”。',
  },
  'css-place': {
    severity: 'warning',
    en: 'This file has no effect, because PRISM reads your own CSS only from content/, so move its styles into content/{name}.',
    zh: '这个文件不起作用，因为 PRISM 只读取 content/ 里的自定义 CSS，请把里面的样式移到 content/{name}。',
  },
  'section-field': {
    severity: 'warning',
    en: '{field} changes nothing, because sections of type “{type}” do not use it.',
    zh: '{field}不起作用，因为“{type}”类型的区块用不到它。',
  },
  'gallery-picture': {
    severity: 'warning',
    en: 'This entry is not shown, because a gallery only shows pictures, so give it an “image”, or delete it.',
    zh: '这一项不会显示，因为“gallery”区块只显示图片，请给它写上“image”，或者删掉它。',
  },
  'section-empty': {
    severity: 'warning',
    en: 'This section shows nothing, because it has no content, so add one of {fields}, or delete it.',
    zh: '这个区块没有内容，不会显示，请写上 {fields} 中的一个，或者删掉它。',
  },
  'section-no-blog': {
    severity: 'warning',
    en: 'This section shows nothing, because the menu has no blog, so add a page of type “blog” to the menu, or delete the section.',
    zh: '这个区块不会显示，因为菜单里没有博客，请在菜单里加上“blog”类型的页面，或者删掉这个区块。',
  },
  'no-slash': {
    severity: 'warning',
    en: '{field} is “{value}”, which does not work on every page, so write it with a slash in front: “{suggestion}”.',
    zh: '{field}是“{value}”，在有些页面上不起作用，请在前面加上斜杠：“{suggestion}”。',
  },
  'public-missing': {
    severity: 'warning',
    en: '“{value}” does not exist, so put the file into public/ or correct the path.',
    zh: '“{value}”不存在，请把文件放到 public/ 里，或者改正路径。',
  },
  'public-similar': {
    severity: 'warning',
    en: '“{value}” does not exist, so write “{suggestion}” if that is the file you mean.',
    zh: '“{value}”不存在，如果你指的是“{suggestion}”，请改过来。',
  },

  'public-path': {
    severity: 'warning',
    en: '“{value}” does not lead to a file, so put the file into public/ and write its path from there with a slash in front, such as “{suggestion}”.',
    zh: '“{value}”没有对应的文件，请把文件放到 public/ 里，并写从那里开始的路径，前面加斜杠，例如“{suggestion}”。',
  },

  // Formulas
  'formula-open': {
    severity: 'warning',
    en: 'The formula that starts with $$ here never ends and shows up as plain text, so add $$ after its last line, and leave no empty line inside.',
    zh: '这里用 $$ 开始的公式没有结尾，会显示成普通文字，请在它最后一行后面加上 $$，中间不要有空行。',
  },
  'formula-mistake': {
    severity: 'warning',
    en: 'PRISM cannot draw the formula “{text}” and shows it in red as you wrote it, so check its brackets and commands, or write \\$ if you mean the dollar sign.',
    zh: '画不出公式“{text}”，网页上会用红色显示原文，请检查它的括号和命令；如果只是美元符号，请写成 \\$。',
  },

  // Blog
  'site-address': {
    severity: 'hint',
    en: 'PRISM does not know the address of your site and leaves out sitemap.xml and the links between translations for search engines, and the RSS feed of a blog, so add url = "https://…" below [site] once you know it.',
    zh: 'PRISM 不知道网站的地址，所以不生成给搜索引擎的 sitemap.xml 和各语言页面的对应关系，也不生成博客的 RSS，知道地址后请在 [site] 下面加上 url = "https://…"。',
  },
  'blog-off': {
    severity: 'hint',
    en: 'This blog is switched off, because no menu entry leads to it, so add one with target = "{target}" when you want to show it.',
    zh: '这个博客没有打开，因为菜单里没有它，想显示时请加一个 target = "{target}" 的菜单项。',
  },
  'blog-empty': {
    severity: 'warning',
    en: 'The blog has no posts yet, so write one into a file such as {folder}/hello.md.',
    zh: '博客里还没有文章，请新建一篇，例如 {folder}/hello.md。',
  },
  'blog-folder': {
    severity: 'warning',
    en: '{field} has no effect in a translation, so put the translated posts into {folder}/, under the same names as the originals.',
    zh: '{field}写在翻译里不起作用，请把翻译好的文章放到 {folder}/ 里，文件名和原文相同。',
  },
  'post-settings': {
    severity: 'error',
    en: 'PRISM cannot read “{text}”, so start each setting on a line of its own with its name, a colon and a space, such as title: "My post", and close all quotes and brackets, here and in the lines above.',
    zh: '读不懂“{text}”，请让每项设置单独成行、从行首写起，名称后面用英文冒号加一个空格，例如 title: "我的文章"；这一行和上面几行的引号、括号都要成对。',
  },
  'post-fence': {
    severity: 'error',
    en: 'The settings of this post need a line of --- above them and another one below them, so add what is missing.',
    zh: '文章的设置上面和下面都要有一行 ---，请补上缺少的那一行。',
  },
  'post-links': {
    severity: 'error',
    en: '{field} has to be a list, so write “- label: Code” for each link and “  url: https://…” on the line below it.',
    zh: '{field}要写成列表：每个链接先写一行“- label: 代码”，下一行写“  url: https://…”。',
  },
  'link-draft': {
    severity: 'warning',
    en: '“{value}” is a draft and not on the finished site, so take the link out or publish that post too.',
    zh: '“{value}”还是草稿，发布的网站里没有它，请去掉这个链接，或者也发布那篇文章。',
  },
  'post-title': {
    severity: 'warning',
    en: 'The post has no title and shows its file name instead, so add a line such as title: "My post" between the --- lines at the top.',
    zh: '这篇文章没有标题，会显示文件名，请在开头的两行 --- 之间加上 title: "我的文章" 这样的一行。',
  },
  'post-date': {
    severity: 'warning',
    en: 'The post has no date that PRISM can sort by and comes last, so write one such as date: 2025-11-18 between the --- lines at the top.',
    zh: '这篇文章没有能用来排序的日期，会排在最后，请在开头的两行 --- 之间写上 date: 2025-11-18 这样的日期。',
  },
  'post-same-address': {
    severity: 'warning',
    en: 'This post and {other} would have the same address, so this one is at {address} until you rename one of the files.',
    zh: '这篇文章和 {other} 的网址会相同，所以它暂时在 {address}，请给其中一个文件改名。',
  },

  // Languages
  'locale-code': {
    severity: 'error',
    en: '“{locale}” is not the code of a language, so write one such as en, zh or pt-br, and put its name below [i18n.labels].',
    zh: '“{locale}”不是语言代码，请写 en、zh、pt-br 这样的代码，语言的名字写在 [i18n.labels] 下面。',
  },
  'locale-default': {
    severity: 'warning',
    en: '{field} is “{value}”, which is not in the list of locales, so PRISM uses “{used}” until you add it or correct it.',
    zh: '{field}是“{value}”，但它不在 locales 列表里，所以会改用“{used}”，请补上或改正。',
  },
  'locale-folder': {
    severity: 'warning',
    en: 'The language “{locale}” has no translation, so add the folder content_{locale}/ or take it out of the locales.',
    zh: '语言“{locale}”还没有翻译，请新建文件夹 content_{locale}/，或者把它从 locales 里去掉。',
  },

  // Papers
  'bib-duplicate-key': {
    severity: 'warning',
    en: 'The citation key {entry} is also used in line {other}, so give one of the two papers another key.',
    zh: '引用名 {entry} 在第 {other} 行已经用过，请给其中一篇论文换一个。',
  },
  'bib-link': {
    severity: 'warning',
    en: 'The paper {entry} shows no button for {name}, because “{value}” is neither a web address nor the name of a file, so write one like https://example.com or paper.pdf.',
    zh: '论文 {entry} 没有显示 {name} 按钮，因为“{value}”既不是网址也不是文件名，请写成 https://example.com 或 paper.pdf 这样。',
  },
  'bib-misspelt-field': {
    severity: 'warning',
    en: 'PRISM does not know “{found}” in the paper {entry}, so change it to “{name}” if that is what you mean.',
    zh: 'PRISM 不认识论文 {entry} 里的“{found}”，如果你想写的是“{name}”，请改过来。',
  },
  'bib-repeated-field': {
    severity: 'warning',
    en: 'The paper {entry} has “{name}” twice and only the last one counts, so delete the other.',
    zh: '论文 {entry} 写了两次“{name}”，只有最后一个有效，请删掉另一个。',
  },
  'bib-missing-field': {
    severity: 'warning',
    en: 'The paper {entry} has no {name}, so add it.',
    zh: '论文 {entry} 没有 {name}，请补上。',
  },
  'bib-year': {
    severity: 'warning',
    en: 'The paper {entry} has no year that PRISM can read and is listed without one, so add year = {2024} with the right year.',
    zh: '读不出论文 {entry} 的年份，页面上不会显示年份，请加上 year = {2024} 这样的一行，填对年份。',
  },
  'bib-month': {
    severity: 'warning',
    en: 'PRISM cannot read the month “{value}” of the paper {entry} and sorts it as January, so write it like jun or 6.',
    zh: '读不出论文 {entry} 的月份“{value}”，排序时会当成一月，请写成 jun 或 6 这样。',
  },
  'bib-selected': {
    severity: 'warning',
    en: 'The paper {entry} has selected = {{value}}, which PRISM reads as “no”, so write true to show it on the home page.',
    zh: '论文 {entry} 写的是 selected = {{value}}，会被当成“否”，要显示在首页请写 true。',
  },
  'bib-authors': {
    severity: 'warning',
    en: 'The authors of {entry} are not joined by “and”, so PRISM has to guess where a name ends. Please write them like Ada Lovelace and Alan Turing.',
    zh: '论文 {entry} 的作者之间没有用 “and” 隔开，PRISM 只能猜测，请写成 Ada Lovelace and Alan Turing 这样。',
  },
  'bib-one-author': {
    severity: 'warning',
    en: 'PRISM reads “{value}” in {entry} as the name of one author, so if there are several, join them with “and”.',
    zh: '论文 {entry} 里的“{value}”会被当成一位作者，如果是几位，请用 “and” 隔开。',
  },
  'bib-owner': {
    severity: 'hint',
    en: 'Your name “{value}” is in none of the papers in {source}, so it does not stand out there. If they spell it in another way, add that spelling below your name, such as aliases = ["J. Liu"].',
    zh: '{source} 的论文里没有找到你的名字“{value}”，所以不会突出显示。如果论文里是另一种写法，请在名字下面加一行，例如 aliases = ["J. Liu"]。',
  },
  'bib-latex': {
    severity: 'warning',
    en: 'PRISM does not know the LaTeX command {command} in the {name} of {entry}, so type the character itself, such as ü or β.',
    zh: 'PRISM 不认识论文 {entry} 的 {name} 里的 LaTeX 命令 {command}，请直接输入那个字符，例如 ü 或 β。',
  },
} satisfies Record<string, Rule>;

// The website leaves out what it cannot read, and shows all other papers
const bibRules: Record<BibProblemCode, Rule> = {
  'bib-stray-at': {
    severity: 'warning',
    en: '“{text}” looks like the start of a paper, but there is no { behind the type, so write it like @article{smith2024, title = {…}}.',
    zh: '“{text}”看起来是一篇论文的开头，但类型后面没有 {，请写成 @article{smith2024, title = {…}} 这样。',
  },
  'bib-key': {
    severity: 'warning',
    en: 'The citation key “{key}” has a space in it or after it, so take the space out and put the comma right behind the key.',
    zh: '引用名“{key}”中间或后面有空格，请去掉空格，让逗号紧跟在后面。',
  },
  'bib-key-comma': {
    severity: 'warning',
    en: 'A comma is missing after the citation key {entry}, so add it.',
    zh: '引用名 {entry} 后面少了一个逗号，请补上。',
  },
  'bib-empty': {
    severity: 'warning',
    en: 'The paper {entry} has no fields, so fill it in or delete it.',
    zh: '论文 {entry} 没有任何内容，请补全或删掉。',
  },
  'bib-field': {
    severity: 'warning',
    en: 'PRISM cannot read “{text}” in the paper {entry}, so write it like title = {My paper}, with a comma at the end.',
    zh: '读不懂论文 {entry} 里的“{text}”，请写成 title = {论文标题}, 这样，以逗号结尾。',
  },
  'bib-bare-value': {
    severity: 'warning',
    en: 'The {field} of {entry} needs braces, so write {field} = {{value}}.',
    zh: '论文 {entry} 的 {field} 要放在花括号里，请写成 {field} = {{value}}。',
  },
  'bib-comma': {
    severity: 'warning',
    en: 'A comma is missing after the {field} of {entry}, so add it.',
    zh: '论文 {entry} 的 {field} 后面少了一个逗号，请补上。',
  },
  'bib-unclosed-value': {
    severity: 'warning',
    en: 'The {field} of {entry} is not closed and hides what comes after it, so add the missing brace or quote at its end.',
    zh: '论文 {entry} 的 {field} 没有结束，把后面的内容也吞掉了，请在它末尾补上花括号或引号。',
  },
  'bib-unclosed-entry': {
    severity: 'warning',
    en: 'The paper {entry} is not closed, so check its braces and add the missing } at its end.',
    zh: '论文 {entry} 没有结束，请检查花括号是否成对，并在末尾补上缺少的 }。',
  },
  'bib-quote': {
    severity: 'warning',
    en: 'The {field} of {entry} contains quotes inside quotes, so put the whole text into braces instead: {field} = {…}.',
    zh: '论文 {entry} 的 {field} 在引号里又用了引号，请改用花括号括住全部文字：{field} = {…}。',
  },
  'bib-closed-early': {
    severity: 'warning',
    en: 'The paper {entry} ends here because of an extra brace, and the fields after it are lost, so delete that brace.',
    zh: '论文 {entry} 在这里就结束了，因为多了一个花括号，后面的内容会丢失，请删掉多余的花括号。',
  },
};

export const rules = { ...siteRules, ...bibRules };
export type IssueCode = keyof typeof rules;
