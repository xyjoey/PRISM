import fs from 'node:fs';
import path from 'node:path';
import { checkContent, describeIssue, listComponents, type Issue, type Severity } from '../schema/index.ts';
import { isContentText } from '../bundle/project.ts';
import { listContent, listFiles, readContent } from './content.ts';

export type CheckFormat = 'text' | 'github' | 'json';

export interface CheckResult {
  text: string;
  errors: number;
  warnings: number;
}

const annotations: Record<Severity, string> = { error: 'error', warning: 'warning', hint: 'notice' };

/** Reads the site in a project folder and says what is wrong with it. */
export function runCheck({ root, format = 'text' }: { root: string; format?: CheckFormat }): CheckResult {
  const publicFolder = path.join(root, 'public');
  const publicFiles = Object.fromEntries(listFiles(publicFolder).map((file) => [file, fs.statSync(path.join(publicFolder, file)).size]));
  const components = listComponents(listFiles(path.join(root, 'custom')).map((file) => `custom/${file}`));
  const issues = checkContent(readContent(root), { publicFiles, components, otherFiles: listContent(root).filter((file) => !isContentText(file)) });

  const count = (severity: Severity) => issues.filter((issue) => issue.severity === severity).length;
  const errors = count('error');
  const warnings = count('warning');

  return { text: print(issues, errors, warnings, format), errors, warnings };
}

function print(issues: Issue[], errors: number, warnings: number, format: CheckFormat): string {
  if (format === 'json') {
    return JSON.stringify({ errors, warnings, issues: issues.map((issue) => ({ ...issue, message: describeIssue(issue, 'en') })) }, null, 2);
  }

  // What matters most comes last, where a terminal shows it
  const byWeight = [...issues.filter(({ severity }) => severity === 'hint'), ...issues.filter(({ severity }) => severity !== 'hint')];
  const lines = format === 'github' ? issues.map(annotate) : listByFile(byWeight);
  return [...lines, summarize(errors, warnings)].join('\n');
}

function listByFile(issues: Issue[]): string[] {
  const lines: string[] = [];
  let file = '';

  for (const issue of issues) {
    if (issue.file !== file) lines.push(...(file ? [''] : []), issue.file);
    file = issue.file;
    lines.push(`  ${issue.severity.padEnd(7)}  ${issue.line ? `line ${issue.line}: ` : ''}${describeIssue(issue, 'en')}`);
  }

  return lines.length > 0 ? [...lines, ''] : lines;
}

/** One line for GitHub Actions, which shows it next to the file. */
function annotate(issue: Issue): string {
  const escape = (text: string) => text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  const file = escape(issue.file).replace(/:/g, '%3A').replace(/,/g, '%2C');

  return `::${annotations[issue.severity]} file=${file}${issue.line ? `,line=${issue.line}` : ''}::${escape(describeIssue(issue, 'en'))}`;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function summarize(errors: number, warnings: number): string {
  if (errors > 0) return `Found ${plural(errors, 'error')} and ${plural(warnings, 'warning')}. Please fix the ${errors === 1 ? 'error' : 'errors'} first: content would be lost or a page would break.`;
  if (warnings > 0) return `Found ${plural(warnings, 'warning')} and no errors. The site can be built.`;
  return 'All good: no errors or warnings in your content.';
}
