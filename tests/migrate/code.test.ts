import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  assert.deepEqual([config(files).author.avatar_shape, config(files).author.avatar_position, config(files).theme.mode], ['circle', '50% 10%', 'dark']);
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
  assert.equal(footer('PRISM Lab, University of London'), 'PRISM Lab, University of London');
  assert.equal(footer('Last updated: Loading...'), undefined);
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
