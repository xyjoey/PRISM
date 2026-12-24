import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { describeNote, openBundle, packSite } from '../../engine/bundle/index.ts';
import { buildEngine } from '../../engine/node/build.ts';
import { readProject } from '../../engine/node/bundle.ts';
import { drawPage } from '../blocks/pages.ts';
import { makeProject, prism, read, replace, repository, write } from '../node/project.ts';
import { makeCopy } from './copy.ts';

const component = `import { lazy, memo, useState } from 'react';
import { Badges, Icon, LinkButton, Markdown, useLocale, type SectionProps } from '@/custom';
import { shout } from '../lib/shout';
import './PaperMap.css';
// import photo from './photo.png';
import dot from './photo.svg?inline';

const Later = lazy(() => new Promise<never>(() => {})), far = new URL('https://example.com/far.png');

export default function PaperMap({ props, content, items, links }: SectionProps<{ zoom: number; since: string }>) {
  const [zoom, setZoom] = useState(props.zoom);

  return (
    <div className="paper-map grid-cols-[17%_83%]">
      <button onClick={() => setZoom(zoom + 1)}>Zoom {zoom}, {useLocale()}, {props.since}</button>
      {content && <Markdown content={content} />}
      {items.map((item) => <p key={item.title}>{item.icon && <Icon icon={item.icon} />}{shout(item.title!)} <Badges badges={item.badges} /></p>)}
      {links.map((link) => <LinkButton key={link.url} link={link} />)}
      <img src={dot} alt={far.pathname} />
    </div>
  );
}
`;

const section = `
[[sections]]
type = "custom"
component = "PaperMap"
title = "Where I was"
content = "In **Turin**"

[sections.props]
zoom = 4
since = 1840-01-02

[[sections.items]]
title = "London"
icon = "map"
badges = ["Home"]

[[sections.links]]
label = "All places"
url = "/cv"
`;

function makeSite() {
  const root = makeCopy();
  // No section names these two, so they are not part of the website
  write(root, 'custom/sections/Frame.tsx', 'export const Frame = () => null;\n');
  write(root, 'custom/sections/Draft.tsx', 'export default <p\n');
  write(root, 'custom/sections/PaperMap.tsx', component);
  write(root, 'custom/sections/PaperMap.css', '.paper-map { border: 3px solid teal; }\n');
  write(root, 'custom/sections/photo.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>\n');
  write(root, 'custom/lib/shout.ts', 'export const shout = (text: string) => text.toUpperCase();\n');
  write(root, 'content/about.toml', read(root, 'content/about.toml') + section);
  return root;
}

const cli = (root: string) => path.join(root, 'engine/cli.mjs');
const styles = (root: string) => fs.readdirSync(path.join(root, 'out/prism')).filter((file) => file.endsWith('.css')).map((file) => read(root, `out/prism/${file}`)).join('');

