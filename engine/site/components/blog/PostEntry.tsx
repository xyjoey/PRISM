import type { CSSProperties } from 'react';
import Markdown from '@/components/ui/Markdown';
import Link from '@/Link';
import { holds } from '@/lib/origin';
import type { HeadingLevel } from '@/lib/utils';
import type { PostSummary } from '@/types/post';
import Cover from './Cover';
import { EntryFacts } from './PostMeta';
import PostTitle from './PostTitle';

/** A post in the list of a blog. */
export default function PostEntry({ post, heading: Heading, style }: { post: PostSummary; heading: HeadingLevel; style: CSSProperties }) {
    return (
        <article {...holds(post)} style={style} className="animate-fade-up blog-entry group">
            <Heading lang={post.locale} className="blog-entry-title font-serif font-bold text-primary">
                <Link href={post.href} className="after:absolute after:inset-0 group-hover:text-accent transition-colors"><PostTitle post={post} /></Link>
            </Heading>
            {post.cover && <Cover src={post.cover} className="blog-entry-cover" />}
            {post.summary.html && (
                <p lang={post.locale} className="blog-entry-text leading-relaxed text-neutral-600 dark:text-neutral-500 line-clamp-2 wrap-anywhere"><Markdown inline content={post.summary} /></p>
            )}
            <div className="blog-entry-facts"><EntryFacts post={post} /></div>
        </article>
    );
}
