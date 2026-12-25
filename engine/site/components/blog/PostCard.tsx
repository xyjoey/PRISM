import type { CSSProperties } from 'react';
import Markdown from '@/components/ui/Markdown';
import Link from '@/Link';
import { holds } from '@/lib/origin';
import { cn, type HeadingLevel } from '@/lib/utils';
import type { PostSummary } from '@/types/post';
import Cover from './Cover';
import { EntryFacts } from './PostMeta';
import PostTitle from './PostTitle';

/** A post as a card, for a grid. */
export default function PostCard({ post, heading: Heading, style }: { post: PostSummary; heading: HeadingLevel; style: CSSProperties }) {
    return (
        <article {...holds(post)} style={style} className="animate-fade-up group card card-small card-lift relative flex flex-col overflow-hidden">
            {post.cover && <Cover src={post.cover} className="card-picture aspect-video w-full" />}
            <div className="card-body flex flex-1 flex-col">
                <Heading lang={post.locale} className="font-serif text-lg font-bold leading-snug text-primary">
                    <Link href={post.href} className="after:absolute after:inset-0 group-hover:text-accent transition-colors"><PostTitle post={post} /></Link>
                </Heading>
                {post.summary.html && (
                    <p lang={post.locale} className={cn('mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-500 wrap-anywhere', post.cover ? 'line-clamp-3' : 'line-clamp-6')}><Markdown inline content={post.summary} /></p>
                )}
                <div className="blog-card-facts pt-3"><EntryFacts post={post} /></div>
            </div>
        </article>
    );
}
