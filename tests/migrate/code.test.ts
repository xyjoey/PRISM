import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeReport } from '../../engine/migrate/index.ts';
import { adding, codes, config, find, move, read } from './old-site.ts';

test('own colours become settings, and dark keeps its accent colour', () => {
  const { files } = move({ 'src/app/globals.css': ':root {\n  --accent: #123456;\n  --neutral-500: #777788;\n}\n\n.dark {\n  --background: #010203;\n}\n' });
  assert.deepEqual(config(files).theme, { accent: '#123456', dark: { background: '#010203', accent: '#e4b976' } });
  assert.match(files['content/custom.css'], /--muted: #777788;/);
});

test('own fonts and rules for elements go to custom.css, rules for own components are named', () => {
  const moved = move({ 'src/app/globals.css': '@theme {\n  --font-sans: "Fira Sans", sans-serif;\n}\n\nblockquote {\n  color: teal;\n}\n\n.my-clock {\n  color: red;\n}\n' });
  assert.match(moved.files['content/custom.css'], /--font-body: "Fira Sans", var\(--han-sans\);/);
  assert.match(moved.files['content/custom.css'], /blockquote \{\n {2}color: teal;\n\}/);
  assert.doesNotMatch(moved.files['content/custom.css'], /my-clock/);
  assert.match(String(find(moved, 'css-classes')?.params.rules), /my-clock/);
});

test('a round photo and a dark start become settings', () => {
  const { files } = move({
    'src/components/home/Profile.tsx': 'export default function Profile({ author }) {\n  return (\n    <div className="w-64 rounded-full overflow-hidden">\n      <Image src={author.avatar} alt="" className="object-cover object-[50%_10%]" />\n    </div>\n  );\n}\n',
    'src/lib/stores/themeStore.ts': "const start = {\n  theme: 'dark',\n};\n",
  });
  assert.deepEqual([config(files).author.avatar_shape, config(files).author.avatar_position, config(files).author.avatar_size, config(files).theme.mode], ['circle', '50% 10%', undefined, 'dark']);

  const sizeFor = (width: string) => config(move({ 'src/components/home/Profile.tsx': `export default function Profile({ author }) {\n  return (\n    <div className="${width} rounded-full overflow-hidden">\n      <Image src={author.avatar} alt="" />\n    </div>\n  );\n}\n` }).files).author.avatar_size;
  assert.deepEqual(['w-48 h-48', 'w-[200px]', 'w-[18rem]', 'w-full', 'w-2', 'w-3/4', 'w-[80%]', 'w-64 sm:w-72'].map(sizeFor), [75, 78, 113, undefined, 25, undefined, undefined, undefined]);
  assert.equal(sizeFor('w-64"><i className="w-3" /><div className="w-full'), undefined, 'something else beside the photo');
});

test('statistics in the layout go to [head]', () => {
  const layout = `const ID = 'G-ABC123';
export default function Layout({ children }) {
  return (
    <html>
      <head>
        <Script src="https://stats.example.org/count.js" data-site="ada" strategy="afterInteractive" />
        <GoogleAnalytics gaId={ID} />
      </head>
      <body>{children}<Footer /></body>
    </html>
  );
}
`;
  const { html } = config(move({ 'src/app/layout.tsx': layout }).files).head;
  assert.match(String(html), /<script src="https:\/\/stats\.example\.org\/count\.js" data-site="ada" defer><\/script>/);
  assert.match(String(html), /gtag\/js\?id=G-ABC123/);
});

test('code that is only known when it runs is left for the owner', () => {
  const layout = 'export default function Layout() {\n  return <head><script src={getAddress()} /></head>;\n}\nconst footer = <Footer />;\n';
  const moved = move({ 'src/app/layout.tsx': layout });
  assert.equal(find(moved, 'head-code')?.line, 2);
  assert.equal(config(moved.files).head, undefined);
});

test('own words of the interface and the footer become settings', () => {
  const moved = move({
    'src/lib/i18n/messages.ts': "const en = {\n  profile: {\n    like: 'Say hello',\n  },\n  mine: { a: 'Only mine' },\n};\n",
    'src/components/layout/Footer.tsx': 'export default function Footer() {\n  return <footer><p>Made with tea in London</p></footer>;\n}\n',
  });
  assert.deepEqual(config(moved.files).text, { profile: { like: 'Say hello' } });
  assert.deepEqual(config(moved.files).footer, { show_date: false, text: 'Made with tea in London' });
  assert.ok(find(moved, 'footer-prism'));
});

test('only the words of PRISM are cut out of the bottom line', () => {
  const footer = (text: string) => config(move({ 'src/components/layout/Footer.tsx': `export default function Footer() {\n  return <footer><p>${text}</p></footer>;\n}\n` }).files).footer.text;
  assert.equal(footer('© 2025 Ada · ICP 12345678 · Built with <a href="https://github.com/xyjoey/PRISM">PRISM</a>'), '© 2025 Ada · ICP 12345678');
  assert.equal(footer('最后更新：2025-01-02 京ICP备12345678号 | 由 PRISM 构建'), '京ICP备12345678号');
  assert.equal(footer('<a href="https://github.com/xyjoey/PRISM">Built with PRISM</a><span className="ml-2">🚀</span><span>京ICP备12345678号</span>'), '京ICP备12345678号');
  assert.equal(footer('© 2026 Ada Lovelace ·&nbsp;<a href="https://github.com/xyjoey/PRISM">Built with PRISM</a> <span>🚀</span>'), '© 2026 Ada Lovelace');
  assert.equal(footer('Built with PRISM and 🚀 fuel'), 'and 🚀 fuel');
  assert.equal(footer('PRISM Lab, University of London'), 'PRISM Lab, University of London');
  assert.equal(footer('Last updated: Loading...'), undefined);
});

test('the bottom line of PRISM 1.3.4 keeps what its owner added, and nothing of PRISM', () => {
  const footer = (behind: string, before = '', more = '') => {
    const moved = move({
      'src/lib/i18n/messages.ts': `const en: LocaleMessages = {\n  footer: {\n    lastUpdated: 'Updated on',\n    builtWithPrism: 'Built with PRISM',${more}\n  },\n};\n\nconst zh: LocaleMessages = {\n  footer: {\n    lastUpdated: '最近更新',\n    builtWithPrism: '由 PRISM 构建',\n    number: '京ICP备12345678号',\n  },\n};\n\nexport const messages: Record<string, LocaleMessages> = {\n  en,\n  zh,\n};\n`,
      'src/components/layout/Footer.tsx': `import { useMessages } from '@/lib/i18n/useMessages';

export default function Footer({ lastUpdated }: FooterProps) {
  const messages = useMessages();

  return (
    <footer>
      <p className="text-xs text-neutral-500">
        {messages.footer.lastUpdated}: {lastUpdated}
      </p>
      <p className="text-xs text-neutral-500 flex items-center">
        ${before}<a href="https://github.com/xyjoey/PRISM" target="_blank" rel="noopener noreferrer">
          {messages.footer.builtWithPrism}
        </a>
        <span className="ml-2">🚀</span>${behind}
      </p>
    </footer>
  );
}
`,
    });
    return config(moved.files).footer?.text;
  };
  assert.equal(footer(''), undefined);
  assert.equal(footer('<span className="ml-2">京ICP备12345678号</span>'), '京ICP备12345678号');
  assert.equal(footer('', '© 2026 Ada Lovelace ·&nbsp;'), '© 2026 Ada Lovelace');
  assert.equal(footer('<span>{messages.footer.number}</span>', '', "\n    number: 'ICP 12345678',"), 'ICP 12345678');
});

test('words that own code replaced in the texts are named, and so is the code', () => {
  const moved = move({ 'content/bio.md': 'I wrote {{COUNT}} papers.\n', 'src/lib/content.ts': "export const fill = (text: string) => text.replaceAll('{{COUNT}}', '12');\n" });
  assert.equal(find(moved, 'placeholder')?.file, 'content/bio.md');
  assert.equal(find(moved, 'rest-code')?.file, 'src/lib/content.ts');
});

test('a page that was written as code becomes a text page', () => {
  const moved = move({
    'src/app/teaching/page.tsx': `const courses = [{ name: 'Logic', year: 1840 }, { name: 'Engines', year: 1842 }];
export default function Teaching() {
  return (
    <main>
      <h1>Teaching</h1>
      <p>I teach <strong>mathematics</strong> and the art of weaving algebraic patterns.</p>
      <ul>{courses.map((course) => <li key={course.name}>{course.name} ({course.year})</li>)}</ul>
      <a href="https://example.org/plan">Plan</a>
    </main>
  );
}
`,
  });
  const text = moved.files['content/teaching.md'];
  for (const piece of ['**mathematics**', 'Logic (1840)', 'Engines (1842)', '[Plan](https://example.org/plan)']) assert.ok(text.includes(piece), `${piece} in ${text}`);
  assert.deepEqual(read(moved.files, 'content/teaching.toml'), { type: 'text', title: 'Teaching', source: 'teaching.md' });
  assert.deepEqual(config(moved.files).navigation[2], { title: 'Teaching', type: 'page', target: 'teaching', href: '/teaching', hidden: true });
  assert.ok(find(moved, 'code-page-hidden'));
});

test('fields that own code read are not called useless', () => {
  const profile = 'export default function Profile({ profile }) {\n  return profile.hobbies;\n}\n';
  const about = adding('content/about.toml', '[profile]\nhobbies = ["Riding"]\n');
  assert.ok(find(move({ ...about, 'src/components/home/Profile.tsx': profile }), 'field-of-code'));
  assert.ok(find(move(about), 'check'));
});

test('changes without effect are named in one line', () => {
  const moved = move({ 'src/types/page.ts': 'export interface Mine {\n  a: string;\n}\n', 'tailwind.config.mjs': 'export default { mine: true };\n' });
  assert.deepEqual(codes(moved), ['no-effect']);
  assert.equal(find(moved, 'no-effect')?.params.count, 2);
});

test('a background behind the page stays visible', () => {
  const { files } = move({ 'src/app/globals.css': ':root {\n  --mine: #abcdef;\n}\n\nhtml {\n  background-image: linear-gradient(var(--mine), white);\n}\n\nbody {\n  color: black;\n}\n' });
  for (const rule of [/html \{\n {2}background-image: linear-gradient\(var\(--mine\), white\);/, /body \{\n {2}background: none;/, /--mine: #abcdef;/]) assert.match(files['content/custom.css'], rule);
});

const profile = (html: string) => ({ 'src/components/home/Profile.tsx': `import { Github } from 'lucide-react';\n\nexport default function Profile({ author, social, features, researchInterests }: ProfileProps) {\n  return (\n    <div>\n${html.replace(/^/gm, '      ')}\n    </div>\n  );\n}\n` });

test('a link in the code keeps its name, and the words around it are not lost', () => {
  const button = '<a href="/files/cv.pdf" target="_blank" className="px-4">\n  <Download />\n  Download CV\n</a>';
  const moved = move(profile(`<div className="mb-6">\n  ${button}\n  <p className="mt-2">I am looking for PhD students for fall 2027.</p>\n</div>`));
  assert.deepEqual(config(moved.files).links, [{ label: 'Download CV', url: '/files/cv.pdf', icon: 'link' }]);
  assert.match(String(find(moved, 'rest-photo')?.params.text), /^I am looking for PhD students/);
  assert.match(moved.files['old-code/src/components/home/Profile.tsx.txt'], /fall 2027/);

  assert.deepEqual(codes(move({ ...profile(`<div className="mb-6">\n  ${button}\n</div>`), 'public/files/cv.pdf': 'x' })), ['social-code'], 'nothing is left when there are no other words');
  assert.equal(find(move(profile('<p>See <a href="/files/cv.pdf">my CV</a>, I am on the job market.</p>')), 'rest-photo')?.line, 6);
  assert.match(String(find(move(profile('<Image src={author.avatar} alt="" />\n<p>In the photo: my horse</p>')), 'rest-photo')?.params.text), /my horse/);
});

test('a picture beside a link is no part of it, and one in a link is its icon or is named', () => {
  const link = '<a href="https://bilibili.example/ada">Bilibili</a>';
  const beside = move({ ...profile(`<div className="flex">\n  ${link}\n  <img src="/wechat.png" alt="WeChat" />\n</div>`), 'public/wechat.png': 'x' });
  assert.equal(find(beside, 'social-code')?.params.label, 'Bilibili');
  assert.deepEqual([find(beside, 'rest-photo')?.line, find(beside, 'rest-photo')?.params.text], [8, '/wechat.png']);
  assert.ok(beside.files['old-code/src/components/home/Profile.tsx.txt']);
  assert.equal(find(move(profile('<Image src={author.avatar} alt="" />\n<img src="/wechat.png" alt="" />')), 'rest-photo')?.line, 7, 'below the photo');

  const map = move(profile('<a href="https://maps.example/ada" title="Visitors"><img src="//maps.example/ada.png" /></a>'));
  assert.deepEqual(config(map.files).links, [{ label: 'Visitors', url: 'https://maps.example/ada', icon: 'link' }]);
  assert.ok(find(map, 'rest-photo'));

  const logo = move({ ...profile('<a href="https://lab.example"><img src="/icons/lab.svg" alt="My lab" /></a>'), 'public/icons/lab.svg': '<svg/>' });
  assert.deepEqual(config(logo.files).links, [{ label: 'My lab', url: 'https://lab.example', icon: '/icons/lab.svg' }]);
  assert.deepEqual(codes(logo), ['social-code']);
});

test('a map or a video at the bottom of the pages is named', () => {
  assert.ok(find(move({ 'src/components/layout/Footer.tsx': 'export default function Footer() {\n  return <footer><p>PRISM</p><iframe src="https://maps.example/ada" /></footer>;\n}\n' }), 'rest-menu'));
});

test('codes for signs become the signs, apart from those that Markdown needs', () => {
  const page = `export default function Talks() {
  return (
    <main>
      <h1>Talks &amp; <em>Lectures</em></h1>
      <p>I don&apos;t give many talks &mdash;&nbsp;but 1 &lt; 2, and an element is written &lt;div&gt;.</p>
      <Box title="What&apos;s new" />
    </main>
  );
}
const Box = ({ title }) => <h2>{title}</h2>;
`;
  const links = '<a href="https://lab.example/?a=1&amp;b=2">Lab &amp; group</a>\n<a href="https://code.example" aria-label="Tom &amp; Jerry"><Github /></a>';
  const { files } = move({ ...profile(links), 'src/app/talks/page.tsx': page });
  assert.equal(read(files, 'content/talks.toml').title, 'Talks & Lectures');
  assert.equal(files['content/talks.md'], "I don't give many talks — but 1 < 2, and an element is written &lt;div&gt;.\n\n## What's new\n");
  assert.deepEqual(config(files).links.map(({ label, url }: Record<string, string>) => [label, url]), [['Lab & group', 'https://lab.example/?a=1&b=2'], ['Tom & Jerry', 'https://code.example']]);
});

test('icons in the code are named by their data or by what screen readers say', () => {
  const list = "const more = [\n  {\n    name: 'Bilibili',\n    href: 'https://bilibili.example/ada',\n    icon: Tv,\n  },\n  { name: 'Mastodon', href: 'https://mastodon.example/@ada', icon: Tv },\n];\n";
  const icon = profile('<a href="https://code.example/ada" aria-label="My code"><Github /></a>\n<a href="https://nameless.example/ada"> <Github /> </a>');
  const moved = move({ 'src/components/home/Profile.tsx': `${list}${icon['src/components/home/Profile.tsx']}` });
  assert.deepEqual(config(moved.files).links.map(({ label, url }: Record<string, string>) => [label, url]), [
    ['Bilibili', 'https://bilibili.example/ada'], ['Mastodon', 'https://mastodon.example/@ada'], ['My code', 'https://code.example/ada'], [undefined, 'https://nameless.example/ada'],
  ]);
});

test('the script of PRISM 1 for light and dark stays behind, and its default is a setting', () => {
  const script = (code: string) => `<script dangerouslySetInnerHTML={{ __html: \`${code}\` }} />`;
  const start = "try {\n  const setting = JSON.parse(localStorage.getItem('theme-storage'))?.state?.theme || 'dark';\n  document.documentElement.setAttribute('data-theme', setting);\n} catch (e) {}";
  const layout = (...codes: string[]) => ({ 'src/app/layout.tsx': `export default function Layout() {\n  return <head>${codes.map(script).join('')}</head>;\n}\nconst footer = <Footer />;\n` });
  const { files } = move(layout(start, 'hello()'));
  assert.equal(config(files).theme.mode, 'dark');
  assert.equal(config(files).head.html.trim(), '<script>hello()</script>');
});

test('own components are kept, also when a standard page has replaced them', () => {
  const moved = move({
    ...adding('content/config.toml', '[[navigation]]\ntitle = "History"\ntype = "page"\ntarget = "history"\nhref = "/history"\n'),
    'content/history.toml': 'type = "timeline"\ntitle = "History"\n\n[[entries]]\ntitle = "Born"\ndate = "1815"\n',
    'src/components/pages/TimelinePage.tsx': 'export default function TimelinePage({ entries }) {\n  return <ol>{entries.map((entry) => <li key={entry.title}>{entry.title}</li>)}</ol>;\n}\n',
  });
  assert.match(moved.files['old-code/src/components/pages/TimelinePage.tsx.txt'], /TimelinePage/);
  assert.equal(find(moved, 'replaced')?.params.files, 'src/components/pages/TimelinePage.tsx');
  assert.match(describeReport(moved.report, 'en'), /your own components, are in old-code\//);
  assert.doesNotMatch(describeReport(move({ 'src/app/globals.css': ':root {\n  --accent: #123456;\n}\n' }).report, 'en'), /old-code/);
});
