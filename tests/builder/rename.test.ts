import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { postsOf } from '../../engine/builder/model/posts.ts';
import { newFilePath, newPageAddress, newPostFile, renameFile, renamePageAddress, renamePost, sectionsWith, usesOfFile, usesOfPages } from '../../engine/builder/model/rename.ts';
import { languagesOf, pagesOf } from '../../engine/builder/model/site.ts';
import { readTable } from '../../engine/builder/model/toml.ts';
import { blogSite, withTexts } from './big-changes.ts';
import { example, problemsIn } from './files.ts';

const [english] = languagesOf(example);
const rename = (files: ProjectFiles, from: string, to: string, locked?: string[]) => renameFile(files, `public/${from}`, `public/${to}`, locked);
/** The text that a file has after a picture got another name */
const renamedIn = (file: string, text: string, from = 'images/a.png', to = 'images/b.png') => rename(withTexts({ [file]: text }, { [from]: 10 }), from, to).files.texts[file];

describe('a file with another name', () => {
  test('is followed by everything that uses it, and nothing else changes', () => {
    const { files, skipped } = rename(example, 'ada.jpg', 'me.jpg');
    assert.deepEqual(skipped, []);
    assert.ok(files.assets['public/me.jpg'] && !files.assets['public/ada.jpg']);
    assert.equal(files.texts['content/config.toml'], example.texts['content/config.toml'].replace('/ada.jpg', '/me.jpg'));
    assert.equal(files.texts['content/bio.md'], example.texts['content/bio.md'].replace('/ada.jpg', '/me.jpg'));
    assert.equal(files.texts['content/cv.md'], example.texts['content/cv.md']);
    assert.deepEqual(problemsIn(files), []);
  });

  test('is only found as a whole', () => {
    const text = '![a](/images/a.png) ![b](/images/a.png.png) ![c](/more/images/a.png) ![d](/images/aa.png) a.png /images/a.png\n';
    assert.equal(renamedIn('content/bio.md', text), text.replace('](/images/a.png)', '](/images/b.png)'));
  });

  test('is found in every way of writing Markdown and HTML', () => {
    const text = [
      '![](../images/a.png "A title") [![](/images/a.png)](/images/a.png?v=2#top)',
      '<img alt="x" src="/images/a.png"> <img src=\'/images/a.png\' srcset="/images/a.png 1x, /images/c.png 2x">',
      '[ref]: </images/a.png> "Title"',
      '[full](https://ada.example.org/images/a.png) [other](https://example.org/images/a.png)',
    ].join('\n');
    const expected = text.replaceAll('/images/a.png', '/images/b.png').replace('example.org/images/b.png) [other](https://example.org/images/b.png', 'example.org/images/b.png) [other](https://example.org/images/a.png');
    assert.equal(renamedIn('content/bio.md', text), expected);
  });

  test('is found as the address of a video by itself', () => {
    const files = withTexts({ 'content/bio.md': 'See /run.mp4\n\n/run.mp4\n\n> /run.mp4\r\n' }, { 'run.mp4': 10 });
    assert.equal(usesOfFile(files, 'public/run.mp4').length, 2);
    assert.equal(rename(files, 'run.mp4', 'walk.mp4').files.texts['content/bio.md'], 'See /run.mp4\n\n/walk.mp4\n\n> /walk.mp4\r\n');
  });

  test('stays as it is in code that is only shown', () => {
    const text = '`![](/images/a.png)`\n\n```md\n![](/images/a.png)\n```\n\n![](/images/a.png)\n';
    assert.equal(renamedIn('content/bio.md', text), '`![](/images/a.png)`\n\n```md\n![](/images/a.png)\n```\n\n![](/images/b.png)\n');
  });

  test('is found in styles and in the folder of a field of a paper', () => {
    assert.equal(renamedIn('content/my.css', 'main { background: url("/images/a.png"); } /* a.png */\n'), 'main { background: url("/images/b.png"); } /* a.png */\n');
    const { files } = rename(example, 'papers/engine.png', 'papers/new.png');
    assert.equal(files.texts['content/publications.bib'], example.texts['content/publications.bib'].replace('{engine.png}', '{new.png}'));
    assert.deepEqual(problemsIn(files), []);
  });

  test('can have letters that need care in an address', () => {
    assert.equal(renamedIn('content/bio.md', '![](/my%20pic.png) ![](/%E5%9B%BE.png)\n', 'my pic.png', 'new.png'), '![](/new.png) ![](/%E5%9B%BE.png)\n');
    assert.equal(renamedIn('content/bio.md', '![](/图.png)\n', '图.png', '照片.png'), '![](/照片.png)\n');
  });

  test('keeps its folder and its ending, and never takes the name of another one', () => {
    const files = withTexts({}, { 'images/a.png': 1, 'images/B.png': 1 });
    assert.equal(newFilePath(files, 'public/images/a.png', ' My new / picture.png '), 'public/images/My-new-picture.png');
    assert.equal(newFilePath(files, 'public/images/a.png', 'b'), 'public/images/b-2.png');
    assert.equal(newFilePath(files, 'public/images/a.png', 'a.png'), 'public/images/a.png');
    assert.equal(newFilePath(files, 'public/images/a.png', 'aux'), 'public/images/aux-2.png');
    // Capital letters matter on the finished website
    assert.equal(newFilePath(files, 'public/images/B.png', 'b'), 'public/images/b.png');
  });

  test('is a website of its own if its address is only that of the folder', () => {
    const page = 'public/projects/demo/index.html';
    const text = '[demo](/projects/demo/) [top](../projects/demo#top) [file](/projects/demo/index.html) [data](/projects/demo/data.csv)\n';
    const files = withTexts({ 'content/cv.md': text }, { 'projects/demo/index.html': 1, 'projects/demo/data.csv': 1 });
    assert.equal(usesOfFile(files, page).length, 3);
    const { files: renamed } = renameFile(files, page, newFilePath(files, page, 'start'));
    assert.equal(renamed.texts['content/cv.md'], '[demo](/projects/demo/start.html) [top](../projects/demo/start.html#top) [file](/projects/demo/start.html) [data](/projects/demo/data.csv)\n');
    assert.deepEqual(problemsIn(renamed), problemsIn(files));
  });

  test('names what could not be changed', () => {
    const { files, skipped } = rename(example, 'ada.jpg', 'me.jpg', ['content/bio.md']);
    assert.deepEqual(skipped, ['content/bio.md']);
    assert.equal(files.texts['content/bio.md'], example.texts['content/bio.md']);
    assert.match(files.texts['content/config.toml'], /me\.jpg/);
  });

  test('tells where it is used', () => {
    assert.deepEqual(usesOfFile(example, 'public/ada.jpg').map(({ file, path, line }) => [file, path?.join('.') ?? line]), [['content/config.toml', 'author.avatar'], ['content/bio.md', 2]]);
    assert.deepEqual(usesOfFile(example, 'public/papers/engine.png').map(({ file, paper, field }) => [file, paper, field]), [['content/publications.bib', 0, 'preview']]);
  });
});

