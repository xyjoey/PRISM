**English** · [中文](多语言)

A website can have several languages. The example website is in English and Chinese. The home page opens in the language that the visitor's browser asks for, and the button at the top changes it.

## Where the texts are

- `content/` holds your main language.
- `content_zh/` holds the Chinese translation, `content_de/` a German one, and so on. The files have the same names as in `content/`.

You translate only what you want to. A file that is missing or empty in `content_zh/` is taken from `content/`, and so is a field that is missing or empty in a page file or in `config.toml`. So the translation of `content/config.toml`, which is `content_zh/config.toml`, can be this short:

```toml content_zh/config.toml whole
[author]
name = "刘嘉乐"
title = "博士生"

[[navigation]]
title = "关于我"
type = "page"
target = "about"
href = "/"

[[navigation]]
title = "论文"
type = "page"
target = "publications"
href = "/publications"
```

The menu is the one thing that you write in full: if a translation has menu entries, these are the whole menu in that language.

If a language should do without something that the main language has, write `false` there. That works for a text, a list and a whole block, for example for an account that you only show in English:

```toml content_zh/config.toml
[social]
linkedin = false
```

Papers are in one file for all languages. The settings for the whole website, such as the theme, the address and the icon, also stand only in `content/config.toml`.

In [PRISM Builder](Edit-with-PRISM-Builder), the tabs above each form change between the languages of your website. (The globe at the top right is for the language of PRISM Builder itself.) What you have not translated shows the main language, and for pages and lists a button starts the translation with a copy. “Leave out in Chinese” above an empty field writes the `false`.

## Addresses

The main language keeps its addresses, such as `/cv`. All others have a folder in front: `/zh/cv`. That way you can send somebody the link to your Chinese CV, and search engines find both. In your texts, always write `/cv`, and visitors stay in their language.

## Add or change languages

In PRISM Builder, open **Languages** and select **Add a language**. A language that you do not need can be deleted there, too. In the files it works like this.

The languages are below `[i18n]` in `content/config.toml`. To add German, for example, add its short name `de` to the list:

```toml content/config.toml [i18n]
locales = ["en", "zh", "de"]
```

The button and its list show the name that each language has for itself, here “Deutsch”. On phones, the button is only an icon. To show another name, write it below `[i18n.labels]`:

```toml content/config.toml [i18n.labels]
de = "DE"
```

Then put the translated files into the folder `content_de/`, for example `content_de/bio.md`:

```markdown content_de/bio.md
Ich schreibe **Programme** für Maschinen, die es noch nicht gibt.
```

These are all settings of `[i18n]`:

| Setting | What it does |
| --- | --- |
| `enabled` | `false` for a website in only one language, the default one |
| `locales` | All languages, with the short names that their folders have |
| `default_locale` | The language of `content/` |
| `mode` | `"auto"` follows the browser of the visitor. `"fixed"` starts with `fixed_locale` for everyone |
| `persist` | Remembers which language a visitor chose |
| `switcher` | Shows the button for the language |

The words of PRISM itself, such as "Search", exist in English and Chinese. For another language, write them [yourself](Menu-footer-and-wording#other-words). Until then they are English.

## Only one language

Delete the folder `content_zh/`, and change these lines below `[i18n]` in `content/config.toml`:

```toml content/config.toml [i18n] alone
enabled = false
locales = ["en"]
default_locale = "en"
fixed_locale = "en"
```

For a website only in Chinese, use `"zh"` in all three places. Then write your Chinese texts into `content/`, or keep the example's `content_zh/` and write them there.
