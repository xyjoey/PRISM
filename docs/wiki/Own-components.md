**English** · [中文](自定义组件)

This page is for people who write React. Most wishes need no code: look at [sections](Pages-and-sections#add-a-section), [code from other websites](Projects-timeline-and-pictures#maps-videos-and-other-code) and [your own CSS](Themes-and-CSS#your-own-css) first.

## Write a component

A component in `custom/sections/` is a kind of section that only your website has. The folder `custom/` belongs to you, and an update of PRISM leaves it alone. Save this as `custom/sections/Countdown.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Markdown, type SectionProps } from '@/custom';

export default function Countdown({ props, content }: SectionProps<{ date: string }>) {
  const [days, setDays] = useState<number>();

  // Pages are made before anybody opens them, so the present day is only known in the browser
  useEffect(() => {
    setDays(Math.ceil((Date.parse(props.date) - Date.now()) / 86_400_000));
  }, [props.date]);

  return (
    <div className="rounded-lg border border-neutral-200 p-6">
      <p className="text-3xl font-bold text-accent">{days ?? '…'} days</p>
      {content && <Markdown content={content} />}
    </div>
  );
}
```

Then use it on any page. The name of the file is the name of the component. For the home page, add this to `content/about.toml`:

```toml content/about.toml
[[sections]]
type = "custom"
component = "Countdown"
title = "Until my defence"
content = "Everybody is **welcome**."

[sections.props]
date = "2027-06-30"
```

`npm run dev` shows the component and follows your changes.

## What a component gets

| Name | What is in it |
| --- | --- |
| `props` | The values below `[sections.props]`, with any names |
| `content` | The text in `content`, or the Markdown file in `source`. Show it with `<Markdown content={content} />` |
| `items` | The `[[sections.items]]`, with the same fields as [cards](Projects-timeline-and-pictures) |
| `links` | The `[[sections.links]]` |

## Parts that you can use

Import these from `@/custom`. They stay the same when PRISM is updated. Other files of PRISM can be imported as well, but they can change with every version.

| Part | Example | What it shows |
| --- | --- | --- |
| `Markdown` | `<Markdown content={content} />` | The text of the section, or of an item |
| `Badges` | `<Badges badges={item.badges} />` | Badges. Your own ones are `[{ label: 'New', color: 'green' }]` |
| `Icon` | `{item.icon && <Icon icon={item.icon} className="h-5 w-5" />}` | The icon of an item or a link. The class names say how large it is |
| `Image` | `<Image src="/papers/engine.png" alt="The engine" />` | A picture in `public/` |
| `Link` | `<Link href="/cv">My CV</Link>` | A link to a page, a file or another website |
| `LinkButton` | `<LinkButton link={links[0]} />` | A link as a button. Your own one is `{ label: 'Code', url: 'https://example.com' }` |
| `useLocale` | `const locale = useLocale();` | The language of the page, such as `"en"` or `"zh"` |

In these examples, `item` is one of the `items`. Icons, badges and texts come from the content files: a component cannot make an icon from its name.

## Good to know

- Tailwind CSS works in components, with PRISM's colours, such as `text-accent`. You can also import a `.css` file of your own.
- Files that several components share can be in other folders of `custom/`, such as `custom/lib/`.
- For a package from npm, run `npm install <name>`.
- If a component has a mistake, `npm run dev` and `npm run build` name the file, and mostly the line. `npm run typecheck` finds parts that are used in a wrong way.
- The online PRISM Builder does not run your code. It shows a note in its place and keeps the section as it is. Publish such a website with [GitHub Pages, Netlify or Vercel](Publishing), which build it from your files.
