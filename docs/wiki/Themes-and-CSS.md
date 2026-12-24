**English** · [中文](主题和样式)

Choose a theme, and change what you like about it. In [Prism Builder](Prism-Builder) this is under **Look**. In the files it is the block `[theme]` in `content/config.toml`.

## The five themes

![The home page in the five themes, in light and dark](images/themes.webp)

| `name` | Look |
| --- | --- |
| `classic` | Navy and gold with Georgia headings. The look of PRISM since the first version |
| `paper` | Like a printed article: black serif text on white, thin lines, dark red links |
| `modern` | Large sans-serif headings, plain grey panels and a strong blue |
| `blackboard` | Chalk on a green board in dark mode, green ink on white in light mode |
| `iris` | White cards on a pale violet ground, round corners, letters made for easy reading |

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
| `font` | `georgia`, `palatino`, `stix`, `helvetica` or `atkinson` |
| `radius` | Round corners: `none`, `small`, `medium` or `large` |
| `width` | Width of the page: `narrow`, `normal` or `wide` |
| `density` | Space between things: `compact`, `normal` or `spacious` |
| `mode` | What visitors see first: `system` (as their device is set), `light` or `dark` |
| `switcher` | `false` takes away the button for light and dark |

Dark mode can have other colours, in a block of its own at the end of the file:

```toml content/config.toml
[theme.dark]
accent = "gold"
```

You can choose any colour. Where text in it would be hard to read, PRISM makes it a little darker or lighter. Fonts are part of the website, so nothing is loaded from other companies.

## Your own CSS

For everything else, write CSS into the file `content/custom.css`, or into **Your own CSS** in Prism Builder. It is loaded after PRISM's own styles, in all languages.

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
