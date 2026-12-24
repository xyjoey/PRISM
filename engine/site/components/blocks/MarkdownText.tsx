import ReactMarkdown, { type Components } from 'react-markdown';
import ContentLink from '@/components/ui/ContentLink';
import { cn } from '@/lib/utils';

const components: Components = {
    h1: ({ children }) => <h1 className="text-3xl font-serif font-bold text-primary mt-8 mb-4">{children}</h1>,
    h2: ({ children }) => <h2 className="text-2xl font-serif font-bold text-primary mt-8 mb-4 border-b border-neutral-200 dark:border-neutral-800 pb-2">{children}</h2>,
    h3: ({ children }) => <h3 className="text-xl font-semibold text-primary mt-6 mb-3">{children}</h3>,
    p: ({ children }) => <p className="mb-4 last:mb-0">{children}</p>,
    ul: ({ children }) => <ul className="list-disc list-inside mb-4 space-y-1 ml-4">{children}</ul>,
    ol: ({ children }) => <ol className="list-decimal list-inside mb-4 space-y-1 ml-4">{children}</ol>,
    li: ({ children }) => <li className="mb-1">{children}</li>,
    a: ({ href = '', title, children }) => (
        <ContentLink
            href={href}
            title={title}
            className="text-accent font-medium transition-all duration-200 rounded hover:bg-accent/10 hover:shadow-sm"
        >
            {children}
        </ContentLink>
    ),
    blockquote: ({ children }) => (
        <blockquote className="border-l-4 border-accent/50 pl-4 italic my-4 text-neutral-600 dark:text-neutral-500">
            {children}
        </blockquote>
    ),
    strong: ({ children }) => <strong className="font-semibold text-primary">{children}</strong>,
    em: ({ children }) => <em className="italic text-neutral-600 dark:text-neutral-500">{children}</em>,
};

const cardComponents: Components = {
    ...components,
    p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
    ul: ({ children }) => <ul className="list-disc list-inside mb-3 space-y-1">{children}</ul>,
    ol: ({ children }) => <ol className="list-decimal list-inside mb-3 space-y-1">{children}</ol>,
    code: ({ children }) => <code className="px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-[0.95em]">{children}</code>,
};

interface MarkdownTextProps {
    children: string;
    /** Closer paragraphs, for cards and descriptions */
    small?: boolean;
    className?: string;
}

export default function MarkdownText({ children, small, className }: MarkdownTextProps) {
    return (
        <div className={cn('leading-relaxed', className)}>
            <ReactMarkdown components={small ? cardComponents : components}>{children}</ReactMarkdown>
        </div>
    );
}

const inlineComponents: Components = {
    ...components,
    p: ({ children }) => <>{children}</>,
    // Without a colour of its own, because the line can have any
    em: ({ children }) => <em className="italic">{children}</em>,
};
// "2025. A good year" and "- 3 degrees" are no lists here
const listSign = /^[ \t]*(\d*)([-+*#>.)])(?=[\s#])/gm;

/** One line of text with links, bold and italics, but without lists, headings and paragraphs. */
export function InlineMarkdown({ children }: { children: string }) {
    return (
        <ReactMarkdown allowedElements={['p', 'a', 'strong', 'em', 'code', 'br']} unwrapDisallowed components={inlineComponents}>
            {children.trim().replace(listSign, '$1\\$2')}
        </ReactMarkdown>
    );
}
