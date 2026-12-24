import { Rss } from 'lucide-react';
import Markdown from '@/components/ui/Markdown';
import { useLocale } from '@/lib/i18n/useLocale';
import { useMessages } from '@/lib/i18n/useMessages';
import Link from '@/Link';
import { toRelative, usePage } from '@/page-context';
import type { PostListData } from '@/types/post';
import PostCard from './PostCard';
import { TagLink } from './PostMeta';

interface PostListProps {
    dataByLocale: Record<string, PostListData>;
    defaultLocale: string;
}

const pageLink = 'rounded-md px-3 py-1.5 text-sm font-medium transition-colors';

function Pages({ page, pages }: Pick<PostListData, 'page' | 'pages'>) {
    const { blog } = useMessages();
    const step = (target: number, label: string) =>
        pages[target - 1] ? <Link href={pages[target - 1]} className={`${pageLink} text-accent hover:bg-accent/10`}>{label}</Link> : <span />;

    return (
        <nav aria-label={blog.pages} className="mt-10 grid grid-cols-[1fr_auto_1fr] items-center">
            <div>{step(page - 1, `← ${blog.newer}`)}</div>
            <span className="text-sm text-neutral-500">{blog.pageOf.replace('{page}', String(page)).replace('{pages}', String(pages.length))}</span>
            <div className="text-right">{step(page + 1, `${blog.older} →`)}</div>
        </nav>
    );
}

/** The posts of a blog, or those with one tag. */
export default function PostList({ dataByLocale, defaultLocale }: PostListProps) {
    const locale = useLocale();
    const messages = useMessages();
    const { root } = usePage();
    const data = dataByLocale[locale] ?? dataByLocale[defaultLocale] ?? Object.values(dataByLocale)[0];
    const { blog, tag, tags, posts, page, pages } = data;

    return (
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 animate-fade-up">
            <div className="flex items-start justify-between gap-4 mb-4">
                <h1 className="text-4xl font-serif font-bold text-primary wrap-anywhere">
                    {tag ? <><span className="sr-only">{messages.blog.tag}: </span>{tag}</> : blog.title}
                </h1>
                {data.feed && (
                    <a href={toRelative(root, '/rss.xml')} title={messages.blog.feed} aria-label={messages.blog.feed} className="mt-1 shrink-0 rounded-md p-2 text-neutral-500 hover:bg-accent/10 hover:text-accent transition-colors">
                        <Rss className="h-5 w-5" />
                    </a>
                )}
            </div>
            {data.description && (
                <div className="mb-6 max-w-2xl text-lg text-neutral-600 dark:text-neutral-500 leading-relaxed">
                    <Markdown content={data.description} className="markdown-compact" />
                </div>
            )}
            {tags.length > 0 && (
                <div className="mb-8 flex flex-wrap gap-2">
                    <Link href={blog.href} aria-current={tag ? undefined : 'page'} className={`text-xs px-2 py-1 rounded border transition-colors ${tag ? 'text-neutral-600 border-neutral-200 dark:border-neutral-800 hover:border-accent hover:text-accent' : 'bg-accent text-on-accent border-accent'}`}>
                        {messages.common.all}
                    </Link>
                    {tags.map((link) => <TagLink key={link.href} tag={link} count={link.count} active={link.title === tag} />)}
                </div>
            )}
            {posts.length > 0 ? (
                <div className="grid gap-5">{posts.map((post) => <PostCard key={post.href} post={post} />)}</div>
            ) : (
                <p className="text-neutral-500">{messages.blog.noPosts}</p>
            )}
            {pages.length > 1 && <Pages page={page} pages={pages} />}
        </div>
    );
}