describe('a page with another address', () => {
  test('takes its files, its place in the menus and all links along', () => {
    assert.equal(newPageAddress(example, 'publications', 'My Papers'), 'my-papers');
    const { files, skipped } = renamePageAddress(example, 'publications', 'my-papers');
    assert.deepEqual(skipped, []);
    assert.ok(files.texts['content/my-papers.toml'] && !files.texts['content/publications.toml']);
    assert.match(files.texts['content/bio.md'], /\[papers\]\(\/my-papers\)/);
    assert.match(files.texts['content/awards.toml'], /\[notes\]\(\/my-papers\)/);
    assert.match(files.texts['content_zh/config.toml'], /target = "my-papers"\nhref = "\/my-papers"/);
    assert.deepEqual(problemsIn(files), []);
  });

  test('never takes the address of another page', () => {
    assert.equal(newPageAddress(example, 'awards', 'cv'), 'cv-2');
    assert.equal(newPageAddress(example, 'cv', 'CV'), 'cv');
    assert.equal(newPageAddress(example, 'cv', 'Con'), 'con-2');
    assert.equal(newPageAddress(example, 'cv', '我的简历'), '');
    assert.equal(newPageAddress(renamePageAddress(example, 'awards', 'cv-2').files, 'cv-2', 'cv'), 'cv-2');
    // The text of the page has kept its name, cv.md
    const { files } = renamePageAddress(example, 'cv', 'resume');
    assert.equal(newPageAddress(files, 'resume', 'cv'), 'cv');
    assert.deepEqual(renamePageAddress(files, 'resume', 'cv').files.texts, example.texts);
  });

  test('leaves the files below its old address where they are', () => {
    const text = '[demo](/cv/demo/) [flyer](/cv/flyer.pdf) [notes](/cv/notes) [part](/cv#work)\n';
    const files = withTexts({ 'content/awards.md': text }, { 'cv/demo/index.html': 1, 'cv/flyer.pdf': 1, 'cv/notes.html': 1 });
    assert.equal(renamePageAddress(files, 'cv', 'resume').files.texts['content/awards.md'], text.replace('/cv#', '/resume#'));
  });

  test('keeps the posts of a blog in their folder', () => {
    const { files } = renamePageAddress(blogSite, 'blog', 'journal');
    assert.equal(readTable(files, 'content/journal.toml')?.source, 'blog');
    assert.ok(files.texts['content/blog/engine.md'].includes('[other notes](/journal/notes-2/)'));
    assert.equal(postsOf(files, 'blog', english).length, 4);
    assert.ok(files.texts['content_zh/blog/engine.md'].includes('(/journal/notes#first)'));
    assert.deepEqual(problemsIn(files).filter((problem) => !/link-draft|post-settings/.test(problem)), []);
  });
});

