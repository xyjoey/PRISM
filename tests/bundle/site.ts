// A small website with everything that can go wrong in a zip: Chinese names, drafts, empty files, comments, Windows line ends.
import type { Engine, Project } from '../../engine/bundle/index.ts';

const encoder = new TextEncoder();
export const bytes = (text: string) => encoder.encode(text);
export const text = (data: Uint8Array) => new TextDecoder().decode(data);

export const makeProject = (): Project => ({
  files: {
    'content/config.toml': '# My settings\n[site]\ntitle = "Ada"\nurl = "https://ada.github.io/home"\n',
    'content/bio.md': 'First line.\r\nSecond line, 第二行。\r\n',
    'content/empty.md': '',
    'content/posts/secret.md': '---\ndraft: true\n---\nNot ready.\n',
    'content/posts/论文.md': '---\ndraft: false\n---\n{% raw %} {{ this }}\n',
    'content_zh/bio.md': '简介\n',
  },
  binaries: {
    'public/photo.jpg': new Uint8Array(5000).map((_, index) => (index * 7919) % 251),
    'public/papers/论文 (1).pdf': bytes('%PDF-1.7'),
    'public/CNAME': bytes('ada.example.com\n'),
    'custom/Map.tsx': bytes('export default () => null;\n'),
    'content/notes.txt': bytes('not for the engine'),
  },
});

const page = (content: string) => `${content}<script id="prism-data">{}</script>`;
const isDraft = (content: string) => /^draft: (true|"yes")$/m.test(content);

/** Stands in for the compiled engine: one page for each Markdown file that is no draft. */
export const engine: Engine = {
  assets: { scripts: ['prism/site-1.js'], styles: [] },
  files: { 'prism/site-1.js': bytes('script') },
  generate: (files, assets, { base } = {}) => ({
    'index.html': page(files['content/bio.md']),
    '404.html': page(`${base}${assets.scripts[0]}`),
    ...Object.fromEntries(
      Object.keys(files)
        .filter((file) => file.startsWith('content/posts/') && !isDraft(files[file]))
        .map((file) => [file.replace('content/', '').replace('.md', '/index.html'), page(files[file])]),
    ),
  }),
};

export const withoutDrafts = (project: Project): Project => ({
  ...project,
  files: Object.fromEntries(Object.entries(project.files).filter(([, content]) => !isDraft(content))),
});

/** Record with sorted keys and plain bytes, for comparing. */
export const plain = ({ files, binaries }: Project) => ({
  files: Object.fromEntries(Object.entries(files).sort()),
  binaries: Object.fromEntries(Object.entries(binaries).map(([path, data]) => [path, [...data]] as const).sort(([a], [b]) => (a < b ? -1 : 1))),
});
