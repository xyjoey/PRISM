import Image from '@/Image';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { widthOf, type ItemWidth } from '@/lib/itemWidth';
import { holds, shows } from '@/lib/origin';
import { cn, type HeadingLevel } from '@/lib/utils';
import type { ImageFit, ItemData } from '@/types/blocks';
import Badges from '@/components/ui/Badges';
import { ItemLinks, ItemTitle } from './ItemParts';
import Markdown from '@/components/ui/Markdown';

interface CardsProps {
    items: ItemData[];
    columns: number;
    imageFit: ImageFit;
    compact?: boolean;
    /** Level of the titles */
    heading: HeadingLevel;
}

function CardImage({ item, fit, className }: { item: ItemData; fit: ImageFit; className: string }) {
    const picture = <Image src={item.image!} alt={item.title ?? ''} fill className={fit === 'contain' ? 'object-contain' : 'object-cover'} />;
    const box = cn('relative block shrink-0 overflow-hidden', fit === 'cover' && 'bg-neutral-100 dark:bg-neutral-800', className);

    // The title is a link to the same place, so one of them is enough for the keyboard
    return item.link ? <ContentLink href={item.link} tabIndex={item.title ? -1 : undefined} {...shows(item, 'image')} className={box}>{picture}</ContentLink> : <div {...shows(item, 'image')} className={box}>{picture}</div>;
}

function CardText({ item, small, heading: Heading }: { item: ItemData; small?: boolean } & Pick<CardsProps, 'heading'>) {
    const { title, subtitle, date, place, content, icon, link, links, tags, badges } = item;

    return (
        <div className="flex-grow min-w-0">
            <div className="flex justify-between items-start gap-3 mb-2">
                {(title || icon) && (
                    <Heading {...shows(item, title ? 'title' : 'icon')} className={cn(small ? 'text-lg' : 'text-xl', 'font-semibold text-primary')}>
                        {icon && <Icon icon={icon} className="inline-block h-5 w-5 mr-2 -mt-1 text-accent" />}
                        <ItemTitle title={title} link={link} />
                    </Heading>
                )}
                {date && (
                    <span {...shows(item, 'date')} className="shrink-0 max-w-1/2 ml-auto text-sm text-neutral-500 font-medium bg-(--chip) px-2 py-1 rounded-control">
                        {date}
                    </span>
                )}
            </div>
            {badges.length > 0 && <p {...shows(item, 'badges')} className="mb-3 w-fit"><Badges badges={badges} /></p>}
            {subtitle && <p {...shows(item, 'subtitle')} className={cn(small ? 'text-sm' : 'text-base', 'text-accent font-medium mb-3')}>{subtitle}</p>}
            {place && <p {...shows(item, 'place')} className="text-sm text-neutral-500 mb-3">{place}</p>}
            {content && <Markdown {...shows(item, 'content')} content={content} className={cn('markdown-compact leading-relaxed text-neutral-600 dark:text-neutral-500', small ? 'text-sm' : 'text-base')} />}
            {tags.length > 0 && (
                <div {...shows(item, 'tags')} className="flex w-fit flex-wrap gap-2 mt-4">
                    {tags.map((tag) => (
                        <span key={tag} className="text-xs text-neutral-500 bg-(--chip) px-2 py-1 rounded-control wrap-anywhere">
                            {tag}
                        </span>
                    ))}
                </div>
            )}
            <ItemLinks links={links} className="mt-4" />
        </div>
    );
}

/** A row has six parts, for halves and thirds. */
const spans: Record<ItemWidth, string> = { full: 'col-span-6', half: 'col-span-6 @xl:col-span-3', third: 'col-span-6 @xl:col-span-3 @2xl:col-span-2' };

export default function Cards({ items, columns, imageFit, compact, heading }: CardsProps) {
    const isGrid = items.some((item) => widthOf(item, columns) !== 'full');

    return (
        <div className="@container">
            <div className={cn('card-list', (compact || isGrid) && 'card-list-small', isGrid && 'card-grid grid-cols-6')}>
                {items.map((item, index) => {
                    const width = widthOf(item, columns);
                    const small = compact || width !== 'full';

                    return (
                        <div
                            key={index}
                            {...holds(item)}
                            style={{ animationDuration: '0.4s', animationDelay: `${0.1 * index}s` }}
                            className={cn('animate-fade-up card card-lift overflow-hidden', small && 'card-small', isGrid && spans[width])}
                        >
                            {/* A card with a row of its own has the picture on the left, the others have it on top */}
                            {item.image && width !== 'full' && <CardImage item={item} fit={imageFit} className={cn('card-picture aspect-video', imageFit === 'contain' && 'm-4 mb-0')} />}
                            <div className="card-body flex flex-col @xl:flex-row gap-x-6 gap-y-4">
                                {item.image && width === 'full' && <CardImage item={item} fit={imageFit} className="w-full @xl:w-48 aspect-video @xl:aspect-[4/3] self-start rounded-lg" />}
                                <CardText item={item} small={small} heading={heading} />
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
