import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { labelsOf, namesIn, renameInLabel, renameName } from '../../engine/builder/model/names.ts';
import { changeEach } from '../../engine/builder/model/outcome.ts';
import { duplicatePost, newPostName, postsOf, publicIn, removePost, setDraft, setTags, translatePost, type Post } from '../../engine/builder/model/posts.ts';
import type { ProjectFiles } from '../../engine/builder/model/project.ts';
import { languagesOf, pagesOf, removePage } from '../../engine/builder/model/site.ts';
import { readTable } from '../../engine/builder/model/toml.ts';
import { blogSite, withTexts } from './big-changes.ts';
import { example, problemsIn } from './files.ts';

const [english] = languagesOf(blogSite);
const posts = postsOf(blogSite, 'blog', english);
const named = (name: string) => posts.find((post) => post.name === `blog/${name}.md`)!;

const badges = withTexts({
  'content/config.toml': `${example.texts['content/config.toml']}\n# My labels\n[[badges]]\nname = "Oral"\nlabel = "🎤 Oral"\ncolor = "#aa0000" # red\n`,
  'content/publications.bib': example.texts['content/publications.bib'].replace('selected  = {true}', '').replace('preview = {engine.png}', 'preview = {engine.png},\n  badges = {Best Paper, oral}').replace("note = {Invited}", 'badges = {Oral; Spotlight},\n  note = {Invited}'),
});

