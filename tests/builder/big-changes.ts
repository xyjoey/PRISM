import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { example } from './files.ts';

const post = (settings: string, body = 'Text.\n') => `---\n${settings}\n---\n\n${body}`;

export const withTexts = (texts: Record<string, string>, assets: Record<string, number> = {}): ProjectFiles => ({
  texts: { ...example.texts, ...texts },
  assets: { ...example.assets, ...Object.fromEntries(Object.entries(assets).map(([name, size]) => [`public/${name}`, { size }])) },
});

/** The example with a blog of four posts, one of them in two languages */
export const blogSite = withTexts({
  'content/config.toml': example.texts['content/config.toml'].replace('[theme]', '[[navigation]]\ntitle = "Blog"\ntype = "page"\ntarget = "blog"\nhref = "/blog"\n\n[theme]'),
  'content/blog.toml': 'type = "blog"\ntitle = "Blog"\n',
  'content/blog/engine.md': post('title: The engine # as it was\ndate: 2025-03-01\ntags: [History, Machines]', 'See [the notes](../notes/), ![one](/images/engine.png) and [other notes](/blog/notes-2/).\n'),
  'content_zh/blog/engine.md': post('title: 分析机\ntags: [History]', '看[笔记](/blog/notes#first)。\n'),
  'content/blog/notes.md': post('title: Notes: a primer\ndate: 2025-04-01\ntags: [history]\ndraft: true'),
  'content/blog/notes-2.md': post('title: More notes\ndate: 2025-05-01'),
  'content/blog/broken.md': '---\ntitle: "Open\ndate: 2025-06-01\n---\n\nText.\n',
}, { 'images/engine.png': 10, 'images/engine.png.png': 10 });
