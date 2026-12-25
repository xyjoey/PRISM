**English** · [中文](主题和样式)

Choose a theme, and change what you like about it. In [PRISM Builder](Edit-with-PRISM-Builder) this is under **Look**. In the files it is the block `[theme]` in `content/config.toml`.

## The eight themes

![The home page in the eight themes, in light and dark](images/themes.webp)

| `name` | Look |
| --- | --- |
| `classic` | Navy and gold with Georgia headings. The look of PRISM since the first version |
| `clay` | Ivory paper, near-black ink and a touch of clay, with calm serif headings |
| `mono` | Black on white and nothing else, with large plain headings and round buttons |
| `silver` | White cards on light grey, tight bold headings, a round photo and clear blue |
| `indigo` | Crisp white, navy text and an electric indigo, almost black at night |
| `paper` | Set like a printed journal, with fine lines instead of boxes and a deep red |
| `ivy` | Deep green with Garamond headings, and old gold at night |
| `rosewood` | Warm white with a muted wine red, soft shapes and light serif headings |

Each of them has a light and a dark version.

## Your own colours, fonts and shapes

These lines belong below `[theme]` in `content/config.toml`. Every one is optional, and what you leave out comes from the theme.

```toml content/config.toml [theme]
name = "paper"
accent = "#1e5aa8"
font = "georgia"
radius = "medium"
width = "normal"
density = "normal"
mode = "system"
switcher = true
```

| Setting | Values |
| --- | --- |
| `accent` | The colour of links, buttons and your name, such as `"#1e5aa8"` or `"steelblue"` |
| `background`, `text` | The colours of the page and of the text. All greys are mixed from them |
| `font` | `georgia`, `source-serif`, `garamond`, `palatino`, `stix`, `system`, `inter`, `geist`, `helvetica` or `atkinson` |
| `radius` | Round corners: `none`, `small`, `medium` or `large` |
| `width` | Width of the page: `narrow`, `normal` or `wide` |
| `density` | Space between things: `compact`, `normal` or `spacious` |
| `cards` | Papers, projects and posts: `raised` (line and shadow), `outlined` (line), `filled` (colour) or `plain` (no box) |
| `menu` | The current entry of the menu: `tint`, `grey`, `underline` or `plain` |
| `mode` | What visitors see first: `system` (as their device is set), `light` or `dark` |
| `switcher` | `false` takes away the button for light and dark |

Dark mode can have other colours, in a block of its own at the end of the file:

```toml content/config.toml
[theme.dark]
accent = "gold"
```

You can choose any colour. Where text in it would be hard to read, PRISM makes it a little darker or lighter. Fonts are part of the website, so nothing is loaded from other companies.

## Your own CSS

For everything else, write CSS into the file `content/custom.css`, or into **Your own CSS** in PRISM Builder. It is loaded after PRISM's own styles, in all languages.

```css
/* Links in texts are always underlined */
.markdown a { text-decoration: underline; }

/* Only in dark mode */
.dark .markdown a { text-decoration-color: gold; }

/* A font of your own, from the file public/fonts/my-font.woff2 */
@font-face { font-family: "My font"; src: url(/fonts/my-font.woff2); }
body { font-family: "My font", sans-serif; }
```

Pictures and fonts for it belong into `public/`. To find the name of a part of the page, click on it with the right mouse button in your browser and choose **Inspect**. PRISM's class names can change with a new version, so look at your website after an update.
