import { getFile, type ProjectFiles } from './project.ts';
import { EditRefused } from './toml.ts';

/** What came out of a change to many things */
export interface Outcome {
  files: ProjectFiles;
  /** Names of those that stay as they are, because their file cannot be changed safely */
  skipped: string[];
}

/** Changes one thing after the other. One that cannot be changed does not stop the others. */
export function changeEach<Item>(files: ProjectFiles, items: Item[], nameOf: (item: Item) => string, change: (files: ProjectFiles, item: Item) => ProjectFiles | Outcome, locked: string[] = []): Outcome {
  const skipped: string[] = [];
  let all = files;
  for (const item of items) {
    try {
      const result = change(all, item);
      const outcome = 'files' in result ? result : { files: result, skipped: [] };
      if (locked.some((path) => getFile(all, path) !== getFile(outcome.files, path))) {
        skipped.push(nameOf(item));
        continue;
      }
      all = outcome.files;
      skipped.push(...outcome.skipped);
    } catch (error) {
      if (!(error instanceof EditRefused)) throw error;
      skipped.push(nameOf(item));
    }
  }
  return { files: all, skipped: [...new Set(skipped)] };
}
