import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { z } from 'zod';
import { runCheck, type CheckFormat } from '../../engine/node/check.ts';
import { readContent } from '../../engine/node/content.ts';
import { isClearDate } from '../../engine/schema/check-fields.ts';
import { closest } from '../../engine/schema/closest.ts';
import { aboutSchema, checkContent, configSchema, entrySchema, fieldMeta, itemsSchema, newsSchema, pageSchemas, postSchema, translatedConfigSchema, unwrap } from '../../engine/schema/index.ts';
import { rules } from '../../engine/schema/rules.ts';
import { edit, files, publicFiles, withFile, without } from './example-site.ts';

const repository = path.resolve(import.meta.dirname, '../..');
const codes = (...parameters: Parameters<typeof checkContent>) => checkContent(...parameters).map(({ code }) => code);

test('the content of this repository has no errors and no warnings', () => {
  const { text, errors, warnings } = runCheck({ root: repository });
  assert.deepEqual([errors, warnings], [0, 0], text);
});

test('every file of the example is named as one, apart from those that anybody could have written', () => {
  const named = checkContent(readContent(repository)).filter(({ code }) => code === 'template-text').map(({ file }) => file);
  const others = Object.keys(readContent(repository)).filter((file) => !named.includes(file));
  assert.deepEqual(others, ['content/blog.toml', 'content/publications.toml', 'content_zh/blog.toml', 'content_zh/publications.toml']);
});

describe('checkContent', () => {
  test('takes files from content/ where a translation has none', () => {
    const translated = { ...edit('content/bio.md', '(/slides.pdf)', '(/gone.pdf)'), 'content_zh/cv.md': files['content/cv.md'] };
    assert.deepEqual(codes(without('content_zh/bio.md'), { publicFiles }), []);
    assert.deepEqual(codes(translated, { publicFiles }), ['public-missing']);
  });

  test('checks translated files like the others', () => {
    const site = { ...withFile('content_zh/awards.toml', 'type = "card"\ntitle = "奖项"\n[[items]]\ntitle = "奖"\ntgas = ["a"]\n'), 'content_zh/publications.bib': '@article{a,}' };
    assert.deepEqual(
      checkContent(site, { publicFiles }).map(({ file, line, code }) => [file, line, code]),
      [['content_zh/publications.bib', 1, 'bib-empty'], ['content_zh/awards.toml', 5, 'misspelt-field']],
    );
  });

  test('takes what a translated page leaves out from the original', () => {
    const zh = 'title = "简历"\n';
    assert.deepEqual(codes(withFile('content_zh/cv.toml', zh), { publicFiles }), []);

    const site = { ...edit('content/cv.toml', 'cv.md', 'resume.md'), 'content_zh/cv.toml': zh };
    assert.deepEqual(checkContent(site, { publicFiles }).map(({ file, line, code }) => [file, line, code]).slice(0, 1), [['content/cv.toml', 4, 'source-missing']]);
    assert.equal(codes(site, { publicFiles }).filter((code) => code === 'source-missing').length, 1);
  });

  test('knows all fields that news show, and checks them', () => {
    const news = (fields: string) => withFile('content/news.toml', `[[news]]\ndate = "2026-01"\ncontent = "I won."\n${fields}`);
    assert.deepEqual(codes(news('title = "Prize"\nsubtitle = "Royal Society"\nplace = "London"\nlink = "https://prize.example"\ntags = ["a"]\nbadges = ["b"]\n'), { publicFiles }), []);
    assert.deepEqual(codes(news('title = "Prize"\nlink = "/gone.pdf"\n'), { publicFiles }), ['public-missing']);
    assert.deepEqual(codes(news('tilte = "Prize"\n'), { publicFiles }), ['misspelt-field']);
    const fieldsOf = (list: z.ZodType) => Object.keys((unwrap((unwrap(list) as z.ZodArray).element as z.ZodType) as z.ZodObject).shape);
    assert.deepEqual(fieldsOf(newsSchema.shape.news).sort(), fieldsOf(itemsSchema.shape.items).sort());
  });

  test('takes an empty file or list for a translation that is still to come', () => {
    const chinese = { 'content_zh/cv.md': '', 'content_zh/news.toml': '', 'content_zh/about.toml': 'title = "关于"\nsections = []\n', 'content_zh/awards.toml': 'title = "奖项"\nitems = []\n' };
    assert.deepEqual(codes({ ...files, ...chinese }, { publicFiles }), []);
    const site = { ...files, ...chinese, 'content/awards.toml': files['content/awards.toml'].replace('subtitle', 'subtilte'), 'content/cv.md': '[a](/gone.pdf)' };
    assert.deepEqual(checkContent(site, { publicFiles }).map(({ file, code }) => [file, code]), [['content/awards.toml', 'misspelt-field'], ['content/cv.md', 'public-missing']]);
  });

  test('says nothing about files in public/ when it does not know them', () => {
    assert.deepEqual(codes(edit('content/config.toml', '/ada.jpg', '/gone.jpg')), []);
    assert.deepEqual(codes(edit('content/config.toml', '/ada.jpg', '/gone.jpg'), { publicFiles }), ['public-missing']);
  });

  test('does not stop the build because of lists that people keep for themselves', () => {
    const list = '[[items]]\ntitle = "Reviewer"\nsubtitle = "Journal"\ndate = "2024"\n';
    const site = withFile('content/cv.toml', `${files['content/cv.toml']}\n${list}`);
    assert.deepEqual(codes(site, { publicFiles }), ['unknown-field']);
    assert.deepEqual(codes(withFile('content/config.toml', `${files['content/config.toml']}\n[[contacts]]\nname = "Lab"\n`), { publicFiles }), ['unknown-field']);
  });

  test('reports a file once, however often it is used', () => {
    const site = { ...edit('content/config.toml', 'enable_one_page_mode = false', 'enable_one_page_mode = true'), 'content/publications.bib': '@article{a, title = {A}, title = {B}, author = {Ada Lovelace}, year = {2020}}' };
    assert.deepEqual(codes(site, { publicFiles }), ['bib-repeated-field']);
  });

  test('goes on with the other files after a broken one', () => {
    const site = { ...edit('content/config.toml', '/ada.jpg', '/gone.jpg'), 'content/awards.toml': 'type = "card', 'content/publications.bib': '@article{a' };
    assert.deepEqual(codes(site, { publicFiles }).sort(), ['bib-unclosed-entry', 'public-missing', 'toml-open-text']);
  });

  test('takes fields and files with the names of object methods for what they are', () => {
    const site = edit('content/config.toml', '[features]', '[features]\nconstructor = "x"\ntoString = "y"');
    assert.deepEqual(codes(site, { publicFiles }), ['unknown-field', 'unknown-field']);
    assert.deepEqual(codes(edit('content/config.toml', '/ada.jpg', '/constructor'), { publicFiles }), ['public-missing']);
  });

  test('treats empty fields as not filled in', () => {
    let site = files;
    for (const field of ['favicon', 'avatar', 'email', 'location', 'location_url', 'google_scholar', 'orcid', 'github', 'linkedin', 'last_updated']) {
      site = { ...site, 'content/config.toml': site['content/config.toml'].replace(new RegExp(`^${field} = .*$`, 'm'), `${field} = ""`) };
    }
    assert.deepEqual(codes(site, { publicFiles }), []);
  });
});

