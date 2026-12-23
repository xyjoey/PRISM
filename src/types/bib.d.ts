declare module 'bibtex-parse-js' {
  interface Entry {
    entryType: string;
    citationKey: string;
    entryTags: Record<string, string>;
  }
  const bibtexParse: { toJSON(bibtex: string): Entry[] };
  export default bibtexParse;
}
