import type { CSSProperties, ReactNode } from 'react';
import Link from '@/Link';
import { holds, type HasOrigin } from '@/lib/origin';
import { cn, type HeadingLevel } from '@/lib/utils';
import type { PostSummary } from '@/types/post';
import Cover from './Cover';
import { Draft } from './PostMeta';
import PostTitle from './PostTitle';

interface PostRowProps {
    post: Pick<PostSummary, 'title' | 'titleHtml' | 'href' | 'locale' | 'date' | 'draft' | 'cover'> & HasOrigin;
    heading: HeadingLevel;
    summary?: ReactNode;
    /** Below the heading of a year, where the title has to be enough */
    short?: boolean;
    withCover?: boolean;
    /** Its place among those that come in with the page. What a search has found is there at once. */
    style?: CSSProperties;
}

/** A post on one line: the date, and next to it the title. */
export default function PostRow({ post, heading: Heading, summary, short, withCover, style }: PostRowProps) {
    return (
        <article {...holds(post)} style={style} className={cn(style && 'animate-fade-up', 'blog-row group', short && 'blog-row-short')}>
            <p className="blog-row-date text-neutral-500">{post.date}</p>
            <div className="min-w-0 flex-1">
                <Heading lang={post.locale} className="font-semibold leading-snug text-primary">
                    <Link href={post.href} className="after:absolute after:inset-0 group-hover:text-accent transition-colors"><PostTitle post={post} /></Link>
                    {post.draft && <span className="ml-2"><Draft /></span>}
                </Heading>
                {summary && <p lang={post.locale} className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-500 line-clamp-1 wrap-anywhere">{summary}</p>}
            </div>
            {withCover && <Cover src={post.cover!} className="blog-row-cover" />}
        </article>
    );
}
