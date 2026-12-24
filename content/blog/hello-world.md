---
title: Hello, world
date: 2026-01-05
description: A sample post that shows what you can write.
tags: [Notes]
---

A post is a text file in `content/blog/`. Its name is its address: `hello-world.md` is at `/blog/hello-world`. The lines at the top say what it is called and when you wrote it. Add `draft: true` there while you are still writing: the preview shows the post, and the finished site leaves it out.

Two more examples: [one with formulas, tables and a paper](/blog/time-steps-for-schroedinger), and [one with a cover, a badge and buttons](/blog/ising-in-the-browser). To start your own blog, delete all three files.

## Text

Write **bold**, *italic*, [links](https://example.com), and footnotes.[^1]

- Lists
- with tasks:
  - [x] write a first post
  - [ ] write a second one

Table 1: A paragraph like this one is the caption of a table.

| Tables | Work |
|:-------|-----:|
| One    |  1.0 |
| Two    |  2.0 |

## Boxes

> [!NOTE]
> A quotation that starts with `[!NOTE]` is a box. There are also tips, warnings, theorems and more.

> [!TIP]- This one is closed at first
> Write `[!TIP]-` with a dash for this.

## Formulas

Between dollar signs, a formula can be part of a sentence, such as $e^{i\pi} + 1 = 0$, or stand alone:

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## Code

```python title="greet.py"
def greet(name: str) -> str:
    return f"Hello, {name}"  # Colours follow the light and dark theme
```

## Pictures and videos

Pictures in the same paragraph stand side by side, and open larger with a click.

![Bright and dark stripes behind two slits](/gallery/double-slit.webp "A wave behind two slits") ![Black and gold islands](/gallery/stochastic-allen-cahn.webp "Two phases with noise")

The address of a video, alone in a paragraph, shows the video. YouTube learns about a visitor only when the visitor starts it.

https://www.youtube.com/watch?v=aqz-KE-bpKQ

[^1]: This is a footnote.
