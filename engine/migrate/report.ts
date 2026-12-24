import { describeFinding, kindOf, type Kind, type Locale } from './findings.ts';
import type { Finding } from './migration.ts';

export interface Report {
  /** The release that the website started from, if it can be told */
  from?: string;
  findings: Finding[];
  /** Whether there is a folder old-code/ */
  keepsCode: boolean;
}

const frame = {
  en: {
    title: 'Your website has moved to PRISM 2',
    from: (version: string) => `The old website was made with PRISM ${version} and was not changed.`,
    unknown: 'The old website was not changed.',
    todo: 'Not taken over, please decide',
    look: 'Taken over by a rule, please look',
    done: 'Taken over',
    nothing: 'Everything was taken over.',
    kept: 'Code that was not taken over, and your own components, are in old-code/ as well. PRISM does not use that folder. Delete it, and this file, when you need them no more.',
    line: (line: number) => `line ${line}`,
    lines: (count: number) => `${count} ${count === 1 ? 'line' : 'lines'}`,
    words: (text: string) => `with the words “${text}”`,
  },
  zh: {
    title: '网站已迁移到 PRISM 2',
    from: (version: string) => `旧网站使用 PRISM ${version}，未作改动。`,
    unknown: '旧网站未作改动。',
    todo: '未迁移，需要处理',
    look: '已自动转换，请检查',
    done: '已迁移',
    nothing: '全部内容均已迁移。',
    kept: '未迁移的代码和自定义组件保存在 old-code/ 中。PRISM 不使用此文件夹，无需保留时可与本文件一并删除。',
    line: (line: number) => `第 ${line} 行`,
    lines: (count: number) => `${count} 行`,
    words: (text: string) => `包含“${text}”`,
  },
};

const KINDS: Kind[] = ['todo', 'look', 'done'];
/** More places of the same kind are only counted, so that people read to the end. */
const MAX_PLACES = 4;

export const countFindings = ({ findings }: Report): Record<Kind, number> =>
  Object.fromEntries(KINDS.map((kind) => [kind, findings.filter(({ code }) => kindOf(code) === kind).length])) as Record<Kind, number>;

export function describePlace({ file, line }: Finding, locale: Locale): string {
  if (!file) return '';
  return line ? `${file}${locale === 'zh' ? '，' : ', '}${frame[locale].line(line)}` : file;
}

function listPlaces(findings: Finding[], locale: Locale): string {
  // Every file with code that was left behind is named, with what visitors could read there
  if (findings[0].code.startsWith('rest-')) {
    return findings.map((finding) => {
      const { count, text } = finding.params;
      const about = [frame[locale].lines(Number(count)), ...(text ? [frame[locale].words(String(text))] : [])].join(locale === 'zh' ? '，' : ' ');
      return `\n  - \`${describePlace(finding, locale)}\`: ${about}`;
    }).join('');
  }
  const places = findings.map((finding) => describePlace(finding, locale)).filter(Boolean).map((place) => `\`${place}\``);
  const more = places.length - MAX_PLACES;
  const shown = [...places.slice(0, MAX_PLACES), ...(more > 0 ? [`+${more}`] : [])].join(locale === 'zh' ? '、' : ', ');
  return shown && ` (${shown})`;
}

/** The report as Markdown. */
export function describeReport(report: Report, locale: Locale): string {
  const words = frame[locale];
  const parts = KINDS.flatMap((kind) => {
    const own = report.findings.filter(({ code }) => kindOf(code) === kind);
    if (own.length === 0) return [];

    // The same sentence for several places is written once
    const groups = new Map<string, Finding[]>();
    for (const finding of own) {
      const text = describeFinding(finding, locale);
      groups.set(text, [...(groups.get(text) ?? []), finding]);
    }
    const lines = [...groups].map(([text, findings]) => `${kind === 'done' ? '-' : '- [ ]'} ${text}${listPlaces(findings, locale)}`);
    return [`## ${words[kind]}`, lines.join('\n')];
  });
  const hasTodo = report.findings.some(({ code }) => kindOf(code) !== 'done');

  return [`# ${words.title}`, report.from ? words.from(report.from) : words.unknown, ...(hasTodo ? [] : [words.nothing]), ...parts, ...(report.keepsCode ? [words.kept] : [])].join('\n\n') + '\n';
}
