import type { Path } from './fields.ts';
import { rules, type IssueCode, type Severity } from './rules.ts';

export interface Issue {
  severity: Severity;
  code: IssueCode;
  /** Path from the project folder. */
  file: string;
  /** Place of the field in a TOML file, such as ['navigation', 2, 'href']. */
  path?: Path;
  line?: number;
  /** Citation key of the BibTeX entry. */
  entry?: string;
  params: Record<string, string | number>;
  /** The whole paper is missing from the website because of this. */
  lost?: boolean;
}

/** Where an issue is. */
export type Place = Pick<Issue, 'file' | 'path' | 'line' | 'entry'>;
export type Report = (code: IssueCode, where: Place & Partial<Pick<Issue, 'params' | 'lost'>>) => void;
export type Locale = 'en' | 'zh';

/** ['navigation', 2, 'href'] is “href” in [[navigation]] no. 3. */
export function fieldName(path: Path, locale: Locale): string {
  const zh = locale === 'zh';
  const last = path.at(-1);
  const parent = path.slice(0, -1);
  if (typeof last === 'number') return zh ? `${fieldName(parent, locale)}的第 ${last + 1} 项` : `item ${last + 1} of ${fieldName(parent, locale)}`;

  const position = parent.at(-1);
  const block = parent.filter((part) => typeof part === 'string').join('.');
  if (!block) return `“${last}”`;
  if (typeof position === 'number') return zh ? `第 ${position + 1} 个 [[${block}]] 中的“${last}”` : `“${last}” in [[${block}]] no. ${position + 1}`;
  return zh ? `[${block}] 中的“${last}”` : `“${last}” in [${block}]`;
}

/** What is wrong and what to do about it, without the file and line. */
export function describeIssue(issue: Issue, locale: Locale, message = rules[issue.code][locale]): string {
  const params: Issue['params'] = { ...(issue.path && { field: fieldName(issue.path, locale) }), ...(issue.entry && { entry: issue.entry }), ...issue.params };

  const text = message.replace(/\{([a-z]+)\}/gi, (placeholder, name: string) => (name in params ? String(params[name]) : placeholder));
  return issue.lost ? text + (locale === 'zh' ? '修正之前，网站不会显示此论文。' : ' Until then, the website leaves this paper out.') : text;
}

/** One sentence that also names the file and the line. */
export function formatIssue(issue: Issue, locale: Locale): string {
  const { file, line } = issue;
  const text = describeIssue(issue, locale);
  if (locale === 'zh') return `${file}${line ? ` 第 ${line} 行` : ''}：${text}`;
  return `${file}${line ? `, line ${line}` : ''}: ${text}`;
}
