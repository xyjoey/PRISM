<div align="center">
  <img src="./engine/builder/logo.svg" alt="PRISM 标志" height="90"/>
</div>

# PRISM

[English](README.md) · **中文** · [在线演示](https://prism-demo.pages.dev) · [文档](https://github.com/xyjoey/PRISM/wiki/首页) · [更新日志](CHANGELOG.md)

PRISM 用几个文本文件生成学术主页：你是谁、你的论文、动态，以及想要的任何页面。你可以在浏览器里填表，可以自己改文件，也可以交给 AI 助手。名称来自 **P**ortfolio & **R**esearch **I**nterface **S**ite **M**aker。

![同一个主页的八套主题，浅色和深色](docs/wiki/images/themes.webp)

- **用 BibTeX 管理论文**：搜索、筛选、PDF、代码和幻灯片按钮、徽章、合作者链接
- **页面由区块组成**：文字、论文、动态、卡片、时间线、图库、地图和视频
- **可选的博客**：公式、代码高亮、标签和 RSS
- **八套主题**，都有浅色和深色，也可以用自己的颜色、字体和 CSS
- **多种语言**并存
- **内容检查**：指出错误在哪个文件、哪一行、该怎么改
- **结果是普通的网页文件**，可以免费放在 GitHub Pages、Cloudflare 或学校的网页空间

## 开始使用

**在浏览器里。** 打开 [PRISM Builder](https://prism-builder.jialeliu.com)，填好表单，下载做好的网站。不用注册，也不用安装。

**在 GitHub 上。** 点本页上方的 **Use this template > Create a new repository**。在新仓库里把 **Settings > Pages > Source** 设为 **GitHub Actions**。以后只要修改 `content/` 里的文件，网站就会自动更新。

**在自己的电脑上。** 需要 [Node.js](https://nodejs.org/zh-cn/download) 22.18 或更新的版本：

```bash
git clone https://github.com/xyjoey/PRISM.git
cd PRISM
npm ci
npm run builder   # 在浏览器里编辑
npm run dev       # 或者自己改文件，在 http://127.0.0.1:3000/ 看效果
```

[快速开始](https://github.com/xyjoey/PRISM/wiki/快速开始)一步一步介绍这三种方法。

## 文档

[Wiki](https://github.com/xyjoey/PRISM/wiki/首页) 是写给不会编程的人看的。

- [文件和命令](https://github.com/xyjoey/PRISM/wiki/文件和命令)、[论文](https://github.com/xyjoey/PRISM/wiki/论文)、[页面和区块](https://github.com/xyjoey/PRISM/wiki/页面和区块)、[主题](https://github.com/xyjoey/PRISM/wiki/主题和样式)、[多语言](https://github.com/xyjoey/PRISM/wiki/多语言)、[全部字段](https://github.com/xyjoey/PRISM/wiki/全部字段)
- [发布网站](https://github.com/xyjoey/PRISM/wiki/发布网站)：GitHub Pages、Cloudflare、Netlify、Vercel 或自己的网页空间
- [常见问题](https://github.com/xyjoey/PRISM/wiki/常见问题)

给 AI 助手的说明在 [AGENTS.md](AGENTS.md)。

## 从 PRISM 1 到 PRISM 2

`npm run migrate -- <旧网站的文件夹>` 会生成一个新网站，带上你的内容和大部分改动，旧网站原样不动。在 PRISM Builder 里打开仓库的 zip 也可以。详见[从旧版迁移](https://github.com/xyjoey/PRISM/wiki/从旧版迁移)。

如果你的网站是 fork 来的，不要在 GitHub 上点 **Sync fork > Discard commits**，那会删掉你的内容。

## 帮助和致谢

有问题请到[讨论区](https://github.com/xyjoey/PRISM/discussions)提问，发现错误请开 [issue](https://github.com/xyjoey/PRISM/issues)，也欢迎 pull request。

感谢所有反馈问题和提出建议的人，感谢 [@virgiling](https://github.com/virgiling) 贡献 PDF 和幻灯片按钮、合作者链接和论文状态（[#16](https://github.com/xyjoey/PRISM/pull/16)）。

如果 PRISM 对你有用，点个 Star 能让更多人看到它。PRISM 是自由软件，采用 [MIT 许可证](LICENSE)。
