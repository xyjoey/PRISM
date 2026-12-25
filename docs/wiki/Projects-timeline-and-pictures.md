**English** · [中文](项目经历和图片)

Cards, timelines and galleries are [sections](Pages-and-sections). They are made of the same entries, so you can turn one into another by changing the `type`.

In [PRISM Builder](Edit-with-PRISM-Builder), open the page below **Pages**, and add entries in its form. In the files they look like this:

![Project cards and a timeline](images/cards-and-timeline.webp)

## Projects as cards

The page is the file `content/projects.toml`. A short one looks like this:

```toml content/projects.toml whole
type = "card"
title = "Projects"
columns = 2

[[items]]
title = "Walking robot"
subtitle = "with Mary Somerville"
date = "2025 – Present"
content = "It walks, and it **does not fall**."
image = "/papers/tensor-network.webp"
link = "https://example.com/robot"
tags = ["Robotics", "Control"]
badges = ["Best Demo"]
links = [
  { label = "Code", url = "https://github.com/ada-lovelace/robot", icon = "github" },
  { label = "Video", url = "https://example.com/robot.mp4", icon = "video" },
]

[[items]]
title = "Loom"
subtitle = "A summer project"
date = "2024"
content = "Patterns from punched cards."
image = "/papers/hyperbolic-ising.webp"
tags = ["Textiles"]
links = [{ label = "Report", url = "/pdf/existence-of-solutions.pdf", icon = "file-text" }]
```

The example website has this page in its menu, also in Chinese, as `content_zh/projects.toml`. If the menu of your website does not have it, add this to `content/config.toml`:

```toml content/config.toml
[[navigation]]
title = "Projects"
type = "page"
target = "projects"
href = "/projects"
```

Every line is optional. A card can also have an `icon` in front of its title. `columns` can be 1, 2 or 3, and phones show fewer. A single card can differ from the others: `width = "full"` gives it a whole row, with the picture on the left, and `width = "half"` gives it half a row. Pictures of a gallery have the same field. For logos, add `image_fit = "contain"` below `columns`, so that nothing is cut off. `link` is where the title and the picture lead to, and `links` are buttons at the bottom.

## Education and positions as a timeline

The CV of the example website, `content/cv.toml`, has one timeline for education and one for positions. A timeline works on every page. Added at the end of `content/about.toml`, it shows a timeline on the home page:

```toml content/about.toml
[[sections]]
type = "timeline"
title = "Education"

[[sections.items]]
title = "PhD in Physics"
subtitle = "University of London"
place = "London"
date = "2023 – Present"
content = "Supervisor: Mary Somerville"
icon = "graduation-cap"

[[sections.items]]
title = "BSc in Mathematics"
subtitle = "University of Edinburgh"
date = "2020 – 2023"
```

## A gallery

The projects of the example website end with a gallery. Here a gallery has a page of its own, `content/life.toml`:

```toml content/life.toml
title = "Life"

[[sections]]
type = "gallery"
title = "The dog of our lab"
columns = 3

[[sections.items]]
image = "/bio.jpg"
content = "With a rose"

[[sections.items]]
image = "/gallery/double-slit.webp"
content = "What it saw on my screen"
```

The entry in the menu, in `content/config.toml`:

```toml content/config.toml
[[navigation]]
title = "Life"
type = "page"
target = "life"
href = "/life"
```

A gallery shows only entries with an `image`. Make photos smaller before you upload them, to about 1600 pixels: the website loads faster, and GitHub accepts at most 25 MB for each file.

## Maps, videos and other code

Many websites offer code for embedding: on YouTube it is under **Share > Embed**, on Google Maps under **Share > Embed a map**. Put it between three single quotation marks into a section of the type `embed`. This is a page of its own, `content/contact.toml`:

```toml content/contact.toml
title = "Contact"

[[sections]]
type = "embed"
title = "How to find us"
html = '''
<iframe src="https://www.openstreetmap.org/export/embed.html?bbox=-0.13,51.52,-0.12,51.53" width="100%" height="400"></iframe>
'''
```

The entry in the menu, in `content/config.toml`:

```toml content/config.toml
[[navigation]]
title = "Contact"
type = "page"
target = "contact"
href = "/contact"
```

Scripts in the code run, too, for example counters or comments. Only add code from websites that you trust, because it can do everything on your page. For longer code, write `source = "map.html"` and put the code into the file `content/map.html`. The example does this with a small simulation on the page Projects, in `content/ising.html`.
