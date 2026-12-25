import Markdown from '@/components/ui/Markdown';
import { useMessages } from '@/lib/i18n/useMessages';
import { comesAs } from '@/lib/entrance';
import { cn, levelBelow, type HeadingLevel } from '@/lib/utils';
import type { PostLayout, PostSummary } from '@/types/post';
import PostCard from './PostCard';
import PostEntry from './PostEntry';
import PostRow from './PostRow';

interface PostsProps {
    posts: PostSummary[];
    layout: PostLayout;
    /** Level of the titles */
    heading: HeadingLevel;
    /** A part of another page, where the posts are not the main thing */
    small?: boolean;
    /** How many other things of the page or section come in before them */
    after?: number;
}

function Years({ posts, heading: Heading, small, after = 1 }: Omit<PostsProps, 'layout'>) {
    const { undated } = useMessages().publications;
    const years = new Map<string, PostSummary[]>();
    const places = new Map(posts.map((post, index) => [post, comesAs(after + index)]));
    for (const post of posts) years.set(post.year ?? undated, [...(years.get(post.year ?? undated) ?? []), post]);

    return (
        <div className={small ? 'space-y-6' : 'space-y-10'}>
            {[...years].map(([year, inYear]) => (
                <section key={year}>
                    <Heading style={places.get(inYear[0])} className={cn('animate-fade-up font-serif font-bold text-primary', small ? 'mb-1 text-lg' : 'mb-2 text-2xl')}>{year}</Heading>
                    {inYear.map((post) => <PostRow key={post.href} post={post} heading={levelBelow(Heading)} short style={places.get(post)} />)}
                </section>
            ))}
        </div>
    );
}

/** Posts in the way that the owner has chosen. */
export default function Posts({ posts, layout, heading, small, after = 1 }: PostsProps) {
    if (layout === 'years') return <Years posts={posts} heading={heading} small={small} after={after} />;
    if (layout === 'cards') {
        return (
            <div className="@container">
                <div className="card-list card-list-small card-grid @xl:grid-cols-2">{posts.map((post, index) => <PostCard key={post.href} post={post} heading={heading} style={comesAs(after + index)} />)}</div>
            </div>
        );
    }
    if (small) {
        const withCover = posts.every(({ cover }) => cover);
        return (
            <div>
                {posts.map((post, index) => <PostRow key={post.href} post={post} heading={heading} style={comesAs(after + index)} summary={post.summary.html && <Markdown inline content={post.summary} />} withCover={withCover} />)}
            </div>
        );
    }
    return <div className="blog-list">{posts.map((post, index) => <PostEntry key={post.href} post={post} heading={heading} style={comesAs(after + index)} />)}</div>;
}
