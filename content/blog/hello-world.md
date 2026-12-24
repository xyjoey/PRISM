---
title: Hello, world
date: 2026-01-05
description: A sample post that shows what you can write.
tags: [Notes]
---

A post is a text file in `content/blog/`. Its name is its address: `hello-world.md` is at `/blog/hello-world`. The lines at the top say what it is called and when you wrote it. Add `draft: true` there while you are still writing: the preview shows the post, and the finished site leaves it out.

Two more examples: [one with a picture, a table and many formulas](/blog/time-steps-for-schroedinger), and [one with a cover, a badge and buttons](/blog/ising-in-the-browser). To start your own blog, delete all three files.

## Text

Write **bold**, *italic*, [links](https://example.com), and footnotes.[^1]

- Lists
- with several items

| Tables | Work |
|:-------|-----:|
| One    |  1.0 |
| Two    |  2.0 |

## Formulas

Between dollar signs, a formula can be part of a sentence, such as $e^{i\pi} + 1 = 0$, or stand alone:

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## Code

```python
def greet(name: str) -> str:
    return f"Hello, {name}"  # Colours follow the light and dark theme
```

[^1]: This is a footnote.
