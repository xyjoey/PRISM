// How the old website was published, and other work that GitHub did for its owner.
import { isUnchanged } from './baseline.ts';
import type { Migration } from './migration.ts';

const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
/** Comments are no settings: the workflow of PRISM 1 had its trigger in one. */
const withoutComments = (text: string) => text.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');

export function moveWorkflows(site: Migration) {
  for (const [file, text] of Object.entries(site.old)) {
    if (!WORKFLOW.test(file) || isUnchanged(file, text)) continue;
    const settings = withoutComments(text);
    // Some publish other things than the website through a branch, such as numbers of citations
    const isPages = /actions\/deploy-pages/.test(settings) || (/gh-pages|github-pages-deploy-action/.test(settings) && /\b(npm|yarn|pnpm|npx|next)\b.*\bbuild\b/.test(settings));
    if (isPages && !/actions\/deploy-pages/.test(settings)) site.note('publish-source', { file });
    if (!isPages || /^\s*schedule:/m.test(settings)) site.note('workflow', { file });
  }
}
