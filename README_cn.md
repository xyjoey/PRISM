<div align="center">
  <img src="./engine/builder/logo.svg" alt="PRISM 标志" height="90"/>
</div>

# PRISM

[English](README.md) · **中文** · [在线演示](https://prism-demo.pages.dev) · [文档](https://github.com/xyjoey/PRISM/wiki/首页) · [更新日志](CHANGELOG.md)

**如果你喜欢这个项目，请给一个 Star ⭐️**

PRISM 根据文本文件生成学术主页，包括个人介绍、论文、动态和其他自定义页面。可在浏览器中填写表单，也可直接修改文件，或交给 AI 智能体完成。名称来自 **P**ortfolio & **R**esearch **I**nterface **S**ite **M**aker。

![用 PRISM 制作的主页，浅色和深色](docs/wiki/images/classic.webp)

## ✨ 核心特性

- **📚 用 BibTeX 管理论文**：搜索、筛选、PDF、代码和幻灯片按钮、徽章、合作者链接
- **🧩 页面由区块组成**：文字、论文、动态、卡片、时间线、图库、地图和视频
- **✍️ 可选的博客**：公式、代码、提示框、视频、标签、搜索和 RSS，文章与论文可相互关联
- **🎨 八套主题**：均包含浅色和深色模式，支持自定义颜色、字体和 CSS
- **🌍 多语言**：同一网站的多个语言版本
- **🔍 内容检查**：指出错误的文件、行号和修改方法
- **⚡️ 静态网页文件**：可免费部署到 GitHub Pages、Cloudflare 或学校的网页空间

## 🚀 快速开始

**在浏览器中。** 打开 [PRISM Builder](https://prism-builder.jialeliu.com)，填写表单，下载生成的网站。无需注册或安装，内容不会上传。

**在 GitHub 上。** 点击本页上方的 **Use this template > Create a new repository**，并在新仓库中将 **Settings > Pages > Source** 设为 **GitHub Actions**。此后每次修改 `content/` 和 `content_zh/` 中的文件，网站都会自动更新。

**在本机。** 需要 [Node.js](https://nodejs.org/zh-cn/download) 22.18 或更高版本：

```bash
git clone https://github.com/xyjoey/PRISM.git
cd PRISM
npm ci
npm run dev       # 直接修改文件，在 http://127.0.0.1:3000/ 预览
npm run builder   # 或用 PRISM Builder 编辑
```

👉 详细步骤见 Wiki 中的 **[快速开始](https://github.com/xyjoey/PRISM/wiki/快速开始)**。

## 🛠️ 两种编辑方式

两种方式修改的是相同的文件，可随时切换。

- **[用 PRISM Builder 编辑](https://github.com/xyjoey/PRISM/wiki/用-PRISM-Builder-编辑)**：填写表单，并实时预览，可在线使用，也可在本机运行。
- **[用代码编辑](https://github.com/xyjoey/PRISM/wiki/用代码编辑)**：修改 `content/` 和 `content_zh/` 中的文本文件，其中 TOML 用于设置，Markdown 用于文字，BibTeX 用于论文。面向 AI 智能体的说明见 [AGENTS.md](AGENTS.md)。

## 📦 迁移指南

`npm run migrate -- <旧网站的文件夹>` 会创建新网站，并迁移 PRISM 1 网站的内容和大部分改动，旧网站保持不变。也可在 PRISM Builder 中打开仓库的 zip 文件。完整步骤见[迁移指南](https://github.com/xyjoey/PRISM/wiki/迁移指南)。

通过 fork 创建的网站，请勿在 GitHub 上点击 **Sync fork > Discard commits**，该操作会删除网站内容。

## 📖 文档

[Wiki](https://github.com/xyjoey/PRISM/wiki/首页) 面向所有用户，无需编程基础。

- [论文](https://github.com/xyjoey/PRISM/wiki/论文)、[页面和区块](https://github.com/xyjoey/PRISM/wiki/页面和区块)、[博客](https://github.com/xyjoey/PRISM/wiki/博客)、[主题](https://github.com/xyjoey/PRISM/wiki/主题和样式)、[多语言](https://github.com/xyjoey/PRISM/wiki/多语言)、[全部字段](https://github.com/xyjoey/PRISM/wiki/全部字段)
- [发布网站](https://github.com/xyjoey/PRISM/wiki/发布网站)：GitHub Pages、Cloudflare、Netlify、Vercel 或其他网页空间
- [常见问题](https://github.com/xyjoey/PRISM/wiki/常见问题)

## 🤝 帮助和致谢

如有疑问，请在[讨论区](https://github.com/xyjoey/PRISM/discussions)提问；如发现错误，请提交 [issue](https://github.com/xyjoey/PRISM/issues)。欢迎提交 pull request。

感谢所有反馈问题和提出建议的用户，感谢 [@virgiling](https://github.com/virgiling) 贡献 PDF 和幻灯片按钮、合作者链接和论文状态（[#16](https://github.com/xyjoey/PRISM/pull/16)）。

## 📄 开源协议

本项目遵循 MIT 开源协议，详情请参阅 [LICENSE](LICENSE) 文件。
