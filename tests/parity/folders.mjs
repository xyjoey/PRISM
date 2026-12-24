import path from 'node:path';

export const project = path.resolve(import.meta.dirname, '../..');
/** Everything the comparison writes. Ignored by git. */
export const work = path.join(project, '.parity');
