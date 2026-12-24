import Image from '@/Image';
import Markdown from '@/components/ui/Markdown';
import Link from '@/Link';
import type { PostSummary } from '@/types/post';
import { PostFacts, TagLink } from './PostMeta';

export default function PostCard({ post, heading: Heading = 'h2' }: { post: PostSummary; heading?: 'h2' | 'h3' }) {
    return (
        <article className="group relative flex gap-5 bg-surface p-5 sm:p-6 rounded-xl shadow-sm border border-neutral-200 dark:border-neutral-800 hover:shadow-lg transition-all duration-200">
            <div className="min-w-0 flex-1">
                <PostFacts post={post} />
                <Heading lang={post.locale} className="mt-1.5 text-xl font-semibold leading-snug text-primary">
                    {/* The whole card is the link, apart from its tags */}
                    <Link href={post.href} className="after:absolute after:inset-0 after:rounded-xl group-hover:text-accent transition-colors">
                        {post.title}
                    </Link>
                </Heading>
                {post.summary.html && (
                    <p lang={post.locale} className="mt-2 text-neutral-600 dark:text-neutral-500 leading-relaxed line-clamp-3 wrap-anywhere"><Markdown inline content={post.summary} /></p>
                )}
                {post.tags.length > 0 && (
                    <div className="relative mt-4 flex w-fit flex-wrap gap-2">
                        {post.tags.map((tag) => <TagLink key={tag.href} tag={tag} />)}
                    </div>
                )}
            </div>
            {post.cover && (
                <div className="hidden sm:block relative w-36 h-28 shrink-0 overflow-hidden rounded-lg bg-neutral-100 dark:bg-neutral-800">
                    <Image src={post.cover} alt="" fill className="object-cover" />
                </div>
            )}
        </article>
    );
}