describe('runCheck', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-check-'));
  after(() => fs.rmSync(folder, { recursive: true, force: true }));

  const run = (site: Record<string, string>, format?: CheckFormat) => {
    const root = fs.mkdtempSync(path.join(folder, 'site-'));
    const images = Object.fromEntries(Object.keys(publicFiles).map((file) => [`public/${file}`, '']));
    for (const [file, text] of Object.entries({ ...site, ...images })) {
      fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      fs.writeFileSync(path.join(root, file), text);
    }
    return runCheck({ root, format });
  };
  const broken = {
    ...edit('content/config.toml', 'target = "awards"', 'target = "award"'),
    'content/cv.md': '100% [gone](/gone.pdf)\n',
    'content/bio.md': 'Mail john.doe@example.com\n',
  };

  test('says in one line that all is well', () => {
    assert.deepEqual(run(files), { text: 'All good: no errors or warnings in your content.', errors: 0, warnings: 0 });
  });

  test('groups the problems by file and ends with their number', () => {
    const { text, errors, warnings } = run(broken);
    assert.deepEqual([errors, warnings], [1, 1]);
    assert.equal(text, `content/awards.toml
  hint     Nothing on the site uses this file, so add it to the menu or to a page, or delete it.

content/bio.md
  hint     line 1: “john.doe@example.com” is still the example text of the template, so replace it with your own or delete it.

content/config.toml
  error    line 56: The menu entry “Awards” leads to a page that does not exist, so change its target to “awards” or create content/award.toml.

content/cv.md
  warning  line 1: “/gone.pdf” does not exist, so put the file into public/ or correct the path.

Found 1 error and 1 warning. Please fix the error first: content would be lost or a page would break.`);
  });

  test('says which mistakes keep a paper off the website', () => {
    const { text } = run(edit('content/publications.bib', '{ada1844music,', '{ada 1844 music,'));
    assert.match(text, /“ada 1844 music” has a space .* Until then, the website leaves this paper out\./);
    assert.doesNotMatch(run(edit('content/publications.bib', 'volume = {3},', 'volume = {3}')).text, /leaves this paper out/);
  });

  test('writes annotations for GitHub', () => {
    const lines = run({ ...broken, 'content/a, 100%: b.md': '' }, 'github').text.split('\n');
    assert.match(lines[0], /^::error file=content\/config\.toml,line=56::The menu entry/);
    assert.ok(lines.some((line) => /^::notice file=content\/bio\.md,line=1::/.test(line)));
    assert.ok(lines.some((line) => line.startsWith('::notice file=content/a%2C 100%25%3A b.md::Nothing')));
    assert.match(lines.at(-1)!, /^Found 1 error and 1 warning\./);
  });

  test('writes JSON for other programs', () => {
    const { errors, warnings, issues } = JSON.parse(run(broken, 'json').text);
    assert.deepEqual([errors, warnings, issues.length], [1, 1, 4]);
    assert.deepEqual(issues[0], {
      severity: 'error', code: 'page-similar', file: 'content/config.toml', path: ['navigation', 2, 'target'], line: 56,
      params: { title: 'Awards', page: 'content/award.toml', suggestion: 'awards' },
      message: 'The menu entry “Awards” leads to a page that does not exist, so change its target to “awards” or create content/award.toml.',
    });
  });

  test('says what is missing in an empty folder', () => {
    assert.match(run({}).text, /^content\/config\.toml\n {2}error {4}This file is missing/);
  });
});

