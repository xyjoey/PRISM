// The last look at a new website: is there anything that its owner would miss and that no rule has named?
import { checkContent, describeIssue } from '../schema/index.ts';
import { fieldName } from '../schema/issue.ts';
import { isUnchanged } from './baseline.ts';
import { asText } from './items.ts';
import { isTable, isText, type Migration } from './migration.ts';
import { KEPT } from './own-code.ts';
import { describeFinding } from './findings.ts';
import { basePathOf } from './head.ts';

/** Fields that say where something is or how it looks, and nothing to visitors */
const NO_WORDS = /^(type|id|slug|source|file|path|target|icon|layout|key|order|parent)$/;

function* textsIn(value: unknown, field = ''): Generator<{ field: string; text: string }> {
  const text = asText(value);
  if (isText(text)) yield { field, text: text.trim() };
  else if (Array.isArray(value)) for (const item of value) yield* textsIn(item, field);
  else if (isTable(value)) for (const [name, inner] of Object.entries(value)) yield* textsIn(inner, name);
}

const plain = (text: string) => text.replace(/\s+/g, '');

/** Names texts of the old TOML files that are neither on the new website nor in the report. */
export function reportLost(site: Migration) {
  const old = new Map(Object.entries(site.old));
  const now = plain([
    ...Object.entries(site.files).flatMap(([file, text]) => (file.endsWith('.toml') ? [...textsIn(site.read(file))].map((found) => found.text) : [text])),
    ...site.findings.map((finding) => describeFinding(finding, 'en')),
  ].join('\n'));
  const base = basePathOf(site) ?? '';

  for (const file of old.keys()) {
    if (!/^content(_[\w-]+)?\/.*\.toml$/.test(file) || isUnchanged(file, old.get(file)!)) continue;
    const named = site.findings.filter((finding) => finding.file === file).flatMap(({ code, params }) =>
      (code === 'item-fields' ? String(params.fields).split(', ') : code === 'date-of-template' ? ['last_updated'] : []));
    const lost = [...textsIn(site.parse(old.get(file)!))].filter(({ field, text }) =>
      !NO_WORDS.test(field) && !named.includes(field) && ![text, encodeURI(text), text.replace(base, '')].some((own) => now.includes(plain(own))));
    if (lost.length === 0) continue;
    const texts = [...new Set(lost.map(({ text }) => `“${text.length > 60 ? `${text.slice(0, 59)}…` : text}”`))];
    site.note('lost', { file, line: site.lineOf(file, new RegExp(`^\\s*${lost[0].field}\\s*=`)) }, { count: texts.length, texts: `${texts.slice(0, 5).join(', ')}${texts.length > 5 ? ', …' : ''}` });
  }
}

/** Whatever PRISM 2 does not understand in the new files belongs into the report as well. */
export function reportNewCheck(site: Migration) {
  const files = Object.fromEntries(Object.entries(site.files).filter(([path]) => !path.startsWith(`${KEPT}/`)));
  const sizes = Object.fromEntries(Object.entries(site.publicFiles).map(([path, bytes]) => [path, bytes.length]));

  for (const issue of checkContent(files, { publicFiles: sizes })) {
    // "npm run check" gives advice as well. Here only what gets lost counts.
    if (issue.severity === 'hint' && (issue.code !== 'unused-file' || isUnchanged(issue.file, site.old[issue.file] ?? ''))) continue;
    const place = { file: issue.file, line: issue.line };
    const field = issue.path?.filter((part) => typeof part === 'string').at(-1);
    // The check would call these useless, but the owner's own code may have shown them
    if (issue.code === 'unknown-field' && field && site.isInCode(field)) {
      if (site.findings.some(({ code, file, params }) => code === 'paper-keys' && file === issue.file && String(params.field).split('.').includes(field))) continue;
      site.note('field-of-code', place, { en: fieldName(issue.path!, 'en'), zh: fieldName(issue.path!, 'zh') });
    } else if (issue.code === 'unused-file' && site.isInCode(issue.file.split('/').at(-1)!.replace(/\.\w+$/, ''))) site.note('file-of-code', place);
    else site.note('check', place, { en: describeIssue(issue, 'en'), zh: describeIssue(issue, 'zh') });
  }
}
