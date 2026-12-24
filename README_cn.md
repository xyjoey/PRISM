<div align="center">
  <img src="./logo.png" alt="PRISM Logo" height="100"/>
</div>

# PRISM

[English](README.md) · **中文** · [在线演示](https://prism-demo.pages.dev) · [更新日志](CHANGELOG.md)

**如果你喜欢这个项目，请给一个 Star ⭐️**

PRISM 是 **P**ortfolio & **R**esearch **I**nterface **S**ite **M**aker（作品集与研究主页生成器）的缩写。这是一个基于 Next.js、Tailwind CSS 和 TypeScript 构建的现代化、高性能个人网站模板。

PRISM 专为**研究人员、开发者和学者**量身打造，只为让你能以最优雅、最轻松的方式，向世界展示你的工作成果、学术论文和个人履历。

你也可以借助编程智能体自定义属于自己的 PRISM 版本。

![PRISM 预览](screenshot.png)

## ✨ 核心特性

*   **📄 配置驱动**：无需繁杂的代码！你只需在 `content/` 目录下编辑简单的 `TOML`、`Markdown` 和 `BibTeX` 文件即可管理全站内容。更新网站就像写文档一样简单。
*   **📚 原生 BibTeX 支持**：直接读取你的 `.bib` 文件渲染论文列表。支持按年份、类型筛选，支持搜索，甚至还能自动生成引用格式。
*   **🎨 现代美学设计**：干净清爽的响应式 UI，精心调配的衬线/无衬线字体排印，丝般顺滑的 Framer Motion 动画，以及完美支持深色模式。
*   **⚡️ 极致性能体验**：基于 Next.js 15 和 Turbopack 构建。静态导出确保了闪电般的加载速度，也让部署变得前所未有的简单。
*   **🔍 SEO 友好**：为每个页面自动动态生成元数据，让你的主页更容易被检索。
*   **🧩 灵活的动态路由**：只需新建一个配置文件，系统会自动为你处理好路由。

## 🚀 快速开始

### 前置要求

*   Node.js 22 或更高版本
    *   **重要提示**：请务必前往 [https://nodejs.org/en/download](https://nodejs.org/en/download) 手动下载并安装 Node.js。
    *   最好不要使用系统自带的包管理器安装的版本，因为它们通常较旧且可能导致兼容性问题。
*   npm, pnpm, 或 yarn

### 安装步骤

1.  **克隆仓库：**

    ```bash
    git clone https://github.com/xyjoey/PRISM.git
    cd PRISM
    ```

2.  **安装依赖：**

    ```bash
    npm install
    ```

3.  **启动开发服务器：**

    ```bash
    npm run dev
    ```

    在浏览器中打开 [http://localhost:3000](http://localhost:3000)，即可实时预览你的网站。

## 🛠️ 配置指南

所有的内容数据都存放在 `content/` 目录中，结构清晰，一目了然。

### 1. 全局站点配置 (`content/config.toml`)

在这里设置你的网站标题、作者信息、社交媒体链接以及顶部导航菜单。文件里还有一些示例：自己的链接、头像形状、页脚、界面文字和访问统计。

```toml
[site]
title = "你的名字"
description = "某某某的个人主页"
url = "https://your-website.com"

[author]
name = "你的名字"
title = "博士生 / 研究员"
# ... 其他信息

[features]
enable_likes = true # 是否开启点赞功能
```

**颜色和字体**：先选一套主题，再改想改的地方。每一行都可以不写。

```toml
[theme]
name = "classic"       # classic、paper、modern、blackboard 或 iris
accent = "#1e5aa8"     # 链接和按钮的颜色，也可以设 background 和 text
font = "georgia"       # georgia、palatino、stix、helvetica 或 atkinson
radius = "medium"      # 圆角：none、small、medium 或 large
width = "normal"       # 页面宽度：narrow、normal 或 wide
density = "normal"     # 疏密：compact、normal 或 spacious
mode = "system"        # 访客先看到的样子：system、light 或 dark
switcher = true        # 是否显示深浅色按钮

[theme.dark]           # 深色模式下用别的颜色
accent = "gold"
```

你选的颜色用在文字上时，看不清的会自动调深或调浅。其他样式可以写成 CSS，放在 `content/custom.css` 里，用到的图片和字体放在 `public/`。

### 2. 首页内容 (`content/about.toml`)

自定义首页的“关于我 (About)”、“最新动态 (News)”以及“精选论文 (Selected Publications)”板块。

### 3. 论文列表 (`content/publications.bib`)

直接从 Google Scholar、Zotero 或 Mendeley 导出你的论文列表到 `content/publications.bib`。PRISM 会自动解析并生成精美的论文页面。

你可以在 bib 文件中添加下面这些字段，自定义论文的展示效果：

| 字段 | 作用 |
| --- | --- |
| `selected = {true}` | 在首页的精选论文中显示 |
| `preview = {image.png}` | 显示 `public/papers/` 里的封面图 |
| `description = {...}` | 在期刊或会议名称下面显示一段简介 |
| `pdf`、`slides`、`video`、`code` | 添加按钮。可以填网址，也可以只填文件名：`pdf = {my-paper.pdf}` 会打开 `public/pdf/my-paper.pdf`，`slides = {talk.pdf}` 会打开 `public/slides/talk.pdf`。文件放在 `public/` 的其他文件夹时，以斜杠开头：`pdf = {/files/my-paper.pdf}` |
| `doi`、`url`、`arxiv` | 添加按钮。`eprint` 加上 `archivePrefix = {arXiv}` 也可以 |
| `status` | 用于尚未发表的论文：`accepted`（已录用）、`under-review`（审稿中）、`submitted`（已投稿）、`in-preparation`（准备中）、`draft`（草稿），也可以用你自己的文字 |

**自定义按钮**：在 `content/publications.toml` 的末尾定义一次，写上名称，需要的话再选一个图标。之后只要论文里有同名字段，就会显示这个按钮。以下面的海报为例，在论文里写 `poster = {my-poster.pdf}`，就会打开 `public/poster/my-poster.pdf`：

```toml
[[buttons]]
field = "poster"
label = "Poster"
icon = "image"   # https://v0.lucide.dev/icons 上的图标名、一个表情，或图片
```

想用自己的图片，就把它放进 `public/`，例如 `public/icons/poster.svg`，然后写 `icon = "/icons/poster.svg"`。支持 `.svg`、`.png`、`.jpg` 和 `.webp`。

把 `field` 写成 `"pdf"`、`"code"` 等，可以修改 PRISM 自带按钮的文字或图标。在 `content_<locale>/publications.toml` 里翻译时，只需写 `field` 和要改的部分。

**合作者主页**：在 `content/collaborators.toml` 里填写合作者的主页，论文中的名字就会变成链接：

```toml
[[people]]
name = "Ada Lovelace"
aliases = ["A. Lovelace"]   # 名字的其他写法，可以不填
homepage = "https://example.com"
```

大小写、重音符号以及姓和名的先后顺序都不影响匹配。如果有人重名，以文件中的第一位为准。

论文标题支持部分 BibTeX 行内格式命令，包括 `\textit{}`、`\emph{}`、`\textbf{}`、`\textsc{}`、`\textsuperscript{}` 和 `\textsubscript{}`。

### 4. 添加新页面

想增加一个“项目展示”页？很简单：
1. 在 `content/` 下新建一个 TOML 文件（例如 `content/projects.toml`）。
2. 在 `content/config.toml` 的 `navigation` 列表中把这个新页面加进去。

PRISM 支持以下几种页面类型：

*   `text`: 纯文本渲染（Markdown），非常适合用来放 **个人简历 (CV)** 或 **详细介绍 (Bio)**。
*   `card`: 卡片列表布局，适合展示 **项目 (Projects)** 或 **获奖经历 (Awards)**。卡片条目的 `content` 字段支持 Markdown。
*   `blog`: 博客，按时间列出一个文件夹里的文章，带标签和 RSS。每篇文章是 `content/blog/` 里的一个 `.md` 文件，文件名（例如 `hello-world.md`）就是网址。去掉 `content/config.toml` 里博客菜单项前面的 `#`，就能看到示例文章。RSS 和 `sitemap.xml` 需要网站地址：在 `[site]` 下面写 `url = "https://…"`。
*   `publication`: 完整的论文列表页，自带搜索和筛选器。

每个页面（包括首页）都可以加 `[[sections]]`。只由几个部分组成的页面不用写 `type`：

```toml
title = "项目"

[[sections]]
type = "cards"
title = "机器人"
columns = 2

[[sections.items]]
title = "行走机器人"
date = "2026"
content = "它会走路。"
image = "/projects/robot.jpg"
link = "https://example.com"
```

| `type` | 显示什么 |
| --- | --- |
| `markdown` | `content` 里的文字，或用 `source = "bio.md"` 指定的文件 |
| `publications` | 论文。用 `filter = "selected"`、`keywords`、`types`、`years` 和 `limit` 挑选，`view = "full"` 会加上搜索和筛选 |
| `list` | 带日期的简短条目，例如 `source = "news.toml"` |
| `cards`、`timeline`、`gallery` | `[[sections.items]]`，可以写 `title`、`subtitle`、`date`、`place`、`content`、`image`、`icon`、`link`、`links` 和 `tags`，都不是必填，但图库只显示有 `image` 的条目 |
| `posts` | 博客的最新文章。用 `tag` 和 `limit` 挑选 |
| `links` | `[[sections.links]]` 里的按钮，写 `label`、`url` 和 `icon` |
| `embed` | 你自己的 HTML，例如地图或视频，写在 `html` 里，或用 `source = "map.html"` 指定文件 |

写了 `id` 就可以直接链接到这个部分，例如 `/projects#robots`。没有内容的部分不会显示。

Markdown 里可以写表格、脚注、任务列表、带颜色的代码，以及 `$x^2$` 或 `$$…$$` 这样的公式。`![说明](/photo.jpg "图注")` 会显示带图注的图片。

### 5. 多语言支持（`content_<locale>/`）

PRISM 现已支持多语言：

*   默认语言内容放在 `content/`
*   其他语言内容放在 `content_<locale>/`（例如：`content_zh/`、`content_en/`）。
*   各语言目录保持同名文件。例如：`content/cv.md`（默认）、`content_zh/cv.md`
*   若某个语言文件缺失，PRISM 会自动回退到默认 `content/` 中的同名文件。翻译的页面文件里没写的字段，也会用 `content/` 里的。

在 `content/config.toml` 中配置多语言行为：

```toml
[i18n]
enabled = true            # 设为 false 则为单语言站点
locales = ["en", "zh"]
default_locale = "en"
mode = "auto"             # "auto"：跟随浏览器语言；"fixed"：默认使用 fixed_locale
fixed_locale = "en"
persist = true            # 记住访客选择的语言
switcher = true           # 显示语言切换按钮

[i18n.labels]
en = "English"
zh = "中文"
```

## 📦 部署上线

PRISM 针对静态部署进行了深度优化，你可以轻松将其托管在任何支持静态网站的平台上。

```bash
npm run build
```

运行上述命令后，会生成一个 `out/` 目录，这就是你网站的全部静态文件。

👉 **[点击阅读完整的部署指南](docs/deployment_cn.md)** （包含部署到 **GitHub Pages** 和 **Cloudflare Pages** 的详细教程）。

## 📂 项目结构概览

```
PRISM/
├── content/              # ✨ 用户内容区 (在此编辑 TOML, BibTeX, MD 文件)
├── public/               # 静态资源 (图片, PDF论文等)
├── src/
│   ├── app/              # Next.js App Router 核心逻辑
│   ├── components/       # React 组件库
│   ├── lib/              # 工具函数 (解析器, 配置加载器)
│   └── types/            # TypeScript 类型定义
├── next.config.ts        # Next.js 配置文件
└── tailwind.config.ts    # Tailwind CSS 配置文件
```

## 🤝 参与贡献

如果你有好的想法或发现了 Bug，欢迎提交 Pull Request 或 Issue。让我们一起把 PRISM 变得更好！

感谢 [@virgiling](https://github.com/virgiling) 贡献的 PDF 和幻灯片按钮、合作者链接和论文状态（[#16](https://github.com/xyjoey/PRISM/pull/16)）。

## 📄 开源协议

本项目遵循 MIT 开源协议 - 详情请参阅 [LICENSE](LICENSE) 文件。
