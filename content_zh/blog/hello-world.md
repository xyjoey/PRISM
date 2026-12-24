---
title: 你好，世界
description: 一篇示例文章，展示可以写哪些内容。
tags: [笔记]
---

一篇文章就是 `content_zh/blog/` 里的一个文本文件。文件名就是网址的最后一段：`hello-world.md` 的网址以 `/blog/hello-world` 结尾。**翻译：**和 `content/blog/` 里的原文用同一个文件名，没写的设置（例如日期）沿用原文。还没写完时，在开头加上 `draft: true`，这样只有预览里看得到。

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
