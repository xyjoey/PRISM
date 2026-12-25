import SelectedPublications from '@/components/home/SelectedPublications';
import PublicationsList from '@/components/publications/PublicationsList';
import Posts from '@/components/blog/Posts';
import ContentLink from '@/components/ui/ContentLink';
import LinkButton from '@/components/ui/LinkButton';
import Markdown from '@/components/ui/Markdown';
import { sectionComesAs } from '@/lib/entrance';
import { useMessages } from '@/lib/i18n/useMessages';
import { holds, shows } from '@/lib/origin';
import { cn, levelBelow, type HeadingLevel } from '@/lib/utils';
import type { BlockData } from '@/types/blocks';
import Cards from './Cards';
import Custom from './Custom';
import Embed from './Embed';
import Gallery from './Gallery';
import NewsList from './NewsList';
import Notice from './Notice';
import Timeline from './Timeline';

interface LookProps {
    /** Smaller, for the column next to the photo */
    compact?: boolean;
    /** Below the heading of a page on the homepage */
    nested?: boolean;
}

interface BlockProps extends LookProps {
    block: BlockData;
    /** How much of the page comes in before it */
    before: number;
    /** The address of the page keeps what visitors search for in this list of papers */
    keepsChoice?: boolean;
}

interface BlockBodyProps extends Pick<BlockProps, 'block' | 'compact' | 'keepsChoice'> {
    /** Level of the titles in it */
    heading: HeadingLevel;
}

function BlockBody({ block, compact, keepsChoice, heading }: BlockBodyProps) {
    switch (block.type) {
        case 'markdown':
            return <Markdown {...shows(block.text)} content={block.content} className="leading-relaxed text-neutral-700 dark:text-neutral-600" />;
        case 'publications':
            return block.view === 'full'
                ? <PublicationsList publications={block.publications} options={block.options} embedded={compact} keepsChoice={keepsChoice} heading={heading} />
                : <SelectedPublications publications={block.publications} options={block.options} heading={heading} />;
        case 'list':
            return <NewsList items={block.items} />;
        case 'cards':
            return <Cards items={block.items} columns={block.columns} imageFit={block.imageFit} compact={compact} heading={heading} />;
        case 'timeline':
            return <Timeline items={block.items} heading={heading} />;
        case 'gallery':
            return <Gallery items={block.items} columns={block.columns} imageFit={block.imageFit} />;
        case 'posts':
            return <Posts posts={block.posts} layout={block.layout} heading={heading} small />;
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

/** How many entries come in one after the other. Without a number, everything comes in one piece. */
function entriesOf(block: BlockData): number | undefined {
    if (block.type === 'cards') return block.items.length;
    if (block.type === 'posts') return block.posts.length;
    if (block.type === 'publications') return block.publications.length;
}

/** One part of a page: heading and description, if there are any, and what the kind of block shows. */
function Block({ block, before, compact, nested, keepsChoice }: BlockProps) {
    const messages = useMessages();
    const { id, title, description, isHalf } = block;
    const Heading = nested ? 'h3' : 'h2';
    const more = 'more' in block && block.more;
    const isList = entriesOf(block) !== undefined;
    const entrance = isList && 'animate-fade-up';
    // Buttons without a heading belong to what stands above them
    const isClose = block.type === 'links' && !title && !isHalf && !compact && before > 1;

    return (
        // The place to scroll to stays outside of the animation, which moves its content
        <section {...holds(block)} id={id} className={cn('min-w-0', !isHalf && '@xl:col-span-2', isClose && '-mt-4')}>
            <div className={cn(!isList && 'animate-fade-up')} style={sectionComesAs(before)}>
                {(title || more) && (
                    <div className={cn(entrance, 'flex items-center justify-between mb-4')}>
                        {title && <Heading {...shows(block, 'title')} className={cn(nested ? 'text-xl' : 'text-2xl', 'font-serif font-bold text-primary')}>{title}</Heading>}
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
                {description && <Markdown {...shows(block, 'description')} content={description} className={cn(entrance, 'markdown-compact leading-relaxed text-neutral-600 dark:text-neutral-500 max-w-2xl mb-4')} />}
                <BlockBody block={block} compact={compact || isHalf} keepsChoice={keepsChoice} heading={title ? levelBelow(Heading) : Heading} />
            </div>
        </section>
    );
}

/** The parts of a page below each other. Two halves in a row stand side by side where there is room. */
export default function Blocks({ blocks, ...look }: LookProps & { blocks: BlockData[] }) {
    // Several lists cannot share one address, and those on the homepage have none
    const firstList = look.compact ? -1 : blocks.findIndex((block) => block.type === 'publications' && block.view === 'full');

    const before = blocks.map((_, index) => blocks.slice(0, index).reduce((sum, block) => sum + 1 + (entriesOf(block) ?? 0), 1));

    return (
        <div className="@container">
            <div className={cn('grid grid-cols-1 gap-x-8 @xl:grid-cols-2', look.compact ? 'gap-y-8' : 'gap-y-10')}>
                {blocks.map((block, index) => <Block key={index} block={block} before={before[index]} keepsChoice={index === firstList} {...look} />)}
            </div>
        </div>
    );
}
