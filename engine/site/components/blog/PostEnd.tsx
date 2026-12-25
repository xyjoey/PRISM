import Image from '@/Image';
import Link from '@/Link';
import AuthorNames from '@/components/publications/AuthorNames';
import FormattedBibTeXText from '@/components/publications/FormattedBibTeXText';
import { PaperLink } from '@/components/publications/PaperButtons';
import PaperVenue from '@/components/publications/PaperVenue';
import Markdown from '@/components/ui/Markdown';
import { comesAs } from '@/lib/entrance';
import { useMessages } from '@/lib/i18n/useMessages';
import { shows } from '@/lib/origin';
import type { PostData, PostLink, PostOwner } from '@/types/post';
import type { Publication } from '@/types/publication';
import PostTitle from './PostTitle';

function Paper({ paper }: { paper: Publication }) {
    const title = <FormattedBibTeXText nodes={paper.titleNodes} fallback={paper.title} />;

    return (
        <div className="mt-4">
            <p className="font-semibold leading-snug text-primary">{paper.page ? <Link href={paper.page} className="hover:text-accent transition-colors">{title}</Link> : title}</p>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-500">{/* A click in the preview opens the papers of the post */}<AuthorNames paper={{ ...paper, from: undefined }} /></p>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-500"><PaperVenue paper={paper} /></p>
            {paper.links.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{paper.links.map((link) => <PaperLink key={link.field} link={link} />)}</div>}
        </div>
    );
}

function Owner({ owner: { name, title, avatar, avatarPosition } }: { owner: PostOwner }) {
    return (
        <div className="flex items-center gap-3">
            {avatar && <Image src={avatar} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-full object-cover" style={{ objectPosition: avatarPosition }} />}
            <div className="min-w-0 text-sm">
                <p><Link href="/" className="font-semibold text-primary hover:text-accent transition-colors">{name}</Link></p>
                {title && <p className="text-neutral-500"><Markdown inline content={title} /></p>}
            </div>
        </div>
    );
}

function Neighbour({ post, label, className }: { post: PostLink; label: string; className?: string }) {
    return (
        <Link href={post.href} className={`group block ${className ?? ''}`}>
            <span className="text-[0.8125rem] text-neutral-500">{label}</span>
            <span className="mt-1 block pb-0.5 font-semibold leading-snug text-primary group-hover:text-accent transition-colors line-clamp-2 wrap-anywhere"><PostTitle post={post} /></span>
        </Link>
    );
}

/** Everything below the text of a post. */
export default function PostEnd({ post }: { post: PostData }) {
    const messages = useMessages().blog;
    const { tags, papers, owner, newer, older } = post;

    return (
        <footer style={comesAs(2)} className="animate-fade-in mt-14">
            {papers.length > 0 && (
                <section {...shows(post, 'papers')} id="papers" className="mb-10">
                    <h2 className="text-sm font-semibold text-neutral-500">{messages.papers}</h2>
                    {papers.map((paper) => <Paper key={paper.id} paper={paper} />)}
                </section>
            )}
            {tags.length > 0 && (
                <p {...shows(post, 'tags')} className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-500 wrap-anywhere">
                    {tags.map((tag) => <Link key={tag.href} href={tag.href} prefetch={false} className="hover:text-accent transition-colors">#{tag.title}</Link>)}
                </p>
            )}
            {owner && <div {...shows(post, 'authors')} className="mt-6 border-t border-line pt-6"><Owner owner={owner} /></div>}
            {(newer || older) && (
                <nav aria-label={messages.allPosts} className="mt-6 grid gap-6 border-t border-line pt-6 sm:grid-cols-2 sm:gap-10">
                    {newer && <Neighbour post={newer} label={`← ${messages.newer}`} />}
                    {older && <Neighbour post={older} label={`${messages.older} →`} className="sm:col-start-2 sm:text-right" />}
                </nav>
            )}
        </footer>
    );
}
