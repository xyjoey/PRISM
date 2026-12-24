import SelectedPublications from '@/components/home/SelectedPublications';
import PublicationsList from '@/components/publications/PublicationsList';
import PostCard from '@/components/blog/PostCard';
import ContentLink from '@/components/ui/ContentLink';
import LinkButton from '@/components/ui/LinkButton';
import Markdown from '@/components/ui/Markdown';
import { useMessages } from '@/lib/i18n/useMessages';
import { cn } from '@/lib/utils';
import type { BlockData } from '@/types/blocks';
import Cards from './Cards';
import Custom from './Custom';
import Embed from './Embed';
import Gallery from './Gallery';
import NewsList from './NewsList';
import Notice from './Notice';
import Timeline from './Timeline';

interface BlockProps {
    block: BlockData;
    /** Place on the page, for the entrance animation */
    index: number;
    /** Smaller, for the column next to the photo */
    compact?: boolean;
    /** Below the heading of a page on the homepage */
    nested?: boolean;
    /** The address of the page keeps what visitors search for in this list of papers */
    keepsChoice?: boolean;
}

function BlockBody({ block, compact, keepsChoice }: Pick<BlockProps, 'block' | 'compact' | 'keepsChoice'>) {
    switch (block.type) {
        case 'markdown':
            return <Markdown content={block.content} className="leading-relaxed text-neutral-700 dark:text-neutral-600" />;
        case 'publications':
            return block.view === 'full'
                ? <PublicationsList publications={block.publications} options={block.options} embedded={compact} keepsChoice={keepsChoice} />
                : <SelectedPublications publications={block.publications} options={block.options} />;
        case 'list':
            return <NewsList items={block.items} />;
        case 'cards':
            return <Cards items={block.items} columns={block.columns} imageFit={block.imageFit} compact={compact} />;
        case 'timeline':
            return <Timeline items={block.items} />;
        case 'gallery':
            return <Gallery items={block.items} columns={block.columns} imageFit={block.imageFit} />;
        case 'posts':
            return <div className="grid gap-4">{block.posts.map((post) => <PostCard key={post.href} post={post} heading="h3" />)}</div>;
        case 'links':
            return (
                <div className="flex flex-wrap gap-3">
                    {block.links.map((link, index) => <LinkButton key={index} link={link} size="large" />)}
                </div>
            );
        case 'embed':
            return <Embed html={block.html} />;
        case 'custom':
            return <Custom key={block.component} {...block} />;
        case 'notice':
            return <Notice text={block.text} />;
    }
}

/** One part of a page: heading and description, if there are any, and what the kind of block shows. */
export default function Block({ block, index, compact, nested, keepsChoice }: BlockProps) {
    const messages = useMessages();
    const { id, title, description } = block;
    const Heading = nested ? 'h3' : 'h2';
    const more = 'more' in block && block.more;

    return (
        // The place to scroll to stays outside of the animation, which moves its content
        <section id={id} className="scroll-mt-24">
            <div className="animate-fade-up" style={{ animationDelay: `${Math.min(0.2 + 0.1 * index, 0.5)}s` }}>
                {(title || more) && (
                    <div className="flex items-center justify-between mb-4">
                        {title && <Heading className={cn(nested ? 'text-xl' : 'text-2xl', 'font-serif font-bold text-primary')}>{title}</Heading>}
                        {more && (
                            <ContentLink
                                href={more}
                                prefetch
                                className="ml-auto text-accent hover:text-accent-dark text-sm font-medium transition-all duration-200 rounded hover:bg-accent/10 hover:shadow-sm"
                            >
                                {block.type === 'posts' ? messages.blog.allPosts : messages.home.viewAll} →
                            </ContentLink>
                        )}
                    </div>
                )}
                {description && <Markdown content={description} className="markdown-compact leading-relaxed text-neutral-600 dark:text-neutral-500 max-w-2xl mb-4" />}
                <BlockBody block={block} compact={compact} keepsChoice={keepsChoice} />
            </div>
        </section>
    );
}
