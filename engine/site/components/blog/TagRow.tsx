import { useEffect, useLayoutEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import Link from '@/Link';
import { comesAs } from '@/lib/entrance';
import { useMessages } from '@/lib/i18n/useMessages';
import type { PostListData, PostTag } from '@/types/post';

/** So many tags stand above the posts, and the others behind a button. */
const FREQUENT = 8;

/** How far the row of a blog was moved to the side. Each list draws it anew. */
const moved = new Map<string, number>();

function TagLink({ href, active, title, count }: { href: string; active: boolean; title: string; count?: number }) {
    return (
        <Link href={href} prefetch={false} aria-current={active ? 'page' : undefined} className="choice">
            {title}
            {count !== undefined && <span className="ml-1 font-normal tabular-nums text-neutral-500">{count}</span>}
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

    useLayoutEffect(() => {
        const { current: tags } = row;
        const active = tags?.querySelector<HTMLElement>('[aria-current]');
        if (!tags || !active) return;
        const before = moved.get(blog.href);
        tags.scrollLeft = before ?? 0;

        // On phones the tag can be outside of the row
        const isOutside = active.offsetLeft < tags.scrollLeft || active.offsetLeft + active.offsetWidth > tags.scrollLeft + tags.clientWidth;
        const isCalm = before === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (isOutside) tags.scrollTo({ left: active.offsetLeft - 24, behavior: isCalm ? 'instant' : 'smooth' });
    }, [blog.href]);

    useEffect(() => {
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
        <nav aria-label={messages.blog.tag} style={comesAs(1)} className="blog-top animate-fade-up blog-tags">
            <div ref={row} onScroll={({ currentTarget }) => moved.set(blog.href, currentTarget.scrollLeft)} className="blog-tag-row">
                <TagLink href={blog.href} title={messages.common.all} active={!tag} />
                {shown.map((link) => <TagLink key={link.href} {...link} active={link.href === tag?.href} />)}
            </div>
            {tags.length > shown.length && (
                <details ref={all}>
                    <summary className="choice cursor-pointer">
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
