import Image from '@/Image';
import ContentLink from '@/components/ui/ContentLink';
import Icon from '@/components/ui/Icon';
import { cn } from '@/lib/utils';
import type { ImageFit, ItemData } from '@/types/blocks';
import Badges from '@/components/ui/Badges';
import { ItemLinks, ItemTitle } from './ItemParts';
import Markdown from '@/components/ui/Markdown';

interface CardsProps {
    items: ItemData[];
    columns: number;
    imageFit: ImageFit;
    compact?: boolean;
}

function CardImage({ item, fit, className }: { item: ItemData; fit: ImageFit; className: string }) {
    const picture = <Image src={item.image!} alt={item.title ?? ''} fill className={fit === 'contain' ? 'object-contain' : 'object-cover'} />;
    const box = cn('relative block shrink-0 overflow-hidden', fit === 'cover' && 'bg-neutral-100 dark:bg-neutral-800', className);

    // The title is a link to the same place, so one of them is enough for the keyboard
    return item.link ? <ContentLink href={item.link} tabIndex={item.title ? -1 : undefined} className={box}>{picture}</ContentLink> : <div className={box}>{picture}</div>;
}

function CardText({ item, small }: { item: ItemData; small?: boolean }) {
    const { title, subtitle, date, place, content, icon, link, links, tags, badges } = item;

    return (
        <div className="flex-grow min-w-0">
            <div className="flex justify-between items-start gap-3 mb-2">
                {(title || icon) && (
                    <h3 className={cn(small ? 'text-lg' : 'text-xl', 'font-semibold text-primary')}>
                        {icon && <Icon icon={icon} className="inline-block h-5 w-5 mr-2 -mt-1 text-accent" />}
                        <ItemTitle title={title} link={link} />
                    </h3>
                )}
                {date && (
                    <span className="shrink-0 max-w-1/2 ml-auto text-sm text-neutral-500 font-medium bg-neutral-100 dark:bg-neutral-800 px-2 py-1 rounded">
                        {date}
                    </span>
                )}
            </div>
            {badges.length > 0 && <p className="mb-3"><Badges badges={badges} /></p>}
            {subtitle && <p className={cn(small ? 'text-sm' : 'text-base', 'text-accent font-medium mb-3')}>{subtitle}</p>}
            {place && <p className="text-sm text-neutral-500 mb-3">{place}</p>}
            {content && <Markdown content={content} className={cn('markdown-compact leading-relaxed text-neutral-600 dark:text-neutral-500', small ? 'text-sm' : 'text-base')} />}
            {tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                    {tags.map((tag) => (
                        <span key={tag} className="text-xs text-neutral-500 bg-neutral-50 dark:bg-neutral-800/50 px-2 py-1 rounded border border-neutral-100 dark:border-neutral-800">
                            {tag}
                        </span>
                    ))}
                </div>
            )}
            <ItemLinks links={links} className="mt-4" />
        </div>
    );
}

const grids = ['', 'sm:grid-cols-2', 'sm:grid-cols-2 lg:grid-cols-3'];

export default function Cards({ items, columns, imageFit, compact }: CardsProps) {
    const small = compact || columns > 1;
    const padding = small ? 'p-4' : 'p-6';

    return (
        <div className={cn('grid', small ? 'gap-4' : 'gap-6', grids[columns - 1])}>
            {items.map((item, index) => (
                <div
                    key={index}
                    style={{ animationDuration: '0.4s', animationDelay: `${0.1 * index}s` }}
                    className="animate-fade-up overflow-hidden bg-surface rounded-xl shadow-sm border border-neutral-200 dark:border-neutral-800 hover:shadow-lg transition-all duration-200 hover:scale-(--lift)"
                >
                    {/* One card in a row has its picture on the left, several have it on top */}
                    {item.image && columns > 1 && <CardImage item={item} fit={imageFit} className={cn('aspect-video', imageFit === 'contain' && 'm-4 mb-0')} />}
                    <div className={cn(padding, 'flex flex-col sm:flex-row gap-x-6 gap-y-4')}>
                        {item.image && columns === 1 && <CardImage item={item} fit={imageFit} className="w-full sm:w-48 aspect-video sm:aspect-[4/3] self-start rounded-lg" />}
                        <CardText item={item} small={small} />
                    </div>
                </div>
            ))}
        </div>
    );
}
