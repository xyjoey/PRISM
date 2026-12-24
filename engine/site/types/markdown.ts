/** Markdown text that is ready to be shown. Made by lib/markdown.ts, drawn by components/ui/Markdown.tsx. */
export interface MarkdownHtml {
  html: string;
}

export interface Heading extends MarkdownHtml {
  id: string;
  /** 2 for the headings of a text's main parts */
  level: number;
}
