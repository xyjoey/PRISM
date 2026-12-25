import { useEffect, useRef, type MouseEvent } from 'react';
import { ArrowUp, ChevronDown } from 'lucide-react';
import { comesAs } from '@/lib/entrance';
import { useMessages } from '@/lib/i18n/useMessages';
import { cn } from '@/lib/utils';
import type { Heading } from '@/types/markdown';
import { useCurrentHeading } from './useCurrentHeading';

interface PostContentsProps {
    headings: Heading[];
    /** Language of the post */
    locale: string;
}

function HeadingList({ headings, current }: { headings: Heading[]; current?: string }) {
    const top = Math.min(...headings.map(({ level }) => level));

    return (
        <ul>
            {headings.map(({ id, html, level }) => (
                <li key={id} className={cn(level > top && 'pl-3')}>
                    <a href={`#${id}`} aria-current={id === current ? 'location' : undefined} className="blog-contents-link wrap-anywhere" dangerouslySetInnerHTML={{ __html: html }} />
                </li>
            ))}
        </ul>
    );
}

/** The headings above the text, for windows without room next to it. */
export function ContentsAbove({ headings, locale }: PostContentsProps) {
    const { contents } = useMessages().blog;
    const close = (event: MouseEvent<HTMLElement>) => {
        if ((event.target as Element).closest('a')) event.currentTarget.closest('details')!.open = false;
    };

    return (
        <details style={comesAs(2)} className="animate-fade-in blog-contents-above">
            <summary>
                <span>{contents} · {headings.length}</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </summary>
            <nav lang={locale} aria-label={contents} onClick={close}><HeadingList headings={headings} /></nav>
        </details>
    );
}

/** The headings next to the text. They show where the reader is. */
export function ContentsBeside({ headings, locale }: PostContentsProps) {
    const messages = useMessages().blog;
    const box = useRef<HTMLElement>(null);
    const { current, isFarDown } = useCurrentHeading(headings.map(({ id }) => id));

    useEffect(() => {
        // Only the list scrolls, and not the page
        const link = box.current?.querySelector<HTMLElement>('[aria-current]');
        if (!link || !box.current) return;
        const { offsetTop, offsetHeight } = link;
        const { scrollTop, clientHeight } = box.current;
        if (offsetTop < scrollTop + 32) box.current.scrollTop = offsetTop - 32;
        else if (offsetTop + offsetHeight > scrollTop + clientHeight - 32) box.current.scrollTop = offsetTop + offsetHeight - clientHeight + 32;
    }, [current]);

    return (
        <aside style={comesAs(2)} className="animate-fade-in blog-contents-beside">
            <div className="sticky top-24 lg:top-28">
                <p className="mb-3 text-[0.8125rem] font-semibold text-primary">{messages.contents}</p>
                <nav ref={box} lang={locale} aria-label={messages.contents}><HeadingList headings={headings} current={current} /></nav>
                <a href="#top" tabIndex={isFarDown ? undefined : -1} className={cn('mt-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-neutral-500 hover:text-accent transition-all', !isFarDown && 'invisible opacity-0')}>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />{messages.backToTop}
                </a>
            </div>
        </aside>
    );
}