describe('own components in the finished website', () => {
  const root = makeSite();

  test('get the values, texts, items and links of their section', async () => {
    const { code, output } = await prism(root, ['build'], {}, cli(root));
    assert.equal(code, 0, output);
    const [page] = read(root, 'out/index.html').split('<script id="prism-data"');
    assert.match(page, /Where I was/);
    assert.match(page.replaceAll('<!-- -->', ''), /<button>Zoom 4, en, 1840-01-02<\/button>/);
    assert.match(page, /In <strong>Turin<\/strong>/);
    assert.match(page, /<svg[^>]*>.*<\/svg>LONDON/);
    assert.match(page, /border px-1\.5[^>]*>Home</);
    assert.match(page, /href="\.\/cv\/"[^>]*>All places/);
    assert.match(page, /<img src="data:image\/svg\+xml/);
    assert.match(styles(root), /\.paper-map ?\{ ?border: ?3px solid teal/);
    assert.match(styles(root), /17%.83%/, 'Tailwind CSS knows the class names');
  });

  for (const [what, from, to, message] of [
    ['a typing mistake', '<div className', '<div <className', /custom\/sections\/PaperMap\.tsx, line 14: /],
    ['a mistake while drawing', "shout(item.title!)", 'item.tags[5].name', /custom\/sections\/PaperMap\.tsx, line 17: .*undefined/],
    ['a mistake inside of another component', 'content={content}', 'content={"text" as never}', /custom\/sections\/PaperMap\.tsx: Icon, Link or another part in it got something else than it needs, and "npm run typecheck" shows the line\. \(.*undefined/],
    ['code for browsers', 'useState(props.zoom)', 'useState(window.innerWidth)', /PaperMap\.tsx, line 11: window is not defined\. .* inside useEffect/],
    ['a missing file', '../lib/shout', '../lib/shuot', /PaperMap\.tsx, line 3: There is no file "\.\.\/lib\/shuot"/],
    ['a missing package', "import './PaperMap.css'", "import 'leaflet-nothing/dist/all.css'", /PaperMap\.tsx.*npm install leaflet-nothing\n/],
    ['a missing export', 'export default function', 'export function', /custom\/sections\/PaperMap\.tsx: The file has no component/],
    ['a component that is async', 'export default function', 'export default async function', /custom\/sections\/PaperMap\.tsx: Remove "async"/],
    ['a component that waits', '{content && ', '<Later />{content && ', /custom\/sections\/PaperMap\.tsx: The component waits for something while it is drawn/],
    ['a picture without an address', '../lib/shout', './photo.svg', /PaperMap\.tsx, line 3: The website has no address for "\.\/photo\.svg"\. Put the file into public\/ and use "\/photo\.svg"/],
  ] as const) {
    test(`stop the build for ${what}, with the place`, async () => {
      const before = read(root, 'out/index.html');
      write(root, 'custom/sections/PaperMap.tsx', component.replace(from, to));
      const { code, output } = await prism(root, ['build'], {}, cli(root));
      write(root, 'custom/sections/PaperMap.tsx', component);
      assert.equal(code, 1);
      assert.match(output, message);
      assert.doesNotMatch(output, /\n\s+at |unexpected error/);
      assert.equal(read(root, 'out/index.html'), before, 'the last website stays');
    });
  }

  test('can use every part as the manual shows it', async () => {
    const examples = [...read(repository, 'docs/wiki/Own-components.md').matchAll(/^\| `(\w+)` \| `([^`]+)` \|/gm)];
    const parts = examples.filter(([, , code]) => /^[<{]/.test(code)).map(([, , code]) => code);
    assert.equal(parts.length, examples.length - 1, 'useLocale is a line of its own');
    write(root, 'custom/sections/PaperMap.tsx', `import { ${examples.map(([, name]) => name).join(', ')}, type SectionProps } from '@/custom';

export default function PaperMap({ content, items, links }: SectionProps) {
  const locale = useLocale();
  const [item] = items;
  return <div lang={locale}>${parts.map((code) => code.replace('content={content}', 'content={content!}')).join('\n')}</div>;
}
`);
    const { code, output } = await prism(root, ['build'], {}, cli(root));
    write(root, 'custom/sections/PaperMap.tsx', component);
    assert.equal(code, 0, output);
    assert.match(read(root, 'out/index.html'), /<div lang="en">.*Turin.*>Home<.*<svg.*class="h-5 w-5".*alt="The engine".*>My CV<.*All places.*<\/div>/);
  });

  test('have to exist', async () => {
    replace(root, 'content/about.toml', '"PaperMap"', '"Papermaps"');
    const { code, output } = await prism(root, ['check'], {}, cli(root));
    assert.equal(code, 1);
    assert.match(output, /line 12: “component” in \[\[sections\]\] no\. 2 names a component that does not exist, so write “PaperMap” instead of “Papermaps”/);
  });
});

describe('own components in the preview', () => {
  const root = makeSite();
  let server: { url: string; close: () => Promise<void> };
  const home = async () => (await (await fetch(server.url)).text()).split('<script id="prism-data"')[0].replaceAll('<!-- -->', '');
  const file = 'custom/sections/PaperMap.tsx';

  before(async () => {
    const { startDevServer } = (await import(pathToFileURL(path.join(root, 'engine/node/dev.ts')).href)) as typeof import('../../engine/node/dev.ts');
    server = await startDevServer({ root, port: 0 });
  });
  after(() => server.close());

  /** Saves the component and asks until the page shows it. The server can miss what happens while it starts, so it is saved again. */
  async function save(text: string, expected: RegExp): Promise<string> {
    let page = '';
    for (let time = 0; time < 100; time++) {
      if (time % 20 === 0) write(root, file, text);
      page = await home();
      if (expected.test(page)) return page;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`${expected} did not appear in ${page.slice(-3000)}`);
  }

  test('follow changes, and show their mistakes without hiding the rest of the page', async () => {
    assert.match(await home(), /Zoom 4, en/);
    await save(component.replace('Zoom {', 'Scale {'), /Scale 4, en/);

    for (const [from, to, message] of [
      ['<div className', '<div <className', /role="note"[^>]*>custom\/sections\/PaperMap\.tsx, line 14: /],
      ['shout(item.title!)', 'item.tags[5].name', /role="note"[^>]*>custom\/sections\/PaperMap\.tsx, line 17: /],
      ['export default function', 'export function', /role="note"[^>]*>custom\/sections\/PaperMap\.tsx: The file has no component/],
      ['../lib/shout', '../lib/shuot', /role="note"[^>]*>custom\/sections\/PaperMap\.tsx.*There is no file/],
      ['export default function', 'export default async function', /role="note"[^>]*>custom\/sections\/PaperMap\.tsx: Remove/],
      ['../lib/shout', './photo.svg', /role="note"[^>]*>custom\/sections\/PaperMap\.tsx, line 3: The website has no address/],
    ] as const) {
      assert.match(await save(component.replace(from, to), message), /I write programs for the Analytical Engine/);
      await save(component, /Zoom 4, en/);
    }
    // memo() gives an object and no function
    await save(component.replace('export default function PaperMap', 'export default memo(PaperMap);\nfunction PaperMap').replace('Zoom {', 'Memo {'), /Memo 4, en/);
  });

  test('can be added', async () => {
    write(root, 'custom/sections/New.jsx', 'export default () => <p>Brand new</p>;\n');
    write(root, 'content/about.toml', `${read(root, 'content/about.toml')}\n[[sections]]\ntype = "custom"\ncomponent = "New"\n`);
    await save(component, /Zoom 4, en[\s\S]*Brand new/);
  });
});

test('an engine without the component says so in a preview and leaves the section out of the website', async () => {
  const { main, warnings } = drawPage(`type = "page"\ntitle = "Places"\n${section}`);
  assert.doesNotMatch(main, /PaperMap|Where I was/);
  assert.ok(warnings.some((warning) => /no component "PaperMap"/.test(warning)));

  // As in the Builder on the web, which compiles no components
  const { generate, assets, components } = await buildEngine();
  const preview = generate(readProject(makeSite()).files, assets, { drafts: true })['index.html'].split('<script id="prism-data"')[0];
  assert.deepEqual(components, []);
  assert.match(preview, /Where I was.*role="note"[^>]*>Here is your own component “PaperMap” \(custom\/sections\/PaperMap\.tsx\)/);
});

test('a zip of the website keeps own components and says who can run them', async () => {
  const root = makeSite();
  const packed = await prism(root, ['pack'], {}, cli(root));
  assert.equal(packed.code, 0, packed.output);
  assert.doesNotMatch(packed.output, /not on the website/);

  const other = makeProject();
  const opened = await prism(other, ['open', path.join(root, 'my-website.zip')]);
  assert.match(opened.output, /program code in here: custom\/lib\/shout\.ts, .*custom\/sections\/PaperMap\.tsx/);
  assert.equal(read(other, 'custom/sections/PaperMap.tsx'), component);

  // As in the Builder on the web
  const { notes, zip } = await packSite(readProject(other), { assets: { scripts: [], styles: [] }, files: {}, generate: () => ({ 'index.html': '' }) });
  assert.match(notes.map((note) => describeNote(note, 'en')).join('\n'), /not on the website: PaperMap/);
  assert.ok('custom/sections/PaperMap.tsx' in (await openBundle(zip)).project.binaries);
});
