import Image from '@/Image';
import Link from '@/Link';
import Icon from '@/components/ui/Icon';
import Markdown from '@/components/ui/Markdown';
import NewTabLink from '@/components/ui/NewTabLink';
import { useLocale } from '@/lib/i18n/useLocale';
import { useMessages } from '@/lib/i18n/useMessages';
import type { PlaceLink, PostContent, PostData } from '@/types/post';
import { PostFacts, TagLink } from './PostMeta';

interface PostPageProps {
    dataByLocale: Record<string, PostData>;
    /** Has only the languages in which the post is written */
    contentByLocale: Record<string, PostContent>;
    defaultLocale: string;
}

/** Shorter posts do not need a list of their headings. */
const MIN_HEADINGS = 3;

function Contents({ headings }: Pick<PostContent, 'headings'>) {
    const top = Math.min(...headings.map(({ level }) => level));

    return (
        <ul className="space-y-2 text-sm">
            {headings.map(({ id, html, level }) => (
                <li key={id} style={{ paddingLeft: `${(level - top) * 0.75}rem` }}>
                    <a href={`#${id}`} className="block leading-snug text-neutral-500 hover:text-accent transition-colors wrap-anywhere" dangerouslySetInnerHTML={{ __html: html }} />
                </li>
            ))}
        </ul>
    );
}

function Neighbour({ post, label, className }: { post?: PlaceLink; label: string; className?: string }) {
    if (!post) return <span className="hidden sm:block" />;

    return (
        <Link href={post.href} className={`block rounded-xl border border-neutral-200 dark:border-neutral-800 p-4 hover:border-accent transition-colors ${className ?? ''}`}>
            <span className="text-xs text-neutral-500">{label}</span>
            <span className="mt-1 block font-medium text-primary wrap-anywhere">{post.title}</span>
        </Link>
    );
}

export default function PostPage({ dataByLocale, contentByLocale, defaultLocale }: PostPageProps) {
    const locale = useLocale();
    const { blog: messages } = useMessages();
    const post = dataByLocale[locale] ?? dataByLocale[defaultLocale];
    const { headings, ...content } = contentByLocale[post.locale];
    const hasContents = headings.length >= MIN_HEADINGS;

    return (
        <div className={`mx-auto px-4 sm:px-6 lg:px-8 py-12 ${hasContents ? 'max-w-3xl xl:max-w-6xl xl:grid xl:grid-cols-[minmax(0,48rem)_13rem] xl:justify-center xl:gap-14' : 'max-w-3xl'}`}>
            <article className="animate-fade-up min-w-0">
                <Link href={post.blog.href} className="text-sm font-medium text-accent rounded hover:bg-accent/10 transition-colors">← {post.blog.title}</Link>
                {post.locale !== locale && (
                    <p className="mt-4 rounded-lg bg-neutral-100 dark:bg-neutral-800 px-4 py-2 text-sm text-neutral-600 dark:text-neutral-500">
                        {messages.onlyIn.replace('{language}', post.language)}
                    </p>
                )}
                <header className="mt-4 mb-8">
                    <h1 lang={post.locale} className="mb-3 text-3xl sm:text-4xl font-serif font-bold leading-tight text-primary text-balance wrap-anywhere">{post.title}</h1>
                    <PostFacts post={post} updated={post.updated} />
                    {post.tags.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">{post.tags.map((tag) => <TagLink key={tag.href} tag={tag} />)}</div>
                    )}
                    {post.links.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {post.links.map((link) => (
                                <NewTabLink key={link.url} href={link.url} className="inline-flex items-center px-3 py-1 rounded-md text-xs font-medium bg-neutral-100 dark:bg-neutral-800 text-neutral-700 hover:bg-accent hover:text-on-accent transition-colors">
                                    {link.icon && <Icon icon={link.icon} className="h-3 w-3 mr-1.5 shrink-0" />}
                                    {link.label}
                                </NewTabLink>
                            ))}
                        </div>
                    )}
                </header>
                {post.cover && <Image src={post.cover} alt="" priority className="mb-8 max-h-96 w-full rounded-xl object-cover" />}
                {hasContents && (
                    <details className="mb-8 rounded-lg border border-neutral-200 dark:border-neutral-800 px-4 py-3 xl:hidden">
                        <summary className="cursor-pointer text-sm font-medium text-primary">{messages.contents}</summary>
                        <nav lang={post.locale} aria-label={messages.contents} className="mt-3"><Contents headings={headings} /></nav>
                    </details>
                )}
                <div lang={post.locale} className="text-neutral-700 dark:text-neutral-600 leading-relaxed">
                    <Markdown content={content} />
                </div>
                {(post.newer || post.older) && (
                    <nav aria-label={messages.allPosts} className="mt-12 grid gap-4 border-t border-neutral-200 dark:border-neutral-800 pt-8 sm:grid-cols-2">
                        <Neighbour post={post.older} label={`← ${messages.older}`} />
                        <Neighbour post={post.newer} label={`${messages.newer} →`} className="sm:text-right" />
                    </nav>
                )}
            </article>
            {hasContents && (
                <aside className="hidden xl:block">
                    <nav aria-label={messages.contents} className="sticky top-28 max-h-[calc(100vh-9rem)] overflow-y-auto">
                        <p className="mb-3 text-sm font-semibold text-primary">{messages.contents}</p>
                        <Contents headings={headings} />
                    </nav>
                </aside>
            )}
        </div>
    );
}
