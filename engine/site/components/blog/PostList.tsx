import { Rss } from 'lucide-react';
import Markdown from '@/components/ui/Markdown';
import { comesAs } from '@/lib/entrance';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import Link from '@/Link';
import { toHref, usePage } from '@/page-context';
import type { PostListData } from '@/types/post';
import PostRow from './PostRow';
import Posts from './Posts';
import SearchField from './SearchField';
import TagRow from './TagRow';
import { usePostSearch } from './usePostSearch';

const pageLink = 'rounded-control px-3 py-1.5 -mx-3 text-sm font-medium text-accent hover:bg-accent/10 transition-colors';

function Pages({ page, pages, posts }: Pick<PostListData, 'page' | 'pages'> & { posts: number }) {
    const { blog } = useMessages();
    const step = (target: number, label: string) => (pages[target - 1] ? <Link href={pages[target - 1]} className={pageLink}>{label}</Link> : <span />);

    return (
        <nav aria-label={blog.pages} style={comesAs(posts + 2)} className="animate-fade-up mt-10 grid grid-cols-[1fr_auto_1fr] items-center">
            <div>{step(page - 1, `← ${blog.newer}`)}</div>
            <span className="text-sm text-neutral-500">{blog.pageOf.replace('{page}', String(page)).replace('{pages}', String(pages.length))}</span>
            <div className="text-right">{step(page + 1, `${blog.older} →`)}</div>
        </nav>
    );
}

/** The posts of a blog, or those with one tag. The top is the same for all of them, so that nothing moves from tag to tag. */
export default function PostList({ blog, description, tag, tags, posts, layout, page, pages, feed, search, from }: PostListData) {
    const messages = useMessages().blog;
    const context = usePage();
    const { query, setQuery, found, prepare, hasFailed } = usePostSearch(search);

    return (
        <div className={cn('blog px-4 sm:px-6 lg:px-8 py-12', layout === 'cards' && 'blog-wide')}>
            <div className="blog-column">
                <div className="blog-top animate-fade-up">
                    <h1 {...shows({ from }, 'title')} className="mb-4 text-4xl font-serif font-bold text-primary">{blog.title}</h1>
                    {(description || feed) && (
                        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3 sm:flex-nowrap">
                            {description && <Markdown {...shows({ from }, 'description')} content={description} className="markdown-compact text-lg leading-relaxed text-neutral-600 dark:text-neutral-500 wrap-anywhere" />}
                            {feed && (
                                <a href={toHref(context, '/rss.xml')} className="inline-flex shrink-0 items-center gap-1.5 text-sm text-neutral-500 hover:text-accent transition-colors">
                                    <Rss className="h-3.5 w-3.5" aria-hidden="true" />{messages.feed}
                                </a>
                            )}
                        </div>
                    )}
                </div>
                {search && <SearchField label={messages.search} value={query} onFocus={prepare} onChange={setQuery} />}
                {tags.length > 0 && <TagRow blog={blog} tag={found ? undefined : tag} tags={tags} />}
                {(found || hasFailed) && (
                    <div role="status" className="mb-2 text-sm text-neutral-500">
                        {!found ? messages.noSearch : found.length === 0 ? messages.noResults : found.length === 1 ? messages.countOne : messages.count.replace('{n}', String(found.length))}
                    </div>
                )}
                {found?.map((post) => <PostRow key={post.href} post={post} heading="h2" summary={post.summary} />)}
                {!found && tag && (
                    <div style={comesAs(2)} className="animate-fade-up mb-2 flex items-baseline justify-between gap-6">
                        <h2 className="font-serif text-xl font-bold text-primary">
                            {tag.title} · {tag.count === 1 ? messages.countOne : messages.count.replace('{n}', String(tag.count))}
                        </h2>
                        <Link href={blog.href} className="shrink-0 text-sm text-neutral-500 hover:text-accent transition-colors"><span aria-hidden="true">× </span>{messages.allPosts}</Link>
                    </div>
                )}
                {!found && (posts.length > 0 ? <Posts posts={posts} layout={layout} heading={tag ? 'h3' : 'h2'} after={tag ? 3 : 2} /> : <p style={comesAs(2)} className="animate-fade-up text-neutral-500">{messages.noPosts}</p>)}
                {!found && pages.length > 1 && <Pages page={page} pages={pages} posts={posts.length} />}
            </div>
        </div>
    );
}
