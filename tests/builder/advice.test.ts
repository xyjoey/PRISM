import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advice } from '../../engine/builder/model/advice.ts';
import { rules, type IssueCode } from '../../engine/schema/rules.ts';

const codes = Object.keys(rules) as IssueCode[];
const say = (code: IssueCode, locale: 'en' | 'zh', params = {}) => advice({ code, severity: rules[code].severity, file: 'content/config.toml', params }, locale);

test('messages in the Builder only use what the check says about a problem', () => {
  const placeholders = (text: string): string[] => text.match(/\{[a-z]+\}/gi) ?? [];
  for (const code of codes) {
    for (const locale of ['en', 'zh'] as const) {
      const known = placeholders(rules[code][locale]);
      assert.deepEqual(placeholders(say(code, locale)).filter((name) => !known.includes(name)), [], `${code}, ${locale}`);
    }
  }
});

test('people who fill in forms are not told to write into files', () => {
  assert.equal(say('site-address', 'zh'), '未填写网站地址，因此不会生成供搜索引擎使用的网站地图和博客 RSS。确定地址后，请在“网站设置”中填写。');
  assert.match(say('public-missing', 'en', { value: '/cv.pdf' }), /^The file “\/cv\.pdf” does not exist/);
  assert.equal(say('email', 'en'), rules.email.en);
});
