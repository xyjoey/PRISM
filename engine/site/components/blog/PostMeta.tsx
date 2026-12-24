import { Fragment } from 'react';
import { Pin } from 'lucide-react';
import Badges from '@/components/ui/Badges';
import Link from '@/Link';
import { useLocale, useSigns } from '@/lib/i18n/useLocale';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import type { PostSummary } from '@/types/post';

/** The page of the post has all of them. */
const MAX_TAGS = 4;

export function Draft() {
    const { blog } = useMessages();
    return <Badges badges={[{ label: blog.draft, color: '#d97706' }]} className="whitespace-nowrap" />;
}

/** Date, reading time, tags and badges of a post in a list. */
export function EntryFacts({ post }: { post: PostSummary }) {
    const locale = useLocale();
    const signs = useSigns();
    const { blog } = useMessages();

    return (
        <ul className="blog-facts">
            {post.draft && <li className="blog-fact-badges"><Draft /></li>}
            {post.pinned && <li className="text-accent"><Pin className="mr-1 inline-block h-3.5 w-3.5 align-[-0.125em]" aria-hidden="true" />{blog.pinned}</li>}
            {post.date && <li>{post.date}</li>}
            {post.minutes > 0 && <li>{blog.minutes.replace('{n}', String(post.minutes))}</li>}
            {post.textLocale !== locale && <li>{post.language}</li>}
            {post.tags.length > 0 && (
                <li className="blog-fact-tags">
                    {post.tags.slice(0, MAX_TAGS).map((tag, index) => (
                        <Fragment key={tag.href}>
                            {index > 0 && signs.list}
                            <Link href={tag.href} prefetch={false} className="hover:text-accent transition-colors">{tag.title}</Link>
                        </Fragment>
                    ))}
                </li>
            )}
            {post.badges.length > 0 && <li className="blog-fact-badges"><Badges badges={post.badges} /></li>}
        </ul>
    );
}

/** The line above the title of a post. */
export function PostFacts({ post, updated }: { post: PostSummary; updated?: string }) {
    const { blog } = useMessages();

    return (
        <ul className="blog-facts">
            {post.draft && <li {...shows(post, 'draft')} className="blog-fact-badges"><Draft /></li>}
            {post.date && <li {...shows(post, 'date')}>{post.date}</li>}
            {updated && updated !== post.date && <li {...shows(post, 'updated')}>{blog.updated} {updated}</li>}
            {post.minutes > 0 && <li>{blog.minutes.replace('{n}', String(post.minutes))}</li>}
            {post.badges.length > 0 && <li {...shows(post, 'badges')} className="blog-fact-badges"><Badges badges={post.badges} /></li>}
        </ul>
    );
}
