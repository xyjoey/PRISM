import Link from '@/Link';
import LinkButton from '@/components/ui/LinkButton';
import Markdown from '@/components/ui/Markdown';
import FormattedBibTeXText from '@/components/publications/FormattedBibTeXText';
import { useLocale, useSigns } from '@/lib/i18n/useLocale';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import { cn } from '@/lib/utils';
import type { PostData } from '@/types/post';
import { PostFacts } from './PostMeta';
import PostTitle from './PostTitle';

const HAN = /\p{Script=Han}/gu;

/** A Chinese character takes the room of two letters. */
const isLong = (title: string) => title.length + (title.match(HAN)?.length ?? 0) > 90;

/** Everything above the text of a post. */
export default function PostHead({ post }: { post: PostData }) {
    const locale = useLocale();
    const signs = useSigns();
    const messages = useMessages().blog;

    return (
        <>
            <Link href={post.blog.href} className="text-sm font-medium text-accent rounded hover:underline underline-offset-4">← {post.blog.title}</Link>
            <header className="mt-8 mb-10">
                <PostFacts post={post} updated={post.updated} />
                <h1 {...shows(post, 'title')} lang={post.locale} className={cn('blog-title mt-3 font-serif font-bold text-primary text-balance', isLong(post.title) && 'blog-title-long')}><PostTitle post={post} /></h1>
                {post.lead && <p {...shows(post, 'description')} lang={post.locale} className="mt-4 max-w-2xl text-lg leading-relaxed text-neutral-600 dark:text-neutral-500 wrap-anywhere"><Markdown inline content={post.lead} /></p>}
                {post.authors.length > 0 && (
                    <p {...shows(post, 'authors')} className="mt-4 text-neutral-700 dark:text-neutral-600">
                        {post.authors.map(({ name, homepage }, index) => (
                            <span key={index}>
                                {index > 0 && signs.list}
                                {homepage ? <a href={homepage} target="_blank" rel="noopener noreferrer" className="hover:text-accent transition-colors">{name}</a> : name}
                            </span>
                        ))}
                    </p>
                )}
                {post.papers.map((paper) => (
                    <p key={paper.id} {...shows(post, 'papers')} className="mt-4 text-sm text-neutral-500">
                        {messages.paper}{signs.colon}<a href="#papers" className="text-neutral-700 dark:text-neutral-600 hover:text-accent transition-colors"><FormattedBibTeXText nodes={paper.titleNodes} fallback={paper.title} /></a>
                    </p>
                ))}
                {post.links.length > 0 && (
                    <div className="mt-6 flex flex-wrap gap-2">{post.links.map((link) => <LinkButton key={link.url} link={link} />)}</div>
                )}
                {post.textLocale !== locale && <p className="mt-6 text-sm text-neutral-500">{messages.onlyIn.replace('{language}', post.language)}</p>}
            </header>
        </>
    );
}