describe('a post with another address', () => {
  test('changes in all languages, and the links follow', () => {
    const name = newPostFile(blogSite, 'blog/notes.md', 'A primer');
    assert.equal(name, 'blog/a-primer.md');
    const { files } = renamePost(blogSite, 'blog/notes.md', name);
    assert.ok(files.texts['content/blog/engine.md'].includes('[the notes](../a-primer/)'));
    assert.ok(files.texts['content/blog/engine.md'].includes('[other notes](/blog/notes-2/)'));
    assert.ok(files.texts['content_zh/blog/engine.md'].includes('(/blog/a-primer#first)'));
    assert.equal(files.texts['content/blog/a-primer.md'], blogSite.texts['content/blog/notes.md']);
  });

  test('keeps the date that was only in its name', () => {
    const files = withTexts({ ...blogSite.texts, 'content/blog/2024-01-02-old.md': '---\ntitle: Old\n---\n\nText.\n' });
    const next = renamePost(files, 'blog/2024-01-02-old.md', 'blog/new.md');
    assert.match(next.files.texts['content/blog/new.md'], /date: 2024-01-02/);
  });

  test('stays a post, and does not take the name of one in another language', () => {
    assert.equal(newPostFile(blogSite, 'blog/notes.md', 'README'), 'blog/readme-2.md');
    assert.equal(newPostFile(blogSite, 'blog/notes.md', 'Notes'), 'blog/notes.md');
    assert.equal(newPostFile(blogSite, 'blog/notes-2.md', 'notes'), 'blog/notes-2.md');
    const files = withTexts({ ...blogSite.texts, 'content_zh/blog/only-here.md': 'x' });
    assert.equal(newPostFile(files, 'blog/notes.md', 'only here'), 'blog/only-here-2.md');
  });
});

test('says what else leads to a page before it is deleted', () => {
  const places = usesOfPages(example, ['publications'], (file) => file.endsWith('/publications.toml'));
  assert.deepEqual(places.map(({ file }) => file).sort(), ['content/awards.toml', 'content/bio.md']);
  const files = withTexts({ 'content/cv.toml': `${example.texts['content/cv.toml']}\n[[sections]]\ntype = "cards"\nsource = "awards.toml"\n` });
  assert.deepEqual(sectionsWith(files, 'awards').map(({ file }) => file), ['content/cv.toml']);
  assert.equal(pagesOf(example, english).length, 5);
});
