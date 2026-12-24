import { cn } from '@/lib/utils';
import Badges from '@/components/ui/Badges';
import Link from '@/Link';
import { useLocale } from '@/lib/i18n/useLocale';
import { useMessages } from '@/lib/i18n/useMessages';
import type { PlaceLink, PostSummary } from '@/types/post';

const chip = 'text-xs px-2 py-1 rounded border transition-colors';

/** A tag that leads to the posts with it. */
export function TagLink({ tag, active, count }: { tag: PlaceLink; active?: boolean; count?: number }) {
    return (
        <Link
            href={tag.href}
            prefetch={false}
            aria-current={active ? 'page' : undefined}
            className={cn(
                chip,
                active
                    ? 'bg-accent text-on-accent border-accent'
                    : 'text-neutral-600 bg-neutral-50 dark:bg-neutral-800/50 border-neutral-100 dark:border-neutral-800 hover:border-accent hover:text-accent',
            )}
        >
            {tag.title}
            {count !== undefined && <span className="ml-1 opacity-60">{count}</span>}
        </Link>
    );
}

/** One line below the title: date, reading time, and what else there is to know. */
export function PostFacts({ post, updated }: { post: PostSummary; updated?: string }) {
    const locale = useLocale();
    const { blog } = useMessages();
    const facts = [
        post.date,
        updated && updated !== post.date && `${blog.updated} ${updated}`,
        blog.minutes.replace('{n}', String(post.minutes)),
        post.locale !== locale && post.language,
    ].filter(Boolean);

    return (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
            {post.draft && <span className="rounded bg-warning/15 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-warning">{blog.draft}</span>}
            {post.pinned && <span className="rounded bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent-dark">{blog.pinned}</span>}
            <span>{facts.join(' · ')}</span>
            <Badges badges={post.badges} />
        </p>
    );
}
