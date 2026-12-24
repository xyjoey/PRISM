[English](Updating-PRISM) · **中文**

更新会替换 PRISM 本身，带来新功能和错误修复，不会改动网站内容。如果网站运行正常，也不需要新功能，可以不更新。

本页适用于 PRISM 2。如果文件中包含 `src/` 文件夹，请参见[从旧版迁移](从旧版迁移)。

## 用在线的 PRISM Builder

在线版始终为最新版本，无需更新。打开网站的 zip 文件，点击**下载网站**，然后照常上传。

## 自己有一份 PRISM

在网站文件夹中打开终端。以下命令仅检查是否有新版本，不作任何改动：

```bash
npm run upgrade -- --check
```

以下命令安装新版本：

```bash
npm run upgrade
```

- **替换：** `engine/` 文件夹、`docs/wiki/` 中的本手册、依赖列表，以及 `AGENTS.md` 等相关文件。
- **保留：** `content/`、`content_zh/` 等翻译、`public/`、`custom/` 和 `README.md`。

更新完成后，命令会检查网站内容，并列出新功能。运行 `npm run dev` 查看网站，确认无误后提交并推送。

更新前，新版本会先在单独的文件夹中试生成网站。如果失败，不作任何改动，并说明原因。使用 git 管理的文件夹，请先提交现有修改；未使用 git 时，命令会将原有文件全部保存为 zip，例如 `before-upgrade-2.0.0.zip`。

## 已修改 PRISM 本身

更新不会丢失对 PRISM 的改动。`engine/` 和 `docs/wiki/` 中修改过的文件会被替换，原版本保存在 `my-changes/` 文件夹中。其他修改过的文件（例如工作流或 `AGENTS.md`）保持不变。命令最后会列出所有相关文件。

请逐一确认这些改动是否仍有必要。多数改动已有对应的设置，参见[全部字段](全部字段)、[自定义 CSS](主题和样式#自定义-css) 和[自定义组件](自定义组件)。通过这些方式实现的修改，更新后均会保留。

## 选择版本

```bash
npm run upgrade -- --to 2.1.0
```

所有版本及更新内容见[更新日志](https://github.com/xyjoey/PRISM/blob/main/CHANGELOG.md)。版本号的第一位变化时（例如从 2 到 3），网站内容也需要修改。

请勿使用 GitHub 的 **Sync fork > Discard commits** 更新，该操作会删除网站内容。