describe('names', () => {
  test('are counted without looking at capital letters', () => {
    assert.deepEqual(namesIn(blogSite).filter(({ kind }) => kind === 'tag').map(({ name, count }) => [name, count]), [['History', 3], ['Machines', 1], ['Programs', 1]]);
    assert.deepEqual(namesIn(example).filter(({ kind }) => kind === 'keyword').map(({ name }) => name), ['engines', 'programs']);
  });

  test('of tags change in posts, cards and translations', () => {
    const { files, skipped } = renameName(blogSite, 'tag', 'History', 'Past');
    assert.deepEqual(skipped, []);
    assert.equal(files.texts['content/blog/engine.md'], blogSite.texts['content/blog/engine.md'].replace('[History,', '[Past,'));
    assert.match(files.texts['content_zh/blog/engine.md'], /tags: \[Past\]|tags:\n\s*- Past/);
    assert.match(files.texts['content/awards.toml'], /tags = \["Past", "Programs"\]/);
    // A title that YAML could not read got its quotes on the way
    assert.match(files.texts['content/blog/notes.md'], /title: "Notes: a primer"/);
    assert.equal(namesIn(files).some(({ name }) => name.toLowerCase() === 'history'), false);
  });

  test('become one with a name that is there already', () => {
    const { files } = renameName(blogSite, 'tag', 'Machines', 'History');
    assert.deepEqual(readTable(files, 'content/blog/engine.md')?.tags, ['History']);
  });

  test('of badges change in papers and where they have their colour', () => {
    const { files } = renameName(badges, 'badge', 'Oral', 'Oral talk');
    assert.match(files.texts['content/publications.bib'], /badges = \{Best Paper, Oral talk\}/);
    assert.match(files.texts['content/publications.bib'], /badges = \{Oral talk; Spotlight\}/);
    assert.match(files.texts['content/config.toml'], /# My labels\n\[\[badges\]\]\nname = "Oral talk"\nlabel = "🎤 Oral talk"\ncolor = "#aa0000" # red/);
    assert.deepEqual(problemsIn(files), problemsIn(badges));
    assert.deepEqual(labelsOf(files, 'oral TALK').map(({ label }) => label), ['🎤 Oral talk']);
    assert.deepEqual([renameInLabel('Moral', 'Oral', 'Talk'), renameInLabel('ORAL (5%)', 'oral', 'Talk $&')], ['Moral', 'Talk $& (5%)']);
  });

  test('in a file that nobody can read stay, and the file is named', () => {
    const files = withTexts({ ...blogSite.texts, 'content/blog/broken.md': '---\ntitle: "Open\ntags: [History]\n---\n' });
    assert.deepEqual(renameName(files, 'tag', 'History', 'Past').skipped, ['content/blog/broken.md']);
    assert.deepEqual(renameName(files, 'tag', 'Machines', 'Engines').skipped, []);
  });

  test('can be taken out everywhere', () => {
    const { files } = renameName(badges, 'badge', 'Oral', undefined);
    assert.match(files.texts['content/publications.bib'], /badges = \{Best Paper\}/);
    assert.match(files.texts['content/publications.bib'], /badges = \{Spotlight\}/);
    assert.doesNotMatch(files.texts['content/config.toml'], /badges|Talk/);
  });

  test('do not come back from the original when a translation loses its last one', () => {
    const chinese = { name: 'blog/engine.md', file: 'content_zh/blog/engine.md', tags: ['History'] } as Post;
    assert.equal(readTable(setTags(blogSite, chinese, () => []), chinese.file)?.tags, false);
    const { files } = renameName(blogSite, 'tag', 'History', undefined);
    assert.deepEqual(['content', 'content_zh'].map((folder) => readTable(files, `${folder}/blog/engine.md`)?.tags), [['Machines'], false]);
    assert.deepEqual(problemsIn(files), problemsIn(blogSite));
  });
});

describe('many posts at once', () => {
  test('are read as the website reads them, newest first', () => {
    assert.deepEqual(posts.map(({ title, isDraft }) => [title, isDraft]), [['More notes', false], ['Notes: a primer', true], ['The engine', false], ['broken', false]]);
  });

  test('become drafts, and what cannot be changed is named and stays', () => {
    const { files, skipped } = changeEach(blogSite, posts, ({ title }) => title, (all, post) => setDraft(all, post, true), ['content/blog/notes-2.md']);
    assert.deepEqual(skipped.sort(), ['More notes', 'broken']);
    assert.equal(files.texts['content/blog/broken.md'], blogSite.texts['content/blog/broken.md']);
    assert.equal(files.texts['content/blog/notes-2.md'], blogSite.texts['content/blog/notes-2.md']);
    assert.equal(files.texts['content/blog/engine.md'], blogSite.texts['content/blog/engine.md'].replace('Machines]\n', 'Machines]\ndraft: true\n'));
  });

  test('are published and taken back in one language, and the other one stays as it is', () => {
    const posts = (original: string, translation: string) => withTexts({ 'content/blog/new.md': `---\ntitle: New\n${original}---\n`, 'content_zh/blog/new.md': `---\ntitle: 新\n${translation}---\n` });
    for (const original of ['', 'draft: true\n']) {
      for (const translation of ['', 'draft: true\n', 'draft: false\n']) {
        for (const isDraft of [true, false]) {
          for (const [folder, other] of [['content', 'content_zh'], ['content_zh', 'content']]) {
            const before = posts(original, translation);
            const after = setDraft(before, { name: 'blog/new.md', file: `${folder}/blog/new.md` }, isDraft);
            const isShown = (files: ProjectFiles, where: string) => publicIn(files, 'blog/new.md').includes(where);
            assert.equal(isShown(after, folder), !isDraft);
            assert.equal(isShown(after, other), isShown(before, other), JSON.stringify([original, translation, isDraft, folder]));
          }
        }
      }
    }

    // The setting is only written where it says something
    const text = (files: ProjectFiles, folder: string) => files.texts[`${folder}/blog/new.md`];
    const unfinished = posts('draft: true\n', 'draft: true\n');
    const chinese = setDraft(unfinished, { name: 'blog/new.md', file: 'content_zh/blog/new.md' }, false);
    assert.deepEqual([text(chinese, 'content'), text(chinese, 'content_zh')], [text(unfinished, 'content'), '---\ntitle: 新\ndraft: false\n---\n']);
    const both = setDraft(chinese, { name: 'blog/new.md', file: 'content/blog/new.md' }, false);
    assert.deepEqual([text(both, 'content'), text(both, 'content_zh')], ['---\ntitle: New\n---\n', text(chinese, 'content_zh')]);
    const back = setDraft(posts('', ''), { name: 'blog/new.md', file: 'content/blog/new.md' }, true);
    assert.deepEqual([text(back, 'content'), text(back, 'content_zh')], ['---\ntitle: New\ndraft: true\n---\n', '---\ntitle: 新\ndraft: false\n---\n']);
  });

  test('are published, get tags and lose them', () => {
    assert.equal(postsOf(setDraft(blogSite, named('notes'), false), 'blog', english).some(({ isDraft }) => isDraft), false);
    const tagged = setTags(blogSite, named('notes-2'), (tags) => [...tags, 'New']);
    assert.match(tagged.texts['content/blog/notes-2.md'], /tags: \[New\]|tags:\n\s*- New/);
    assert.doesNotMatch(setTags(blogSite, named('notes'), () => []).texts['content/blog/notes.md'], /tags/);
  });

  test('start in one language, and a translation follows the date of the original', () => {
    assert.equal(newPostName(blogSite, 'blog', 'Engine'), 'blog/engine-2.md');
    assert.equal(newPostName(blogSite, 'blog', 'Readme'), 'blog/readme-2.md');
    const { texts } = translatePost(blogSite, 'blog/notes.md', 'content_zh');
    assert.equal(texts['content_zh/blog/notes.md'], '---\ntitle: "Notes: a primer"\ntags: [history]\ndraft: true\n---\n\nText.\n');
  });

  test('a new translation is a draft, and visitors go on reading what is there', () => {
    const open = setDraft(blogSite, named('notes'), false);
    assert.deepEqual(publicIn(translatePost(open, 'blog/notes.md', 'content_zh'), 'blog/notes.md'), ['content']);

    // The Chinese post was there first, and says nothing about drafts
    const chinese = withTexts({ ...blogSite.texts, 'content_zh/blog/new.md': '---\ntitle: 新\n---\n' });
    const begun = translatePost(chinese, 'blog/new.md', 'content', 'content_zh');
    assert.deepEqual(publicIn(begun, 'blog/new.md'), ['content_zh']);
    assert.deepEqual(publicIn(setDraft(begun, { name: 'blog/new.md', file: 'content/blog/new.md' }, false), 'blog/new.md').sort(), ['content', 'content_zh']);

    // Not even the original goes out with a draft of both
    const hidden = setDraft(blogSite, named('notes'), true);
    const both = translatePost(hidden, 'blog/notes.md', 'content_zh');
    assert.deepEqual(publicIn(both, 'blog/notes.md'), []);
    assert.deepEqual(publicIn(setDraft(both, named('notes'), false), 'blog/notes.md'), ['content']);
  });

  test('go with their page', () => {
    const { index } = pagesOf(blogSite, english).find(({ name }) => name === 'blog')!;
    assert.deepEqual(Object.keys(removePage(blogSite, index).texts).filter((file) => file.includes('blog')), []);
    const shared = withTexts({ ...blogSite.texts, 'content/config.toml': blogSite.texts['content/config.toml'].replace('[theme]', '[[navigation]]\ntitle = "Log"\ntype = "page"\ntarget = "log"\nhref = "/log"\n\n[theme]'), 'content/log.toml': 'type = "blog"\nsource = "blog"\n' });
    assert.equal(postsOf(removePage(shared, index), 'blog', english).length, 4);
  });

  test('are deleted and copied in all languages', () => {
    assert.deepEqual(Object.keys(removePost(blogSite, 'blog/engine.md').texts).filter((file) => file.includes('engine.md')), []);
    const { files, name } = duplicatePost(blogSite, 'blog/engine.md', (title) => `${title} (copy)`);
    assert.equal(name, 'blog/engine-2.md');
    assert.deepEqual([files.texts['content/blog/engine-2.md'], files.texts['content_zh/blog/engine-2.md']].map((text) => /title: (.*)/.exec(text)![1]), ['The engine (copy) # as it was', '分析机 (copy)']);
    assert.deepEqual(publicIn(files, name), []);
    assert.deepEqual(publicIn(setDraft(files, { name, file: `content/${name}` }, false), name), ['content']);
  });
});
