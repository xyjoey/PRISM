import { useMemo, type MouseEvent, type SyntheticEvent } from 'react';
import { opensElsewhere } from '@/Link';
import { SITE_ROOT } from '@/lib/siteRoot';
import { cn } from '@/lib/utils';
import { isPageUrl, usePage } from '@/page-context';
import type { MarkdownHtml } from '@/types/markdown';

interface MarkdownProps {
    /** From renderMarkdown() in lib/markdown.ts */
    content: MarkdownHtml;
    /** For text from renderInline(), which stands inside a paragraph or a link */
    inline?: boolean;
    /** "markdown-compact" is for small places, such as cards. */
    className?: string;
}

export default function Markdown({ content, inline, className }: MarkdownProps) {
    const { root, navigate, prefetch } = usePage();
    // The same object each time, because React would load all pictures again for a new one
    const html = useMemo(() => ({ __html: content.html.replaceAll(SITE_ROOT, root) }), [content.html, root]);

    const pageOf = (event: SyntheticEvent) => {
        const anchor = (event.target as Element).closest('a');
        // Links to a place on the same page are left to the browser
        const leadsAway = anchor?.href && !anchor.getAttribute('href')!.startsWith('#');
        return leadsAway && isPageUrl(anchor, root) ? anchor : null;
    };
    const preload = (event: SyntheticEvent) => {
        const anchor = pageOf(event);
        if (anchor && !anchor.target) prefetch?.(new URL(anchor.href));
    };
    const open = (event: MouseEvent) => {
        const anchor = pageOf(event);
        if (!anchor || !navigate || opensElsewhere(event, anchor)) return;

        event.preventDefault();
        navigate(new URL(anchor.href));
    };

    const Tag = inline ? 'span' : 'div';
    return <Tag className={cn('markdown', className)} onClick={open} onMouseOver={preload} onTouchStart={preload} dangerouslySetInnerHTML={html} />;
}
