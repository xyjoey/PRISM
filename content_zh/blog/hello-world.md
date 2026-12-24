---
title: 你好，世界
description: 一篇示例文章，展示可以写哪些内容。
tags: [笔记]
---

每篇文章是 `content_zh/blog/` 中的一个文本文件，文件名即网址的最后一段：`hello-world.md` 的网址以 `/blog/hello-world` 结尾。翻译与 `content/blog/` 中的原文同名，未填写的设置（如日期）沿用原文。未完成的文章可在开头加上 `draft: true`，仅在预览中显示。

另有两篇示例：[一篇含图片、表格和大量公式](/blog/time-steps-for-schroedinger)，[一篇含封面、徽章和按钮](/blog/ising-in-the-browser)。后者只有英文，中文页面会显示说明。开始写博客前，请删除这三篇示例。

## 文字

可以写**粗体**、*斜体*、[链接](https://example.com)和脚注。[^1]

- 列表
- 可以有好几项

| 表格 | 数值 |
|:-----|-----:|
| 一   |  1.0 |
| 二   |  2.0 |

## 公式

美元符号之间是公式，可以写在句子里，例如 $e^{i\pi} + 1 = 0$，也可以单独成行：

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## 代码

```python
def greet(name: str) -> str:
    return f"你好，{name}"  # 颜色跟随浅色和深色主题
```

[^1]: 这是一条脚注。
