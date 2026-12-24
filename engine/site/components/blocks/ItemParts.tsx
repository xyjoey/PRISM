// What cards, lists, timelines and galleries draw in the same way
import ContentLink from '@/components/ui/ContentLink';
import LinkButton from '@/components/ui/LinkButton';
import { cn } from '@/lib/utils';
import type { ItemData } from '@/types/blocks';

export function ItemTitle({ title, link }: Pick<ItemData, 'title' | 'link'>) {
    return title && link ? <ContentLink href={link} className="hover:text-accent transition-colors">{title}</ContentLink> : title;
}

/** Organisation and place on one line */
export function ItemSubtitle({ subtitle, place, className }: Pick<ItemData, 'subtitle' | 'place'> & { className?: string }) {
    if (!subtitle && !place) return null;

    return (
        <p className={className}>
            {subtitle && <span className="text-accent font-medium">{subtitle}</span>}
            {subtitle && place && <span className="text-neutral-400"> · </span>}
            {place && <span className="text-neutral-500">{place}</span>}
        </p>
    );
}

export function ItemLinks({ links, className }: Pick<ItemData, 'links'> & { className: string }) {
    if (links.length === 0) return null;

    return (
        <div className={cn('flex flex-wrap gap-2', className)}>
            {links.map((link, index) => <LinkButton key={index} link={link} />)}
        </div>
    );
}
