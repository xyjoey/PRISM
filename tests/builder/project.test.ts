import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freePath, type ProjectFiles } from '../../engine/builder/model/project.ts';

test('a new file gets a name that is free, also on disks that see no difference between capital and small letters', () => {
  const files: ProjectFiles = { texts: {}, assets: Object.fromEntries(['public/files/Report.pdf', 'public/Slides/talk.pdf', 'public/icons/a.svg', 'public/Icons/a.svg'].map((path) => [path, { size: 1 }])) };
  const cases: Array<[string, string, string]> = [
    ['public/files', 'Report.pdf', 'public/files/report-2.pdf'],
    ['public/files', 'My Talk (final).PDF', 'public/files/my-talk-final.pdf'],
    ['public/slides', 'Talk.pdf', 'public/Slides/talk-2.pdf'],
    ['public/slides', 'new.pdf', 'public/Slides/new.pdf'],
    ['public/icons', 'b.svg', 'public/icons/b.svg'],
    ['public/images', '图片.png', 'public/images/图片.png'],
    ['public', 'photo.jpg', 'public/photo.jpg'],
    // Windows has no files with such a name
    ['public/files', 'aux.pdf', 'public/files/aux-2.pdf'],
    ['public/slides', 'CON.tar.gz', 'public/Slides/con-2.tar.gz'],
    ['public/files', 'auxiliary.pdf', 'public/files/auxiliary.pdf'],
  ];
  for (const [folder, name, path] of cases) assert.equal(freePath(files, folder, name), path);
});
