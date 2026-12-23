export const join = (...parts: string[]) => parts.join('/').split('/').filter(Boolean).join('/');

const path = { join };
export default path;
