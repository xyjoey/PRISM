/** Text the way it is compared: without Markdown, punctuation, spaces and capital letters. */
export const compact = (text: string) => text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