test('dates are clear in all common forms', () => {
  for (const date of [2024, '2024', '2025-11', '2025-11-18', '2025.2.3', '2025/12', 'November 18, 2025', '18 Nov 2025', '2025年11月', 'Fall 2024', '2021 – Present', '2019-2023', '2023.09 - 2024.01', 'Ongoing', '至今']) {
    assert.ok(isClearDate(date), String(date));
  }
  for (const date of ['2025-13', '2025-02-30', '2025-00', 'November 18', '18/11', 25, 20255]) assert.ok(!isClearDate(date), String(date));
});

test('a month is clear in every form that the website reads', () => {
  const months = ['{Aug.}', '{July-September}', '{Nov/Dec}', 'jul # "~4"', '{12 March}', '{6}', '{Summer}', '{13}'];
  const issues = checkContent({ ...files, 'content/publications.bib': months.map((month, index) => `@misc{m${index}, title = {T}, author = {A}, year = 2020, month = ${month}}`).join('\n') }, { publicFiles });
  assert.deepEqual(issues.filter(({ code }) => code === 'bib-month').map(({ entry }) => entry), ['m6', 'm7']);
});

test('only names that are close count as misspelt', () => {
  const names = ['title', 'last_updated', 'location_url', 'id', 'publications.bib'];
  for (const [name, expected] of [['tilte', 'title'], ['Title', 'title'], ['lastUpdate', 'last_updated'], ['location-url', 'location_url'], ['publication.bib', 'publications.bib']]) {
    assert.equal(closest(name, names), expected);
  }
  for (const name of ['subtitle', 'title_zh', 'location', 'is', 'x', '']) assert.equal(closest(name, names), undefined, name);
});

test('every rule tells the same in English and Chinese', () => {
  const placeholders = (text: string) => [...new Set(text.match(/\{[a-z]+\}/g))].sort();
  for (const [code, { en, zh }] of Object.entries(rules)) assert.deepEqual(placeholders(zh), placeholders(en), code);
});

test('every group of words has a heading, and not its name in the code', () => {
  const check = (schema: z.ZodType) => {
    for (const [name, field] of Object.entries((unwrap(schema) as z.ZodObject).shape as Record<string, z.ZodType>)) {
      if (!(unwrap(field) instanceof z.ZodObject)) continue;
      assert.match(fieldMeta(field)!.zh.title, /\p{Script=Han}/u, name);
      check(field);
    }
  };
  check(configSchema.shape.text);
});

test('every field has a title and a description in English and Chinese for forms', () => {
  const visit = (schema: z.ZodType, where: string) => {
    const meta = fieldMeta(schema);
    for (const text of [meta?.title, meta?.description, meta?.zh.title, meta?.zh.description]) assert.ok(text, `${where} has no label`);
    assert.match(meta!.description, /[^.]\.$|^[\w/]+\.toml$/, where);

    const inner = unwrap(schema);
    const fields = inner instanceof z.ZodArray ? unwrap(inner.element as z.ZodType) : inner;
    if (fields instanceof z.ZodObject) for (const [name, field] of Object.entries(fields.shape)) visit(field, `${where}.${name}`);
    // The type says nothing about how these are shown
    if (inner instanceof z.ZodUnion) assert.ok(meta!.control, `${where} needs a control`);
  };
  for (const [name, schema] of Object.entries({ configSchema, translatedConfigSchema, aboutSchema, newsSchema, entrySchema, postSchema, ...pageSchemas })) visit(schema, name);
});
