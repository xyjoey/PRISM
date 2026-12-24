---
title: 你好，世界
description: 一篇示例文章，展示可以写哪些内容。
tags: [笔记]
---

每篇文章是 `content_zh/blog/` 中的一个文本文件，文件名即网址的最后一段：`hello-world.md` 的网址以 `/blog/hello-world` 结尾。翻译与 `content/blog/` 中的原文同名，未填写的设置（如日期）沿用原文。未完成的文章可在开头加上 `draft: true`，仅在预览中显示。

另有两篇示例：[一篇含公式、表格和关联论文](/blog/time-steps-for-schroedinger)，[一篇含封面、徽章和按钮](/blog/ising-in-the-browser)。后者只有英文，中文页面会显示说明。开始写博客前，请删除这三篇示例。

## 文字

可以写**粗体**、*强调*、[链接](https://example.com)和脚注。[^1]

- 列表
- 任务清单：
  - [x] 写第一篇文章
  - [ ] 写第二篇文章

表 1：紧邻表格的一段文字显示为表格标题。

| 表格 | 数值 |
|:-----|-----:|
| 一   |  1.0 |
| 二   |  2.0 |

## 提示框

> [!NOTE]
> 以 `[!NOTE]` 开头的引用显示为提示框，另有提示、警告、定理等多种类型。

> [!TIP]- 默认折叠的提示框
> 写法为 `[!TIP]-`，即在末尾加上短横。

## 公式

美元符号之间是公式，可以写在句子里，例如 $e^{i\pi} + 1 = 0$，也可以单独成行：

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## 代码

```python title="greet.py"
def greet(name: str) -> str:
    return f"你好，{name}"  # 颜色跟随浅色和深色主题
```

## 图片和视频

同一段中的多张图片并排显示，点击后放大。

![双缝后的明暗条纹](/gallery/double-slit.webp "双缝后的波") ![黑金相间的岛屿](/gallery/stochastic-allen-cahn.webp "带噪声的两相")

视频网址单独成段，即显示为视频。访客点击播放之前，页面不会连接 YouTube。

https://www.youtube.com/watch?v=aqz-KE-bpKQ

[^1]: 这是一条脚注。
