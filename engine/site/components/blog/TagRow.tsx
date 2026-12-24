import { useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import Link from '@/Link';
import { useMessages } from '@/lib/i18n/useMessages';
import { cn } from '@/lib/utils';
import type { PostListData, PostTag } from '@/types/post';

/** So many tags stand above the posts, and the others behind a button. */
const FREQUENT = 8;

function TagLink({ href, active, title, count }: { href: string; active: boolean; title: string; count?: number }) {
    return (
        <Link href={href} prefetch={false} aria-current={active ? 'page' : undefined} className={cn('blog-chip', active ? 'bg-accent text-on-accent' : 'bg-(--chip) text-neutral-700 hover:text-accent')}>
            {title}
            {count !== undefined && <span className={cn('ml-1.5 tabular-nums', !active && 'text-neutral-500')}>{count}</span>}
        </Link>
    );
}

function chooseTags(tags: PostTag[], active?: PostTag): PostTag[] {
    if (tags.length <= FREQUENT) return tags;
    const several = tags.filter(({ count }) => count > 1);
    const shown = (several.length > 0 ? several : tags).slice(0, FREQUENT);
    return active && !shown.some(({ href }) => href === active.href) ? [...shown, active] : shown;
}

export default function TagRow({ blog, tag, tags }: Pick<PostListData, 'blog' | 'tag' | 'tags'>) {
    const messages = useMessages();
    const row = useRef<HTMLDivElement>(null);
    const all = useRef<HTMLDetailsElement>(null);
    const shown = chooseTags(tags, tag);

    useEffect(() => {
        // On phones the tag can be outside of the row
        const active = row.current?.querySelector<HTMLElement>('[aria-current]');
        if (active) row.current!.scrollLeft = active.offsetLeft - 24;

        const close = (event: Event) => {
            const isEscape = event instanceof KeyboardEvent && event.key === 'Escape';
            if (all.current?.open && (isEscape || !all.current.contains(event.target as Node))) all.current.open = false;
        };
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', close);
        return () => {
            document.removeEventListener('pointerdown', close);
            document.removeEventListener('keydown', close);
        };
    }, []);

    return (
        <nav aria-label={messages.blog.tag} className="blog-tags">
            <div ref={row} className="blog-tag-row">
                <TagLink href={blog.href} title={messages.common.all} active={!tag} />
                {shown.map((link) => <TagLink key={link.href} {...link} active={link.href === tag?.href} />)}
            </div>
            {tags.length > shown.length && (
                <details ref={all}>
                    <summary className="blog-chip cursor-pointer text-neutral-600 hover:text-accent">
                        {messages.blog.allTags}<span className="ml-1 hidden sm:inline">({tags.length})</span>
                        <ChevronDown className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
                    </summary>
                    <div className="blog-all-tags">
                        {tags.map((link) => <TagLink key={link.href} {...link} active={link.href === tag?.href} />)}
                    </div>
                </details>
            )}
        </nav>
    );
}
