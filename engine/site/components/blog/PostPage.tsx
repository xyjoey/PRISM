import Markdown from '@/components/ui/Markdown';
import { comesAs } from '@/lib/entrance';
import { holds, shows } from '@/lib/origin';
import type { PostContent, PostData } from '@/types/post';
import Cover from './Cover';
import { ContentsAbove, ContentsBeside } from './PostContents';
import PostEnd from './PostEnd';
import PostHead from './PostHead';

interface PostPageProps {
    post: PostData;
    content: PostContent;
}

/** Shorter posts do not need a list of their headings. */
const MIN_HEADINGS = 3;

/** The picture above a post. It is never enlarged, and only a wide one fills the column. */
function LargeCover({ src, size }: { src: string; size: PostData['coverSize'] }) {
    if (!size) return <Cover src={src} priority whole className="blog-large-cover blog-large-cover-whole" />;

    const { width, height } = size;
    const ratio = width / height;
    return ratio >= 1.3 && ratio <= 3
        ? <Cover src={src} priority className="blog-large-cover" style={{ aspectRatio: `${width} / ${height}`, maxWidth: width }} />
        : <Cover src={src} priority whole className="blog-large-cover blog-large-cover-whole" style={{ aspectRatio: `${width} / ${height}` }} />;
}

export default function PostPage({ post, content: { headings, ...content } }: PostPageProps) {
    const hasContents = headings.length >= MIN_HEADINGS;

    return (
        <div className="blog blog-post px-4 sm:px-6 lg:px-8 pt-8 pb-12">
            <article {...holds(post)} className="blog-column min-w-0">
                <div className="animate-fade-up"><PostHead post={post} /></div>
                {post.cover && <div {...shows(post, 'cover')} style={comesAs(1)} className="animate-fade-up"><LargeCover src={post.cover} size={post.coverSize} /></div>}
                {hasContents && <ContentsAbove headings={headings} locale={post.textLocale} />}
                {/* It does not rise, because links lead to places in it */}
                <div lang={post.textLocale} style={comesAs(2)} className="animate-fade-in text-neutral-700 dark:text-neutral-600 leading-relaxed">
                    <Markdown {...shows(post)} content={content} className="markdown-article" />
                </div>
                <PostEnd post={post} />
            </article>
            {hasContents && <ContentsBeside headings={headings} locale={post.textLocale} />}
        </div>
    );
}
